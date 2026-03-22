import mongoose from "mongoose";
import {
  AdminUserModel,
  ChainContractModel,
  ChainNetworkModel,
  ChallengeModel,
  CredentialModel,
  MerchantModel,
  OrderModel,
  PaymentLinkModel,
  PaymentModel,
  PublicRateLimitModel,
  ProjectModel,
  ScannerBatchModel,
  ScannerCursorModel,
  ScannerLockModel,
  TokenOptionModel,
  ScannerTaskModel,
  WebhookDeliveryModel,
  WebhookModel,
} from "../models/index.js";
import { info } from "../utils/logger.js";
import { ensureDefaultChainConfigs } from "../services/ChainConfigService.js";
import { ensureDefaultTokenOptions } from "../services/TokenService.js";

let db = null;
let connectingPromise = null;

/**
 * 脱敏 MongoDB URI，避免在日志中泄漏账号密码。
 * @param {string} uri 原始 URI。
 * @returns {string}
 */
function maskMongoUri(uri) {
  return String(uri || "").replace(/\/\/([^:@/]+):([^@/]+)@/, "//***:***@");
}

function resolveDbName(uri) {
  try {
    const parsed = new URL(uri);
    const dbName = parsed.pathname?.replace(/^\//, "") || "";
    return dbName || "flash_payment";
  } catch {
    return "flash_payment";
  }
}

async function ensureIndexes() {
  await Promise.all([
    MerchantModel.createIndexes(),
    AdminUserModel.createIndexes(),
    ChallengeModel.createIndexes(),
    ChainNetworkModel.createIndexes(),
    ChainContractModel.createIndexes(),
    ProjectModel.createIndexes(),
    OrderModel.createIndexes(),
    PaymentLinkModel.createIndexes(),
    CredentialModel.createIndexes(),
    TokenOptionModel.createIndexes(),
    PaymentModel.createIndexes(),
    PublicRateLimitModel.createIndexes(),
    WebhookModel.createIndexes(),
    WebhookDeliveryModel.createIndexes(),
    ScannerCursorModel.createIndexes(),
    ScannerLockModel.createIndexes(),
    ScannerBatchModel.createIndexes(),
    ScannerTaskModel.createIndexes(),
  ]);
}

export async function connectDatabase(uri) {
  if (mongoose.connection.readyState === 1 && db) {
    info("database", "reuse connection", {
      dbName: db.databaseName,
      readyState: mongoose.connection.readyState,
    });
    return { connected: true, dbName: db.databaseName };
  }
  if (connectingPromise) return connectingPromise;

  connectingPromise = (async () => {
    const mongoUri = String(uri || "").trim();
    if (!mongoUri) {
      throw new Error("MONGODB_URI is required");
    }

    const resolvedDbName = resolveDbName(mongoUri);
    const connectOptions = { dbName: resolvedDbName };

    await mongoose.connect(mongoUri, connectOptions);
    db = mongoose.connection.db;
    if (!db) {
      throw new Error("mongoose database connection is not ready");
    }

    await ensureIndexes();
    await ensureDefaultChainConfigs();
    await ensureDefaultTokenOptions();
    info("database", "connected", {
      uri: maskMongoUri(mongoUri),
      dbName: db.databaseName,
      readyState: mongoose.connection.readyState,
    });
    return { connected: true, dbName: db.databaseName };
  })();

  try {
    return await connectingPromise;
  } finally {
    connectingPromise = null;
  }
}
