import { ok, fail } from "../utils/response.js";
import { createChallenge, verifyTronSignature } from "../services/AuthService.js";
import { findOrCreateByWallet } from "../services/MerchantService.js";
import { issueAccessToken } from "../lib/SessionService.js";
import { getOptions } from "../lib/WalletOptionService.js";

export async function postChallenge(req, res) {
  const { walletAddress, chain = "tron", purpose = "login" } = req.body || {};
  if (!walletAddress) return fail(res, 1001, "walletAddress is required");

  // 登录挑战消息由服务端生成，避免客户端伪造签名原文。
  return ok(res, { challenge: await createChallenge(walletAddress, chain, purpose) });
}

export async function postLogin(req, res) {
  const { walletAddress, chain = "tron", message, signature } = req.body || {};
  if (!walletAddress || !message || !signature) {
    return fail(res, 1001, "walletAddress/message/signature are required");
  }

  // 仅在 challenge 命中且签名有效时允许登录。
  const isValid = await verifyTronSignature(message, signature, walletAddress, "login");
  if (!isValid) return fail(res, 1001, "invalid signature");

  // 钱包地址即商户主身份，不存在则自动建档。
  const merchant = await findOrCreateByWallet(walletAddress, chain);
  const accessToken = issueAccessToken(merchant);
  return ok(res, { merchant, accessToken });
}

export function getWalletOptions(req, res) {
  const { chain = "tron" } = req.query;
  return ok(res, getOptions(chain));
}
