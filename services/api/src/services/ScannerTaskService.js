import { ChainNetworkModel, ScannerTaskModel } from "../models/index.js";

function normalizeScannerTask(item) {
  if (!item) return item;
  return {
    taskId: String(item.taskId || "").trim(),
    chain: String(item.chain || "").trim(),
    family: String(item.family || "").trim().toLowerCase(),
    network: String(item.network || "").trim(),
    contractType: String(item.contractType || "").trim(),
    contractAddress: String(item.contractAddress || "").trim(),
    startBlock: Math.max(0, Number(item.startBlock || 0)),
    confirmations: Math.max(0, Number(item.confirmations || 0)),
    intervalMs: Math.max(500, Number(item.intervalMs || 3000)),
    batchSize: Math.max(1, Number(item.batchSize || 1)),
    status: String(item.status || "").trim().toLowerCase(),
    createdAt: String(item.createdAt || ""),
    updatedAt: String(item.updatedAt || ""),
  };
}

function isRunnableAddress(address) {
  const input = String(address || "").trim().toLowerCase();
  if (!input) return false;
  if (input === "0x0000000000000000000000000000000000000000") return false;
  return true;
}

function isRunnableAddressByFamily(address, family) {
  const input = String(address || "").trim();
  if (!input) return false;
  const lower = input.toLowerCase();
  const normalizedFamily = String(family || "").trim().toLowerCase();

  if (normalizedFamily === "tron") {
    if (lower === "410000000000000000000000000000000000000000") return false;
    if (input === "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb") return false;
    if (lower === "0x0000000000000000000000000000000000000000") return false;
  }

  if (normalizedFamily === "evm") {
    if (lower === "0x0000000000000000000000000000000000000000") return false;
  }

  return isRunnableAddress(input);
}

/**
 * 列出扫描任务。
 * @param {object} [options]
 * @param {boolean} [options.includeInactive=false] 是否包含禁用任务。
 * @param {string} [options.chain] 链标识过滤。
 * @param {string} [options.network] 网络标识过滤。
 * @returns {Promise<object[]>}
 */
export async function listScannerTasks({ includeInactive = false, chain, network } = {}) {
  const query = {};
  if (!includeInactive) query.status = "active";
  if (chain) query.chain = String(chain).trim();
  if (network) query.network = String(network).trim();
  const items = await ScannerTaskModel.find(query).sort({ chain: 1, network: 1, contractType: 1 }).lean().exec();
  if (items.length === 0) return [];

  const keySet = new Set(items.map((item) => `${String(item.chain || "").trim()}::${String(item.network || "").trim()}`));
  const pairs = Array.from(keySet).map((key) => {
    const [pairChain, pairNetwork] = key.split("::");
    return { chain: pairChain, network: pairNetwork };
  });

  const networks = await ChainNetworkModel.find({ $or: pairs }, { chain: 1, network: 1, family: 1 })
    .lean()
    .exec();
  const familyMap = new Map(
    networks.map((item) => [
      `${String(item.chain || "").trim()}::${String(item.network || "").trim()}`,
      String(item.family || "").trim().toLowerCase(),
    ]),
  );

  return items.map((item) => {
    const key = `${String(item.chain || "").trim()}::${String(item.network || "").trim()}`;
    const family = familyMap.get(key) || String(item.chain || "").trim().toLowerCase();
    return normalizeScannerTask({ ...item, family });
  });
}

/**
 * listRunnableScannerTasks 接口函数。
 * @returns {Promise<any>}
 */
export async function listRunnableScannerTasks() {
  const items = await listScannerTasks({ includeInactive: false });
  return items.filter((item) => isRunnableAddressByFamily(item.contractAddress, item.family));
}
