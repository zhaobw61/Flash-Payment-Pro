import mongoose from "mongoose";
import { parseEnvFile, resolveExistingEnvFile, maskMongoUri, shorten } from "./network-env-utils.mjs";

const requestedEnvFile = process.argv[2] || process.env.ENV_FILE || "services/api/.env";
const resolvedInput = resolveExistingEnvFile(requestedEnvFile, { allowExampleFallback: true });
const { path, env } = parseEnvFile(resolvedInput);

function nowIso() {
  return new Date().toISOString();
}

async function readConfigCenterSnapshot(mongoUri) {
  const dbConnection = await mongoose.connect(mongoUri, {
    dbName: undefined,
    serverSelectionTimeoutMS: 5000,
  });
  const db = dbConnection.connection.db;
  if (!db) throw new Error("database not ready");

  const [networks, contracts, scannerTasks] = await Promise.all([
    db.collection("chain_networks").find({ status: "active" }).sort({ sort: 1, chain: 1, network: 1 }).toArray(),
    db.collection("chain_contracts").find({ status: "active" }).toArray(),
    db.collection("scanner_tasks").find({ status: "active" }).toArray(),
  ]);

  const normalizedNetworks = (networks || []).map((item) => ({
    chain: String(item?.chain || "").trim(),
    network: String(item?.network || "").trim(),
    family: String(item?.family || "").trim(),
    chainId: String(item?.chainId || "").trim(),
    nativeToken: String(item?.nativeToken || "").trim(),
    rpcUrl: String(item?.rpcUrl || "").trim(),
    confirmations: Number(item?.confirmations || 0),
    isDefault: Boolean(item?.isDefault),
    apiKeyConfigured: Boolean(String(item?.apiKey || "").trim()),
    writePrivateKeyConfigured: Boolean(String(item?.writePrivateKey || "").trim()),
    signerPrivateKeyConfigured: Boolean(String(item?.signerPrivateKey || "").trim()),
  }));

  const defaultNetwork =
    normalizedNetworks.find((item) => item.isDefault) ||
    normalizedNetworks.find((item) => item.chain === "tron") ||
    normalizedNetworks[0] ||
    null;

  return {
    defaultNetwork,
    chainNetworks: normalizedNetworks,
    sharedContracts: (contracts || [])
      .filter((item) => String(item?.contractType || "").trim() === "shared_payment")
      .map((item) => ({
        chain: String(item?.chain || "").trim(),
        network: String(item?.network || "").trim(),
        status: String(item?.status || "").trim(),
        address: shorten(item?.address || ""),
      })),
    scannerTasks: (scannerTasks || []).map((item) => ({
      taskId: String(item?.taskId || "").trim(),
      chain: String(item?.chain || "").trim(),
      network: String(item?.network || "").trim(),
      contractType: String(item?.contractType || "").trim(),
      status: String(item?.status || "").trim(),
      intervalMs: Number(item?.intervalMs || 0),
      batchSize: Number(item?.batchSize || 0),
      confirmations: Number(item?.confirmations || 0),
    })),
  };
}

async function main() {
  const payload = {
    checkedAt: nowIso(),
    envFile: path,
    isExampleFallback: path.endsWith(".example"),
    nodeEnv: env.NODE_ENV || "development",
    port: env.PORT || "3000",
    mongodbUri: maskMongoUri(env.MONGODB_URI || ""),
    webhookWorkerIntervalMs: env.WEBHOOK_DELIVERY_WORKER_INTERVAL_MS || "",
    webhookTimeoutMs: env.WEBHOOK_DELIVERY_TIMEOUT_MS || "",
    adminJwtConfigured: Boolean(String(env.ADMIN_JWT_SECRET || "").trim()),
    adminRegisterKeyConfigured: Boolean(String(env.ADMIN_REGISTER_KEY || "").trim()),
    configCenter: {
      connected: false,
      error: "",
      defaultNetwork: null,
      chainNetworks: [],
      sharedContracts: [],
      scannerTasks: [],
    },
  };

  const mongoUri = String(env.MONGODB_URI || "").trim();
  if (mongoUri) {
    try {
      const snapshot = await readConfigCenterSnapshot(mongoUri);
      payload.configCenter = {
        connected: true,
        error: "",
        ...snapshot,
      };
    } catch (error) {
      payload.configCenter.connected = false;
      payload.configCenter.error = error?.message || String(error);
    } finally {
      try {
        await mongoose.disconnect();
      } catch {
        // ignore
      }
    }
  } else {
    payload.configCenter.error = "MONGODB_URI is missing";
  }

  console.log(JSON.stringify(payload, null, 2));
}

main().catch((error) => {
  console.error(
    JSON.stringify(
      {
        ok: false,
        error: error?.message || String(error),
      },
      null,
      2,
    ),
  );
  process.exit(1);
});
