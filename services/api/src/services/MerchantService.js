import { getState } from "../models/store.js";
import { newId } from "../utils/id.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function findOrCreateByWallet(walletAddress, chain) {
  // 步骤1：按“链 + 钱包地址”生成商户唯一键。
  const key = `${chain}:${walletAddress}`;

  // 步骤2：从内存存储中读取当前商户记录。
  const store = getState();
  let merchant = store.merchants.get(key);

  // 步骤3：若不存在，则创建默认商户档案并写入存储。
  if (!merchant) {
    merchant = {
      merchantId: newId("mch"),
      walletAddress,
      walletChain: chain,
      tier: "normal",
      status: "active",
      createdAt: new Date().toISOString(),
    };
    store.merchants.set(key, merchant);
  }

  // 步骤4：返回已有或新建的商户对象。
  return merchant;
}
