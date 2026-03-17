import fs from "fs";
import path from "path";

const cache = new Map();

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
function loadJson(fileName) {
  if (cache.has(fileName)) return cache.get(fileName);

  const absPath = path.resolve(process.cwd(), fileName);
  const raw = fs.readFileSync(absPath, "utf8");
  const data = JSON.parse(raw);
  cache.set(fileName, data);
  return data;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPayTheFlyProAbi() {
  return loadJson("PayTheFlyPro.abi.json");
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPayTheFlyProFactoryAbi() {
  return loadJson("PayTheFlyProFactory.abi.json");
}
