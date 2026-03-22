import test from "node:test";
import assert from "node:assert/strict";
import { parseInventoryKey } from "../src/utils/inventoryKey.js";

test("parseInventoryKey parses a valid inventory key", () => {
  assert.deepEqual(parseInventoryKey("DZ-BT11/012-RRR"), {
    inventoryKey: "DZ-BT11/012-RRR",
    setCode: "DZ-BT11",
    cardNo: "012",
    rarity: "RRR",
    cardQueryCodeEn: "DZ-BT11/012EN",
    cardQueryCodeJp: "DZ-BT11/012",
  });
});

test("parseInventoryKey parses a print code with embedded rarity", () => {
  assert.deepEqual(parseInventoryKey("DZ-BT11/SEC04"), {
    inventoryKey: "DZ-BT11/SEC04",
    setCode: "DZ-BT11",
    cardNo: "SEC04",
    rarity: "SEC",
    cardQueryCodeEn: "DZ-BT11/SEC04EN",
    cardQueryCodeJp: "DZ-BT11/SEC04",
  });
});

test("parseInventoryKey rejects numeric card IDs without rarity", () => {
  assert.throws(() => parseInventoryKey("DZ-BT11/012"));
});

test("parseInventoryKey normalizes spaced rarity input", () => {
  assert.deepEqual(parseInventoryKey("DZ-BT11/012 RRR"), {
    inventoryKey: "DZ-BT11/012-RRR",
    setCode: "DZ-BT11",
    cardNo: "012",
    rarity: "RRR",
    cardQueryCodeEn: "DZ-BT11/012EN",
    cardQueryCodeJp: "DZ-BT11/012",
  });
});

test("parseInventoryKey normalizes missing dash in set code", () => {
  assert.deepEqual(parseInventoryKey("DZBT11/012 RRR"), {
    inventoryKey: "DZ-BT11/012-RRR",
    setCode: "DZ-BT11",
    cardNo: "012",
    rarity: "RRR",
    cardQueryCodeEn: "DZ-BT11/012EN",
    cardQueryCodeJp: "DZ-BT11/012",
  });
});

test("parseInventoryKey rejects an invalid key", () => {
  assert.throws(() => parseInventoryKey("bad-key"));
});
