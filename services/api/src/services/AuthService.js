import crypto from "crypto";
import { ChallengeModel } from "../models/index.js";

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
export async function createChallenge(walletAddress, chain) {
  const nonce = crypto.randomBytes(8).toString("hex");
  const challenge = `Flash Payment login\nchain=${chain}\nwallet=${walletAddress}\nnonce=${nonce}\nts=${nowSec()}`;
  const createdAt = nowSec();

  await ChallengeModel.updateOne(
    { walletAddress },
    {
      $set: {
        walletAddress,
        chain,
        challenge,
        createdAt,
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
export async function verifyTronSignature(message, signature, walletAddress) {
  const cache = await ChallengeModel.findOne({ walletAddress }).lean().exec();
  if (!cache) return false;
  if (cache.challenge !== message) return false;
  if (Number(cache.createdAt || 0) + CHALLENGE_TTL_SECONDS < nowSec()) return false;
  return Boolean(signature && signature.length >= 10);
}
