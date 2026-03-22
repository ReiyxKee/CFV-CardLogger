import { Types } from "mongoose";
import { InventoryModel } from "../models/Inventory.js";
import { RentalModel } from "../models/Rental.js";
import { parseInventoryKey } from "../utils/inventoryKey.js";

export async function listRentals(userId: string) {
  return RentalModel.find({ userId: new Types.ObjectId(userId) })
    .sort({ isReturned: 1, createdAt: -1 })
    .lean();
}

export async function createRental(input: {
  userId: string;
  inventoryKey: string;
  canonicalName: string;
  amount: number;
  borrowerName: string;
  remark?: string;
}) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error("Amount must be a positive integer.");
  }

  const parsed = parseInventoryKey(input.inventoryKey);
  const userObjectId = new Types.ObjectId(input.userId);
  const [inventory, rentals] = await Promise.all([
    InventoryModel.findOne({
      userId: userObjectId,
      inventoryKey: parsed.inventoryKey,
    }),
    RentalModel.aggregate<{ _id: string; amount: number }>([
      {
        $match: {
          userId: userObjectId,
          inventoryKey: parsed.inventoryKey,
          isReturned: false,
        },
      },
      {
        $group: {
          _id: "$inventoryKey",
          amount: { $sum: "$amount" },
        },
      },
    ]),
  ]);
  const rentedAmount = rentals[0]?.amount ?? 0;
  const availableAmount = Math.max(0, (inventory?.amount ?? 0) - rentedAmount);

  if (availableAmount < input.amount) {
    throw new Error("Insufficient available stock to rent out.");
  }

  return RentalModel.create({
    userId: userObjectId,
    inventoryKey: parsed.inventoryKey,
    canonicalName: input.canonicalName.trim().toLowerCase() || parsed.inventoryKey.toLowerCase(),
    amount: input.amount,
    borrowerName: input.borrowerName.trim(),
    remark: input.remark?.trim() || undefined,
  });
}

export async function returnRental(userId: string, rentalId: string) {
  if (!Types.ObjectId.isValid(rentalId)) {
    throw new Error("Invalid rental id.");
  }

  const rental = await RentalModel.findOne({
    _id: rentalId,
    userId: new Types.ObjectId(userId),
  });

  if (!rental) {
    throw new Error("Rental not found.");
  }

  if (rental.isReturned) {
    return rental;
  }

  rental.isReturned = true;
  rental.returnedAt = new Date();
  await rental.save();

  return rental;
}
