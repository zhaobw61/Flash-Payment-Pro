import { findOrCreateByWallet } from "../services/MerchantService.js";
import { fail } from "../utils/response.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function attachMerchant(req, res, next) {
  const walletAddress = String(req.headers["x-merchant-wallet"] || "").trim();
  const chain = req.headers["x-merchant-chain"] || "tron";
  const tier = req.headers["x-merchant-tier"] || "normal";

  if (!walletAddress) {
    return fail(res, 1001, "x-merchant-wallet header is required");
  }

  try {
    const merchant = await findOrCreateByWallet(walletAddress, chain);
    req.merchant = { ...merchant, tier };
    next();
  } catch (error) {
    next(error);
  }
}
