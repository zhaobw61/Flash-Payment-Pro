import crypto from "crypto";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}
