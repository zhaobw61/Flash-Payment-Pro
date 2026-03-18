import { findOrCreateByWallet } from "../services/MerchantService.js";
import { fail } from "../utils/response.js";

export async function attachMerchant(req, res, next) {
  const walletAddress = String(req.headers["x-merchant-wallet"] || "").trim();
  const chain = req.headers["x-merchant-chain"] || "tron";

  if (!walletAddress) {
    return fail(res, 1001, "x-merchant-wallet header is required");
  }

  try {
    const merchant = await findOrCreateByWallet(walletAddress, chain);
    req.merchant = merchant;
    next();
  } catch (error) {
    next(error);
  }
}

