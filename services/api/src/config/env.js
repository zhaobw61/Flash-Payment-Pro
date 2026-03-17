import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiEnvPath = path.resolve(__dirname, "../../.env");

dotenv.config({ path: apiEnvPath });

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 3000),
  mongodbUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/flash_payment",

  tronApiKey: process.env.TRON_API_KEY || "",
  tronFullHost: process.env.TRON_FULL_HOST || "https://nile.trongrid.io",
  tronPrivateKey: process.env.TRON_PRIVATE_KEY || "",
  tronSignerPrivateKey: process.env.TRON_SIGNER_PRIVATE_KEY || process.env.TRON_PRIVATE_KEY || "",
  tronSharedPayFeeRateBps: Number(process.env.TRON_SHARED_PAY_FEE_RATE_BPS || 15),
  tronSharedWithdrawFeeRateBps: Number(process.env.TRON_SHARED_WITHDRAW_FEE_RATE_BPS || 15),

  tronSharedContractAddress: process.env.TRON_SHARED_CONTRACT_ADDRESS || "",
  tronFactoryContractAddress: process.env.TRON_FACTORY_CONTRACT_ADDRESS || "",

  tronListenerEnabled: process.env.TRON_LISTENER_ENABLED === "true",
  tronListenerIntervalMs: Number(process.env.TRON_LISTENER_INTERVAL_MS || 8000),
  tronListenerConfirmations: Number(process.env.TRON_LISTENER_CONFIRMATIONS || 1),
  tronListenerFromTimestamp: Number(process.env.TRON_LISTENER_FROM_TIMESTAMP || 0),

  tronScannerEnabled: process.env.TRON_SCANNER_ENABLED === "true",
  tronScannerIntervalMs: Number(process.env.TRON_SCANNER_INTERVAL_MS || 3000),
  tronScannerBatchBlocks: Number(process.env.TRON_SCANNER_BATCH_BLOCKS || 200),
  tronScannerStartBlock: Number(process.env.TRON_SCANNER_START_BLOCK || 0),
  tronScannerCursorFile: process.env.TRON_SCANNER_CURSOR_FILE || "",
  tronScannerLockFile: process.env.TRON_SCANNER_LOCK_FILE || "",
  tronScannerLockStaleMs: Number(process.env.TRON_SCANNER_LOCK_STALE_MS || 15000),
};
