import crypto from "crypto";
import { ChallengeModel } from "../models/index.js";
import { getTronWeb } from "../integrations/tron/tronClient.js";

/** 挑战消息有效期（秒）。 */
const CHALLENGE_TTL_SECONDS = 30 * 60;

/**
 * 返回当前 Unix 秒级时间戳。
 * @returns {number}
 */
function nowSec() {
  return Math.floor(Date.now() / 1000);
}

/**
 * 生成并写入钱包登录挑战消息。
 * @param {string} walletAddress 钱包地址。
 * @param {string} chain 链标识。
 * @returns {Promise<string>} 返回待签名 challenge 文本。
 */
export async function createChallenge(walletAddress, chain, purpose = "login") {
  const nonce = crypto.randomBytes(8).toString("hex");
  const normalizedPurpose = String(purpose || "login").trim() || "login";
  const challenge = `Flash Payment ${normalizedPurpose}\nchain=${chain}\nwallet=${walletAddress}\nnonce=${nonce}\nts=${nowSec()}`;
  const createdAt = nowSec();

  await ChallengeModel.updateOne(
    { walletAddress },
    {
      $set: {
        walletAddress,
        chain,
        purpose: normalizedPurpose,
        challenge,
        createdAt,
        usedAt: 0,
        expiresAt: new Date((createdAt + CHALLENGE_TTL_SECONDS) * 1000),
      },
    },
    { upsert: true },
  );

  return challenge;
}

/**
 * 校验钱包签名的挑战消息是否有效。
 * @param {string} message 前端签名原文。
 * @param {string} signature 签名值。
 * @param {string} walletAddress 钱包地址。
 * @returns {Promise<boolean>}
 */
export async function verifyTronSignature(message, signature, walletAddress, purpose = "login") {
  const normalizedPurpose = String(purpose || "login").trim() || "login";
  const cache = await ChallengeModel.findOne({ walletAddress }).lean().exec();
  if (!cache) return false;
  if (String(cache.purpose || "login") !== normalizedPurpose) return false;
  if (cache.challenge !== message) return false;
  if (Number(cache.createdAt || 0) + CHALLENGE_TTL_SECONDS < nowSec()) return false;
  if (Number(cache.usedAt || 0) > 0) return false;
  if (!signature) return false;

  const tronWeb = getTronWeb();
  const expected = String(walletAddress || "").trim();

  try {
    const recovered = await tronWeb.trx.verifyMessageV2(message, signature);
    if (String(recovered || "").trim().toLowerCase() === expected.toLowerCase()) {
      const consumed = await ChallengeModel.updateOne(
        {
          walletAddress,
          challenge: message,
          purpose: normalizedPurpose,
          usedAt: { $in: [0, null] },
        },
        { $set: { usedAt: nowSec() } },
      ).exec();
      return Number(consumed.modifiedCount || 0) > 0;
    }
  } catch {
    // ignore and fallback to legacy verification
  }

  try {
    const verified = await tronWeb.trx.verifyMessage(message, signature, expected, true);
    if (!verified) return false;
    const consumed = await ChallengeModel.updateOne(
      {
        walletAddress,
        challenge: message,
        purpose: normalizedPurpose,
        usedAt: { $in: [0, null] },
      },
      { $set: { usedAt: nowSec() } },
    ).exec();
    return Number(consumed.modifiedCount || 0) > 0;
  } catch {
    return false;
  }
}
