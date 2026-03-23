import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import mongoose from "mongoose";

function resolveEnvFile() {
  const explicit = String(process.env.ENV_FILE || "").trim();
  if (explicit) {
    const resolved = path.isAbsolute(explicit) ? explicit : path.resolve(process.cwd(), explicit);
    if (fs.existsSync(resolved)) return resolved;
  }
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "services/api/.env"),
    path.resolve(process.cwd(), "../.env"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("env file not found: set ENV_FILE or create services/api/.env");
}

function matchTronNileScope(doc = {}) {
  return String(doc.chain || "").trim().toLowerCase() === "tron"
    && String(doc.network || "").trim().toLowerCase() === "nile";
}

async function main() {
  const envFile = resolveEnvFile();
  dotenv.config({ path: envFile });
  const mongoUri = String(process.env.MONGODB_URI || "").trim();
  if (!mongoUri) throw new Error("MONGODB_URI is required");

  await mongoose.connect(mongoUri, { dbName: undefined, serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;
  if (!db) throw new Error("database is not ready");
  const now = new Date().toISOString();

  const chainNetworks = db.collection("chain_networks");
  const chainContracts = db.collection("chain_contracts");
  const scannerTasks = db.collection("scanner_tasks");
  const tokenOptions = db.collection("token_options");

  const disabledNetworks = await chainNetworks.updateMany(
    {
      $or: [{ chain: { $ne: "tron" } }, { network: { $ne: "nile" } }],
      status: { $ne: "inactive" },
    },
    { $set: { status: "inactive", isDefault: false, updatedAt: now } },
  );

  await chainNetworks.updateOne(
    { chain: "tron", network: "nile" },
    { $set: { status: "active", isDefault: true, updatedAt: now } },
    { upsert: false },
  );

  const disabledContracts = await chainContracts.updateMany(
    {
      $or: [{ chain: { $ne: "tron" } }, { network: { $ne: "nile" } }],
      status: { $ne: "inactive" },
    },
    { $set: { status: "inactive", updatedAt: now } },
  );

  const disabledScannerTasks = await scannerTasks.updateMany(
    {
      $or: [{ chain: { $ne: "tron" } }, { network: { $ne: "nile" } }],
      status: { $ne: "inactive" },
    },
    { $set: { status: "inactive", updatedAt: now } },
  );

  const disabledTokens = await tokenOptions.updateMany(
    {
      $or: [{ chain: { $ne: "tron" } }, { network: { $ne: "nile" } }],
      status: { $ne: "inactive" },
    },
    { $set: { status: "inactive", updatedAt: now } },
  );

  const allNetworks = await chainNetworks.find({}, { projection: { _id: 0, chain: 1, network: 1, status: 1, isDefault: 1 } }).toArray();
  const summary = {
    keptActive: allNetworks.filter((item) => matchTronNileScope(item)),
    inactiveCount: allNetworks.filter((item) => !matchTronNileScope(item)).length,
  };

  console.log(
    JSON.stringify(
      {
        ok: true,
        envFile,
        updated: {
          chainNetworks: disabledNetworks.modifiedCount,
          chainContracts: disabledContracts.modifiedCount,
          scannerTasks: disabledScannerTasks.modifiedCount,
          tokenOptions: disabledTokens.modifiedCount,
        },
        summary,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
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
  })
  .finally(async () => {
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
  });

