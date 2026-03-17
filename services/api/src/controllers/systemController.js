import { ok } from "../utils/response.js";
import { tronConfig } from "../config/tron.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getSystemConfig(req, res) {
  return ok(res, {
    chain: tronConfig.chain,
    network: tronConfig.network,
    chainId: tronConfig.chainId,
    nativeToken: tronConfig.nativeToken,
    wallets: ["TronLink", "TokenPocket"],
    contracts: tronConfig.contracts,
    listener: tronConfig.listener,
  });
}
