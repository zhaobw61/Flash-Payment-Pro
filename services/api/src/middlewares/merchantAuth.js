import { findOrCreateByWallet } from "../services/MerchantService.js";

const DEFAULT_WALLET = "TWeek1DemoWallet";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function attachMerchant(req, res, next) {
  const walletAddress = req.headers["x-merchant-wallet"] || DEFAULT_WALLET;
  const chain = req.headers["x-merchant-chain"] || "tron";
  const tier = req.headers["x-merchant-tier"] || "normal";

  const merchant = findOrCreateByWallet(walletAddress, chain);
  req.merchant = { ...merchant, tier };
  next();
}
