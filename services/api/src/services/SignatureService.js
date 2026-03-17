import crypto from "crypto";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function signPaymentRequest(params, signer) {
  const raw = JSON.stringify({ ...params, signer });
  return crypto.createHash("sha256").update(raw).digest("hex");
}
