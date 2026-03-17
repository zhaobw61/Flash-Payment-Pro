import { MerchantModel } from "../models/index.js";
import { newId } from "../utils/id.js";

/**
 * 按钱包查找商户，不存在则自动创建。
 * @param {string} walletAddress 钱包地址。
 * @param {string} chain 链标识。
 * @returns {Promise<object|null>} 商户档案。
 */
export async function findOrCreateByWallet(walletAddress, chain) {
  const now = new Date().toISOString();
  const walletKey = `${chain}:${walletAddress}`.toLowerCase();

  const result = await MerchantModel.findOneAndUpdate(
    { walletKey },
    {
      $setOnInsert: {
        merchantId: newId("mch"),
        walletAddress,
        walletChain: chain,
        walletKey,
        tier: "normal",
        status: "active",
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
