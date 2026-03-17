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
  sharedFees: {
    payFeeRateBps: env.tronSharedPayFeeRateBps,
    withdrawFeeRateBps: env.tronSharedWithdrawFeeRateBps,
  },
};
