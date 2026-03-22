import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const cache = new Map();
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(currentDir, "../../../../../");

function loadJson(relativePath) {
  if (cache.has(relativePath)) return cache.get(relativePath);

  const absPath = path.resolve(projectRoot, relativePath);
  const raw = fs.readFileSync(absPath, "utf8");
  const data = JSON.parse(raw);
  cache.set(relativePath, data);
  return data;
}

export function getPayTheFlyProAbi() {
  return loadJson("contracts/tron/abis/SharedPayment.abi.json");
}

export function getSharedPaymentAbi() {
  return loadJson("contracts/tron/abis/SharedPayment.abi.json");
}
