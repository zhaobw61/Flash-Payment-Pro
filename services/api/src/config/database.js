import mongoose from "mongoose";
import {
  ChallengeModel,
  CredentialModel,
  DeploymentModel,
  MerchantModel,
  OrderModel,
  PaymentLinkModel,
  PaymentModel,
  ProjectModel,
  ScannerCursorModel,
  ScannerLockModel,
  WebhookDeliveryModel,
  WebhookModel,
} from "../models/index.js";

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

// 步骤1：基于 Mongoose Model 定义创建索引。
// 步骤2：确保索引由 schema 统一维护，避免双轨配置漂移。
async function ensureIndexes() {
  await Promise.all([
    MerchantModel.createIndexes(),
    ChallengeModel.createIndexes(),
    ProjectModel.createIndexes(),
    OrderModel.createIndexes(),
    PaymentLinkModel.createIndexes(),
    CredentialModel.createIndexes(),
    PaymentModel.createIndexes(),
    WebhookModel.createIndexes(),
    WebhookDeliveryModel.createIndexes(),
    DeploymentModel.createIndexes(),
    ScannerCursorModel.createIndexes(),
    ScannerLockModel.createIndexes(),
  ]);
}

// 步骤1：建立数据库连接（含并发保护与连接状态判断）。
// 步骤2：初始化模型索引并返回连接信息。
export async function connectDatabase(uri) {
  if (mongoose.connection.readyState === 1 && db) {
    // eslint-disable-next-line no-console
    console.log(`[db] reuse connection db=${db.databaseName} readyState=${mongoose.connection.readyState}`);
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
    // eslint-disable-next-line no-console
    console.log(
      `[db] connected uri=${maskMongoUri(mongoUri)} db=${db.databaseName} readyState=${mongoose.connection.readyState}`,
    );
    return { connected: true, dbName: db.databaseName };
  })();

  try {
    return await connectingPromise;
  } finally {
    connectingPromise = null;
  }
}
