import { ChainContractModel, ChainNetworkModel, ScannerTaskModel } from "../models/index.js";

function nowIso() {
  return new Date().toISOString();
}

function buildTaskId({ chain, network, contractType, contractAddress }) {
  return [chain, network, contractType, contractAddress].map((item) => String(item || "").trim()).join(":");
}

function normalizeStatus(value, fallback = "active") {
  const raw = String(value || fallback).trim().toLowerCase();
  return raw || fallback;
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj || {}, key);
}

function toScannerTaskStatus(contractStatus) {
  const status = normalizeStatus(contractStatus, "active");
  if (status === "active") return "active";
  if (status === "draft") return "draft";
  return "inactive";
}

function defaultTronNetworkConfigs() {
  return [
    {
      chain: "tron",
      family: "tron",
      network: "nile",
      chainId: "3448148188",
      rpcUrl: "https://nile.trongrid.io",
      apiKey: "",
      writePrivateKey: "",
      signerPrivateKey: "",
      explorerBaseUrl: "https://nile.tronscan.org/#",
      nativeToken: "TRX",
      confirmations: 1,
      status: "active",
      isDefault: true,
      sort: 100,
    },
    {
      chain: "tron",
      family: "tron",
      network: "mainnet",
      chainId: "728126428",
      rpcUrl: "https://api.trongrid.io",
      apiKey: "",
      writePrivateKey: "",
      signerPrivateKey: "",
      explorerBaseUrl: "https://tronscan.org/#",
      nativeToken: "TRX",
      confirmations: 19,
      status: "active",
      isDefault: false,
      sort: 110,
    },
  ];
}

function defaultEvmSepoliaNetworkConfig() {
  return {
    chain: "eth",
    family: "evm",
    network: "sepolia",
    chainId: "11155111",
    rpcUrl: "",
    apiKey: "",
    writePrivateKey: "",
    signerPrivateKey: "",
    explorerBaseUrl: "https://sepolia.etherscan.io",
    nativeToken: "ETH",
    confirmations: 12,
    status: "active",
    isDefault: false,
    sort: 200,
  };
}

function defaultEvmSepoliaContractConfig() {
  return {
    chain: "eth",
    network: "sepolia",
    contractType: "shared_payment",
    address: "0x0000000000000000000000000000000000000000",
    version: "v1",
    abiKey: "shared_payment_evm",
    status: "draft",
    deployedAt: "",
  };
}

function defaultEvmSepoliaScannerTaskConfig() {
  return {
    chain: "eth",
    network: "sepolia",
    contractType: "shared_payment",
    contractAddress: "0x0000000000000000000000000000000000000000",
    startBlock: 0,
    confirmations: 12,
    intervalMs: 3000,
    batchSize: 2000,
    status: "draft",
  };
}

function normalizeNetworkDoc(item, { includeSensitive = false } = {}) {
  if (!item) return item;
  const result = {
    chain: String(item.chain || "").trim(),
    family: String(item.family || "").trim(),
    network: String(item.network || "").trim(),
    chainId: String(item.chainId || "").trim(),
    rpcUrl: String(item.rpcUrl || "").trim(),
    explorerBaseUrl: String(item.explorerBaseUrl || "").trim(),
    nativeToken: String(item.nativeToken || "").trim(),
    confirmations: Math.max(0, Number(item.confirmations || 0)),
    status: normalizeStatus(item.status),
    isDefault: Boolean(item.isDefault),
    sort: Number(item.sort || 100),
    createdAt: String(item.createdAt || ""),
    updatedAt: String(item.updatedAt || ""),
  };
  if (includeSensitive) {
    result.apiKey = String(item.apiKey || "").trim();
    result.writePrivateKey = String(item.writePrivateKey || "").trim();
    result.signerPrivateKey = String(item.signerPrivateKey || "").trim();
  }
  return result;
}

function normalizeContractDoc(item) {
  if (!item) return item;
  return {
    chain: String(item.chain || "").trim(),
    network: String(item.network || "").trim(),
    contractType: String(item.contractType || "").trim(),
    address: String(item.address || "").trim(),
    version: String(item.version || "v1").trim(),
    abiKey: String(item.abiKey || "").trim(),
    status: normalizeStatus(item.status),
    deployedAt: String(item.deployedAt || ""),
    createdAt: String(item.createdAt || ""),
    updatedAt: String(item.updatedAt || ""),
  };
}

function normalizeScannerTaskDoc(item) {
  if (!item) return item;
  return {
    taskId: String(item.taskId || "").trim(),
    chain: String(item.chain || "").trim(),
    network: String(item.network || "").trim(),
    contractType: String(item.contractType || "").trim(),
    contractAddress: String(item.contractAddress || "").trim(),
    startBlock: Math.max(0, Number(item.startBlock || 0)),
    confirmations: Math.max(0, Number(item.confirmations || 0)),
    intervalMs: Math.max(500, Number(item.intervalMs || 3000)),
    batchSize: Math.max(1, Number(item.batchSize || 1)),
    status: normalizeStatus(item.status),
    createdAt: String(item.createdAt || ""),
    updatedAt: String(item.updatedAt || ""),
  };
}

/**
 * ensureDefaultChainConfigs 接口函数。
 * @returns {Promise<any>}
 */
export async function ensureDefaultChainConfigs() {
  const now = nowIso();

  const tronNetworks = defaultTronNetworkConfigs();
  await Promise.all(
    tronNetworks.map((network) =>
      ChainNetworkModel.updateOne(
        { chain: network.chain, network: network.network },
        {
          $setOnInsert: {
            ...network,
            createdAt: now,
          },
          $set: {
            updatedAt: now,
          },
        },
        { upsert: true },
      ).exec()),
  );

  const evmNetwork = defaultEvmSepoliaNetworkConfig();
  await ChainNetworkModel.updateOne(
    { chain: evmNetwork.chain, network: evmNetwork.network },
    {
      $setOnInsert: {
        ...evmNetwork,
        createdAt: now,
      },
      $set: {
        updatedAt: now,
      },
    },
    { upsert: true },
  ).exec();

  const evmContract = defaultEvmSepoliaContractConfig();
  await ChainContractModel.updateOne(
    { chain: evmContract.chain, network: evmContract.network, contractType: evmContract.contractType },
    {
      $setOnInsert: {
        ...evmContract,
        createdAt: now,
      },
      $set: {
        updatedAt: now,
      },
    },
    { upsert: true },
  ).exec();

  const evmTask = defaultEvmSepoliaScannerTaskConfig();
  const evmTaskId = buildTaskId(evmTask);
  await ScannerTaskModel.updateOne(
    { taskId: evmTaskId },
    {
      $setOnInsert: {
        ...evmTask,
        taskId: evmTaskId,
        createdAt: now,
      },
      $set: {
        updatedAt: now,
      },
    },
    { upsert: true },
  ).exec();
}

/**
 * 列出链/网络配置。
 * @param {object} [options]
 * @param {boolean} [options.includeInactive=false] 是否包含禁用网络。
 * @param {boolean} [options.includeSensitive=false] 是否返回敏感字段（如 API Key）。
 * @returns {Promise<object[]>}
 */
export async function listChainNetworks({ includeInactive = false, includeSensitive = false } = {}) {
  const query = {};
  if (!includeInactive) query.status = "active";
  const items = await ChainNetworkModel.find(query).sort({ sort: 1, chain: 1, network: 1 }).lean().exec();
  return items.map((item) => normalizeNetworkDoc(item, { includeSensitive }));
}

/**
 * 创建或更新链网络配置。
 * @param {object} payload 网络配置。
 * @param {string} payload.chain 链标识。
 * @param {string} payload.network 网络标识。
 * @param {string} payload.family 链族（tron/evm）。
 * @param {string} payload.chainId 链ID。
 * @param {string} payload.rpcUrl RPC 地址。
 * @param {string} [payload.apiKey] API key。
 * @param {string} [payload.writePrivateKey] 写私钥。
 * @param {string} [payload.signerPrivateKey] 签名私钥。
 * @param {string} [payload.explorerBaseUrl] 浏览器地址。
 * @param {string} payload.nativeToken 原生币代码。
 * @param {number|string} [payload.confirmations] 确认数。
 * @param {string} [payload.status] 状态。
 * @param {boolean|string|number} [payload.isDefault] 是否默认网络。
 * @param {number|string} [payload.sort] 排序权重。
 * @returns {Promise<object>}
 */
export async function upsertChainNetwork(payload = {}) {
  const chain = String(payload.chain || "").trim().toLowerCase();
  const network = String(payload.network || "").trim().toLowerCase();
  const existing = chain && network ? await ChainNetworkModel.findOne({ chain, network }).lean().exec() : null;

  const family = String(payload.family || existing?.family || chain).trim().toLowerCase();
  const chainId = String(payload.chainId ?? existing?.chainId ?? "").trim();
  const rpcUrl = String(payload.rpcUrl ?? existing?.rpcUrl ?? "").trim();
  const explorerBaseUrl = String(payload.explorerBaseUrl ?? existing?.explorerBaseUrl ?? "").trim();
  const nativeToken = String(payload.nativeToken ?? existing?.nativeToken ?? "").trim().toUpperCase();
  const confirmations = Math.max(0, Number(payload.confirmations ?? existing?.confirmations ?? 0));
  const statusRaw = String(payload.status ?? existing?.status ?? "active").trim().toLowerCase();
  const status = ["active", "draft", "inactive"].includes(statusRaw) ? statusRaw : "active";
  const isDefault =
    hasOwn(payload, "isDefault")
      ? payload.isDefault === true || payload.isDefault === "true" || payload.isDefault === 1 || payload.isDefault === "1"
      : Boolean(existing?.isDefault);
  const sort = Number.isFinite(Number(payload.sort)) ? Number(payload.sort) : Number(existing?.sort ?? 100);

  if (!chain || !network) {
    const error = new Error("chain and network are required");
    error.code = 1102;
    throw error;
  }
  if (!family) {
    const error = new Error("family is required");
    error.code = 1102;
    throw error;
  }
  if (!chainId) {
    const error = new Error("chainId is required");
    error.code = 1102;
    throw error;
  }
  if (!rpcUrl) {
    const error = new Error("rpcUrl is required");
    error.code = 1102;
    throw error;
  }
  if (!nativeToken) {
    const error = new Error("nativeToken is required");
    error.code = 1102;
    throw error;
  }

  let apiKey = String(existing?.apiKey || "").trim();
  let writePrivateKey = String(existing?.writePrivateKey || "").trim();
  let signerPrivateKey = String(existing?.signerPrivateKey || "").trim();
  if (hasOwn(payload, "apiKey")) {
    const incoming = String(payload.apiKey ?? "").trim();
    if (incoming) apiKey = incoming;
  }
  if (hasOwn(payload, "writePrivateKey")) {
    const incoming = String(payload.writePrivateKey ?? "").trim();
    if (incoming) writePrivateKey = incoming;
  }
  if (hasOwn(payload, "signerPrivateKey")) {
    const incoming = String(payload.signerPrivateKey ?? "").trim();
    if (incoming) signerPrivateKey = incoming;
  }
  if (payload.clearApiKey === true || payload.clearApiKey === "true") apiKey = "";
  if (payload.clearWritePrivateKey === true || payload.clearWritePrivateKey === "true") writePrivateKey = "";
  if (payload.clearSignerPrivateKey === true || payload.clearSignerPrivateKey === "true") signerPrivateKey = "";

  const now = nowIso();
  await ChainNetworkModel.updateOne(
    { chain, network },
    {
      $set: {
        chain,
        network,
        family,
        chainId,
        rpcUrl,
        apiKey,
        writePrivateKey,
        signerPrivateKey,
        explorerBaseUrl,
        nativeToken,
        confirmations,
        status,
        isDefault,
        sort,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true },
  ).exec();

  if (isDefault) {
    await ChainNetworkModel.updateMany(
      { chain, network: { $ne: network }, isDefault: true },
      { $set: { isDefault: false, updatedAt: now } },
    ).exec();
  }

  // 网络确认数更新后，同步当前链路扫描任务的确认数，避免两套配置漂移。
  await ScannerTaskModel.updateMany(
    { chain, network },
    {
      $set: {
        confirmations,
        updatedAt: now,
      },
    },
  ).exec();

  const saved = await ChainNetworkModel.findOne({ chain, network }).lean().exec();
  return normalizeNetworkDoc(saved, { includeSensitive: true });
}

/**
 * 查询单个链网络配置。
 * @param {string} chain 链标识。
 * @param {string} network 网络标识。
 * @param {object} [options]
 * @param {boolean} [options.includeInactive=false] 是否允许返回禁用网络。
 * @param {boolean} [options.includeSensitive=true] 是否返回敏感字段。
 * @returns {Promise<object|null>}
 */
export async function getChainNetworkConfig(chain, network, { includeInactive = false, includeSensitive = true } = {}) {
  const query = {
    chain: String(chain || "").trim(),
    network: String(network || "").trim(),
  };
  if (!query.chain || !query.network) return null;
  if (!includeInactive) query.status = "active";
  const item = await ChainNetworkModel.findOne(query).lean().exec();
  return normalizeNetworkDoc(item, { includeSensitive });
}

/**
 * 列出链上合约配置。
 * @param {object} [options]
 * @param {boolean} [options.includeInactive=false] 是否包含禁用合约。
 * @param {string} [options.chain] 链标识过滤。
 * @param {string} [options.network] 网络标识过滤。
 * @returns {Promise<object[]>}
 */
export async function listChainContracts({ includeInactive = false, chain, network } = {}) {
  const query = {};
  if (!includeInactive) query.status = "active";
  if (chain) query.chain = String(chain).trim();
  if (network) query.network = String(network).trim();
  const items = await ChainContractModel.find(query).sort({ chain: 1, network: 1, contractType: 1 }).lean().exec();
  return items.map(normalizeContractDoc);
}

/**
 * 创建或更新链合约配置。
 * @param {object} payload 合约配置。
 * @param {string} payload.chain 链标识。
 * @param {string} payload.network 网络标识。
 * @param {string} payload.contractType 合约类型。
 * @param {string} payload.address 合约地址。
 * @param {string} [payload.version] 版本号。
 * @param {string} [payload.abiKey] ABI key。
 * @param {string} [payload.status] 状态：active/draft/inactive。
 * @param {string} [payload.deployedAt] 部署时间（ISO 字符串，可为空）。
 * @returns {Promise<object>}
 */
export async function upsertChainContract(payload = {}) {
  const chain = String(payload.chain || "").trim();
  const network = String(payload.network || "").trim();
  const contractType = String(payload.contractType || "").trim();
  const address = String(payload.address || "").trim();
  const version = String(payload.version || "v1").trim() || "v1";
  const abiKey = String(payload.abiKey || "").trim();
  const statusRaw = String(payload.status || "active").trim().toLowerCase();
  const status = ["active", "draft", "inactive"].includes(statusRaw) ? statusRaw : "active";
  const deployedAt = String(payload.deployedAt || "").trim();

  if (!chain || !network) {
    const error = new Error("chain and network are required");
    error.code = 1102;
    throw error;
  }
  if (!contractType) {
    const error = new Error("contractType is required");
    error.code = 1102;
    throw error;
  }
  if (!address) {
    const error = new Error("address is required");
    error.code = 1102;
    throw error;
  }

  const scopedNetwork = await getChainNetworkConfig(chain, network, {
    includeInactive: true,
    includeSensitive: false,
  });
  if (!scopedNetwork) {
    const error = new Error(`chain network is not configured: ${chain}/${network}`);
    error.code = 5004;
    throw error;
  }

  const now = nowIso();
  await ChainContractModel.updateOne(
    { chain, network, contractType },
    {
      $set: {
        address,
        version,
        abiKey,
        status,
        deployedAt,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true },
  ).exec();

  // shared_payment 合约配置变更时，自动同步 scanner_tasks：
  // 1) 当前地址 upsert 一条任务
  // 2) 同作用域旧地址任务自动置为 inactive，避免继续扫旧合约
  if (contractType === "shared_payment") {
    const family = String(scopedNetwork.family || chain).trim().toLowerCase();
    const taskId = buildTaskId({
      chain,
      network,
      contractType,
      contractAddress: address,
    });
    const existingTask = await ScannerTaskModel.findOne({ taskId }).lean().exec();
    const scannerTaskStatus = toScannerTaskStatus(status);

    await ScannerTaskModel.updateMany(
      {
        chain,
        network,
        contractType,
        contractAddress: { $ne: address },
        status: { $in: ["active", "draft"] },
      },
      {
        $set: {
          status: "inactive",
          updatedAt: now,
        },
      },
    ).exec();

    await ScannerTaskModel.updateOne(
      { taskId },
      {
        $set: {
          taskId,
          chain,
          network,
          contractType,
          contractAddress: address,
          confirmations: Math.max(
            0,
            Number(existingTask?.confirmations ?? scopedNetwork.confirmations ?? 0),
          ),
          intervalMs: Math.max(500, Number(existingTask?.intervalMs || 3000)),
          batchSize: Math.max(
            1,
            Number(existingTask?.batchSize || (family === "evm" ? 2000 : 200)),
          ),
          status: scannerTaskStatus,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
          startBlock: 0,
        },
      },
      { upsert: true },
    ).exec();
  }

  const saved = await ChainContractModel.findOne({ chain, network, contractType }).lean().exec();
  return normalizeContractDoc(saved);
}

/**
 * 列出扫描任务配置（原始配置中心视角）。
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
  return items.map(normalizeScannerTaskDoc);
}

/**
 * getDefaultChainNetwork 接口函数。
 * @returns {Promise<any>}
 */
export async function getDefaultChainNetwork() {
  const item =
    (await ChainNetworkModel.findOne({ status: "active", isDefault: true }).sort({ sort: 1, chain: 1, network: 1 }).lean().exec()) ||
    (await ChainNetworkModel.findOne({ status: "active" }).sort({ sort: 1, chain: 1, network: 1 }).lean().exec());
  if (!item) {
    const error = new Error("no active chain network is configured");
    error.code = 5002;
    throw error;
  }
  return normalizeNetworkDoc(item);
}

/**
 * 解析链/网络作用域（支持传空走默认）。
 * @param {string} [chain] 链标识。
 * @param {string} [network] 网络标识。
 * @param {object} [options]
 * @param {boolean} [options.includeInactive=false] 是否允许命中禁用网络。
 * @param {boolean} [options.includeSensitive=true] 是否包含敏感字段。
 * @returns {Promise<object>}
 */
export async function resolveChainNetworkScope(chain, network, { includeInactive = false, includeSensitive = true } = {}) {
  const chainText = String(chain || "").trim();
  const networkText = String(network || "").trim();
  const networks = await listChainNetworks({ includeInactive, includeSensitive });

  if (chainText && networkText) {
    const scoped = networks.find((item) => item.chain === chainText && item.network === networkText);
    if (!scoped) {
      const error = new Error(`chain network is not configured: ${chainText}/${networkText}`);
      error.code = 5004;
      throw error;
    }
    return scoped;
  }

  if (chainText) {
    const chainItems = networks.filter((item) => item.chain === chainText);
    if (chainItems.length === 0) {
      const error = new Error(`chain is not configured: ${chainText}`);
      error.code = 5004;
      throw error;
    }
    return chainItems.find((item) => item.isDefault) || chainItems[0];
  }

  if (networkText) {
    const networkItems = networks.filter((item) => item.network === networkText);
    if (networkItems.length === 0) {
      const error = new Error(`network is not configured: ${networkText}`);
      error.code = 5004;
      throw error;
    }
    if (networkItems.length === 1) return networkItems[0];

    const defaultHit = networkItems.find((item) => item.isDefault);
    if (defaultHit) return defaultHit;

    const error = new Error(`network is ambiguous without chain: ${networkText}`);
    error.code = 5004;
    throw error;
  }

  const fallback = await getDefaultChainNetwork();
  if (!fallback) {
    const error = new Error("no active chain network is configured");
    error.code = 5002;
    throw error;
  }

  return fallback;
}

export async function resolveChainScopeByFamily(
  family,
  { chain = "", network = "", includeInactive = false, includeSensitive = true } = {},
) {
  const familyText = String(family || "").trim().toLowerCase();
  if (!familyText) {
    const error = new Error("chain family is required");
    error.code = 5004;
    throw error;
  }

  const chainText = String(chain || "").trim();
  const networkText = String(network || "").trim();
  const items = await listChainNetworks({ includeInactive, includeSensitive });
  const familyItems = items.filter(
    (item) => String(item.family || item.chain || "").trim().toLowerCase() === familyText,
  );
  if (familyItems.length === 0) {
    const error = new Error(`no active chain network is configured for family: ${familyText}`);
    error.code = 5002;
    throw error;
  }

  if (chainText && networkText) {
    const scoped = familyItems.find((item) => item.chain === chainText && item.network === networkText);
    if (!scoped) {
      const error = new Error(`chain network is not configured: ${chainText}/${networkText}`);
      error.code = 5004;
      throw error;
    }
    return scoped;
  }

  if (chainText) {
    const chainItems = familyItems.filter((item) => item.chain === chainText);
    if (chainItems.length === 0) {
      const error = new Error(`chain is not configured for family ${familyText}: ${chainText}`);
      error.code = 5004;
      throw error;
    }
    if (networkText) {
      const scoped = chainItems.find((item) => item.network === networkText);
      if (!scoped) {
        const error = new Error(`chain network is not configured: ${chainText}/${networkText}`);
        error.code = 5004;
        throw error;
      }
      return scoped;
    }
    return chainItems.find((item) => item.isDefault) || chainItems[0];
  }

  if (networkText) {
    const scoped = familyItems.find((item) => item.network === networkText);
    if (!scoped) {
      const error = new Error(`network is not configured for family ${familyText}: ${networkText}`);
      error.code = 5004;
      throw error;
    }
    return scoped;
  }

  return familyItems.find((item) => item.isDefault) || familyItems[0];
}
