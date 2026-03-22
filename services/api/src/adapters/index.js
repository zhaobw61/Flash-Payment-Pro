import { EvmAdapter } from "./evm/EvmAdapter.js";
import { EvmScannerAdapter } from "./evm/EvmScannerAdapter.js";
import { TronAdapter } from "./tron/TronAdapter.js";
import { TronPaymentAdapter } from "./tron/TronPaymentAdapter.js";
import { TronScannerAdapter } from "./tron/TronScannerAdapter.js";

export function createChainAdapter(config = {}) {
  const family = String(config.family || config.chain || "").trim().toLowerCase();
  if (family === "tron") return new TronAdapter(config);
  if (family === "evm" || family === "eth" || family === "ethereum" || family === "bsc") return new EvmAdapter(config);
  throw new Error(`unsupported chain family: ${family || "unknown"}`);
}

export function createPaymentAdapter(config = {}) {
  const family = String(config.family || config.chain || "").trim().toLowerCase();
  if (family === "tron") return new TronPaymentAdapter(config);
  if (family === "evm" || family === "eth" || family === "ethereum" || family === "bsc") {
    throw new Error("evm payment adapter is not implemented yet");
  }
  throw new Error(`unsupported payment adapter family: ${family || "unknown"}`);
}

export function createScannerAdapter(config = {}) {
  const family = String(config.family || config.chain || "").trim().toLowerCase();
  if (family === "tron") return new TronScannerAdapter(config);
  if (family === "evm" || family === "eth" || family === "ethereum" || family === "bsc") return new EvmScannerAdapter(config);
  throw new Error(`unsupported scanner adapter family: ${family || "unknown"}`);
}
