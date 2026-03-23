import crypto from "crypto";
import { ethers } from "ethers";
import { ChallengeModel } from "../models/index.js";
import { createChainAdapter } from "../adapters/index.js";
import { getTronWeb } from "../integrations/tron/tronClient.js";
import { getDefaultChainNetwork, resolveChainScopeByFamily } from "./ChainConfigService.js";

/** 挑战消息有效期（秒）。 */
const CHALLENGE_TTL_SECONDS = 30 * 60;

/**
 * 返回当前 Unix 秒级时间戳。
 * @returns {number}
 */
function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function normalizeChainFamily(chain) {
  const family = String(chain || "").trim().toLowerCase();
  if (["eth", "ethereum", "bsc", "evm"].includes(family)) return "evm";
  return family;
}

async function resolveAuthChain(chain) {
  const chainText = String(chain || "").trim().toLowerCase();
  if (chainText) return chainText;
  const fallback = await getDefaultChainNetwork();
  return String(fallback?.chain || "").trim().toLowerCase();
}

function normalizeNetwork(network) {
  return String(network || "").trim();
}

async function getTronAuthClient({ chain = "tron", network = "" } = {}) {
  const scope = await resolveChainScopeByFamily("tron", {
    chain,
    network,
    includeInactive: false,
  });
  const fullHost = String(scope?.rpcUrl || "").trim();
  if (!fullHost) throw new Error(`rpcUrl is not configured for ${scope?.chain || "tron"}/${scope?.network || ""}`);
  return getTronWeb({
    fullHost,
    apiKey: String(scope?.apiKey || "").trim(),
  });
}

function normalizeWalletAddress(walletAddress, chain) {
  const input = String(walletAddress || "").trim();
  if (!input) return "";
  try {
    const family = normalizeChainFamily(chain);
    const adapter = createChainAdapter({
      chain: String(chain || family).trim() || family,
      family,
    });
    return adapter.normalizeAddress(input);
  } catch {
    return input;
  }
}

async function consumeChallenge(walletAddress, chain, network, purpose, message) {
  const consumed = await ChallengeModel.updateOne(
    {
      walletAddress,
      chain,
      network,
      challenge: message,
      purpose,
      usedAt: { $in: [0, null] },
    },
    { $set: { usedAt: nowSec() } },
  ).exec();
  return Number(consumed.modifiedCount || 0) > 0;
}

/**
 * 生成并写入钱包登录挑战消息。
 * @param {string} walletAddress 钱包地址。
 * @param {string} chain 链标识。
 * @param {string} network 网络标识。
 * @returns {Promise<string>} 返回待签名 challenge 文本。
 */
export async function createChallenge(walletAddress, chain, network = "", purpose = "login") {
  const normalizedChain = await resolveAuthChain(chain);
  if (!normalizedChain) throw new Error("chain is required");
  const normalizedNetwork = normalizeNetwork(network);
  const normalizedWalletAddress = normalizeWalletAddress(walletAddress, normalizedChain);
  const nonce = crypto.randomBytes(8).toString("hex");
  const normalizedPurpose = String(purpose || "login").trim() || "login";
  const challenge = `Flash Payment ${normalizedPurpose}\nchain=${normalizedChain}\nnetwork=${normalizedNetwork || "-"}\nwallet=${normalizedWalletAddress}\nnonce=${nonce}\nts=${nowSec()}`;
  const createdAt = nowSec();

  await ChallengeModel.updateOne(
    {
      walletAddress: normalizedWalletAddress,
      chain: normalizedChain,
      network: normalizedNetwork,
      purpose: normalizedPurpose,
    },
    {
      $set: {
        walletAddress: normalizedWalletAddress,
        chain: normalizedChain,
        network: normalizedNetwork,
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
export async function verifyWalletSignature(
  message,
  signature,
  walletAddress,
  chain = "tron",
  network = "",
  purpose = "login",
) {
  const normalizedChain = await resolveAuthChain(chain);
  if (!normalizedChain) return false;
  const normalizedNetwork = normalizeNetwork(network);
  const normalizedWalletAddress = normalizeWalletAddress(walletAddress, normalizedChain);
  const normalizedPurpose = String(purpose || "login").trim() || "login";
  const cache = await ChallengeModel.findOne({
    walletAddress: normalizedWalletAddress,
    chain: normalizedChain,
    network: normalizedNetwork,
    purpose: normalizedPurpose,
  })
    .lean()
    .exec();
  if (!cache) return false;
  if (cache.challenge !== message) return false;
  if (Number(cache.createdAt || 0) + CHALLENGE_TTL_SECONDS < nowSec()) return false;
  if (Number(cache.usedAt || 0) > 0) return false;
  if (!signature) return false;

  const expected = normalizedWalletAddress;
  const family = normalizeChainFamily(normalizedChain);

  if (family === "evm") {
    try {
      const recovered = ethers.verifyMessage(message, signature);
      if (String(recovered || "").trim().toLowerCase() !== expected.toLowerCase()) return false;
      return consumeChallenge(normalizedWalletAddress, normalizedChain, normalizedNetwork, normalizedPurpose, message);
    } catch {
      return false;
    }
  }

  let tronWeb;
  try {
    tronWeb = await getTronAuthClient({
      chain: normalizedChain,
      network: normalizedNetwork,
    });
  } catch {
    return false;
  }

  try {
    const recovered = await tronWeb.trx.verifyMessageV2(message, signature);
    if (String(recovered || "").trim().toLowerCase() === expected.toLowerCase()) {
      return consumeChallenge(normalizedWalletAddress, normalizedChain, normalizedNetwork, normalizedPurpose, message);
    }
  } catch {
    // ignore and fallback to legacy verification
  }

  try {
    const verified = await tronWeb.trx.verifyMessage(message, signature, expected, true);
    if (!verified) return false;
    return consumeChallenge(normalizedWalletAddress, normalizedChain, normalizedNetwork, normalizedPurpose, message);
  } catch {
    return false;
  }
}

/**
 * verifyTronSignature 接口函数。
 * @param {any} message
 * @param {any} signature
 * @param {any} walletAddress
 * @param {any} purpose
 * @returns {Promise<any>}
 */
export async function verifyTronSignature(message, signature, walletAddress, purpose = "login") {
  return verifyWalletSignature(message, signature, walletAddress, "tron", "", purpose);
}

