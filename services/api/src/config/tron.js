import { env } from "./env.js";

export const tronConfig = {
  chain: "tron",
  network: "nile",
  chainId: "3448148188",
  fullHost: env.tronFullHost,
  apiKey: env.tronApiKey,
  privateKey: env.tronPrivateKey,
  nativeToken: "TRX",
  contracts: {
    shared: env.tronSharedContractAddress,
    factory: env.tronFactoryContractAddress,
  },
  listener: {
    enabled: env.tronListenerEnabled,
    intervalMs: env.tronListenerIntervalMs,
    confirmations: env.tronListenerConfirmations,
    fromTimestamp: env.tronListenerFromTimestamp,
  },
  scanner: {
    enabled: env.tronScannerEnabled,
    intervalMs: env.tronScannerIntervalMs,
    batchBlocks: env.tronScannerBatchBlocks,
    startBlock: env.tronScannerStartBlock,
    cursorFile: env.tronScannerCursorFile,
    lockFile: env.tronScannerLockFile,
    lockStaleMs: env.tronScannerLockStaleMs,
  },
  sharedFees: {
    payFeeRateBps: env.tronSharedPayFeeRateBps,
    withdrawFeeRateBps: env.tronSharedWithdrawFeeRateBps,
  },
};
