import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const cache = new Map();
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(currentDir, "../../../../../");

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
function loadJson(relativePath) {
  if (cache.has(relativePath)) return cache.get(relativePath);

  const absPath = path.resolve(projectRoot, relativePath);
  const raw = fs.readFileSync(absPath, "utf8");
  const data = JSON.parse(raw);
  cache.set(relativePath, data);
  return data;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPayTheFlyProAbi() {
  return loadJson("contracts/tron/abis/SharedPayment.abi.json");
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPayTheFlyProFactoryAbi() {
  return loadJson("PayTheFlyProFactory.abi.json");
}
