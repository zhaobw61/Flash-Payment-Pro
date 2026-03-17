// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function issueAccessToken(merchant) {
  const payload = `${merchant.merchantId}:${merchant.walletAddress}`;
  return Buffer.from(payload).toString("base64");
}
