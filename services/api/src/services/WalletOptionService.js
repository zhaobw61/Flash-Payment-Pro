// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getOptions(chain) {
  if (chain !== "tron") {
    return { chain, network: "unsupported", wallets: [] };
  }

  return {
    chain,
    network: "nile",
    wallets: ["TronLink", "TokenPocket"],
  };
}
