import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(currentDir, "..", "..");

export const paths = {
  backendRoot,
  cardImageDir: path.join(backendRoot, "storage", "card-images"),
};
