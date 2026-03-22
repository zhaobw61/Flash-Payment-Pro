import { MerchantModel } from "../models/index.js";
import { newId } from "../utils/id.js";
import { createChainAdapter } from "../adapters/index.js";
import { env } from "../config/env.js";
import { getDefaultChainNetwork } from "./ChainConfigService.js";

function normalizeChainFamily(chain) {
  const family = String(chain || "").trim().toLowerCase();
  if (["eth", "ethereum", "bsc", "evm"].includes(family)) return "evm";
  return family;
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

/**
 * 按钱包查找商户，不存在则自动创建。
 * @param {string} walletAddress 钱包地址。
 * @param {string} chain 链标识。
 * @returns {Promise<object|null>} 商户档案。
 */
export async function findOrCreateByWallet(walletAddress, chain) {
  const now = new Date().toISOString();
  const normalizedChain = String(chain || "").trim().toLowerCase() || String((await getDefaultChainNetwork())?.chain || "").trim().toLowerCase();
  if (!normalizedChain) {
    throw new Error("chain is required");
  }
  const normalizedWalletAddress = normalizeWalletAddress(walletAddress, normalizedChain);
  const walletKey = `${normalizedChain}:${normalizedWalletAddress}`.toLowerCase();

  const result = await MerchantModel.findOneAndUpdate(
    { walletKey },
    {
      $setOnInsert: {
        merchantId: newId("mch"),
        walletAddress: normalizedWalletAddress,
        walletChain: normalizedChain,
        walletKey,
        tier: "normal",
        status: "active",
        projectLimit: Math.max(1, Number(env.merchantDefaultProjectLimit || 2)),
        projectCreateRateWindowStartedAt: 0,
        projectCreateRateCount: 0,
        createdAt: now,
      },
      $set: {
        updatedAt: now,
      },
    },
    { upsert: true, new: true, lean: true },
  );

  return result;
}
