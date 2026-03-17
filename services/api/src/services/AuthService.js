import crypto from "crypto";
import { getState } from "../models/store.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
function now() {
  return Math.floor(Date.now() / 1000);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function createChallenge(walletAddress, chain) {
  const nonce = crypto.randomBytes(8).toString("hex");
  const challenge = `Flash Payment login\nchain=${chain}\nwallet=${walletAddress}\nnonce=${nonce}\nts=${now()}`;
  getState().challenges.set(walletAddress, { challenge, chain, createdAt: now() });
  return challenge;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function verifyTronSignature(message, signature, walletAddress) {
  const cache = getState().challenges.get(walletAddress);
  if (!cache) return false;
  if (cache.challenge !== message) return false;
  return Boolean(signature && signature.length >= 10);
}
