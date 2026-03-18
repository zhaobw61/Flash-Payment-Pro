import { env } from "./env.js";

export const tronConfig = {
  // 链标识
  chain: "tron",
  // 网络名称
  network: "nile",
  // 链 ID（TRON Nile）
  chainId: "3448148188",
  // 节点地址
  fullHost: env.tronFullHost,
  // TronGrid API Key（可选）
  apiKey: env.tronApiKey,
  // 服务端链上交易签名私钥
  privateKey: env.tronPrivateKey,
  // 原生代币符号
  nativeToken: "TRX",
  contracts: {
    // 共享支付合约地址
    shared: env.tronSharedContractAddress,
  },
  listener: {
    // 是否启用事件监听
    enabled: env.tronListenerEnabled,
    // 确认块数量
    confirmations: env.tronListenerConfirmations,
    // 监听起始时间戳（毫秒）
    fromTimestamp: env.tronListenerFromTimestamp,
  },
  scanner: {
    // 是否启用链上扫描
    enabled: env.tronScannerEnabled,
    // 扫描轮询间隔（毫秒）
    intervalMs: env.tronScannerIntervalMs,
    // 每批扫描区块数
    batchBlocks: env.tronScannerBatchBlocks,
    // 每轮 tick 最多连续处理的批次数
    maxBatchesPerTick: env.tronScannerMaxBatchesPerTick,
    // 扫描起始区块
    startBlock: env.tronScannerStartBlock,
    // 扫描游标文件
    cursorFile: env.tronScannerCursorFile,
    // 扫描锁文件
    lockFile: env.tronScannerLockFile,
    // 锁过期时间（毫秒）
    lockStaleMs: env.tronScannerLockStaleMs,
  },
};
