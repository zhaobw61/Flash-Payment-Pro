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

function toInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function normalizeAddress(address) {
  return String(address || "").trim();
}

async function main() {
  const envFile = resolveEnvFile();
  dotenv.config({ path: envFile });

  const mongoUri = String(process.env.MONGODB_URI || "").trim();
  if (!mongoUri) throw new Error("MONGODB_URI is required");

  const chain = "tron";
  const network = "nile";
  const chainId = String(process.env.TRON_CHAIN_ID || "3448148188").trim();
  const rpcUrl = String(process.env.TRON_FULL_HOST || "https://nile.trongrid.io").trim();
  const apiKey = String(process.env.TRON_API_KEY || "").trim();
  const writePrivateKey = String(process.env.TRON_PRIVATE_KEY || "").trim();
  const signerPrivateKey = String(process.env.TRON_SIGNER_PRIVATE_KEY || writePrivateKey).trim();
  const sharedContractAddress = normalizeAddress(process.env.TRON_SHARED_CONTRACT_ADDRESS || "");
  const scannerEnabled = String(process.env.TRON_SCANNER_ENABLED || "true").trim().toLowerCase() !== "false";
  const scannerConfirmations = toInt(process.env.TRON_LISTENER_CONFIRMATIONS, 1);
  const scannerIntervalMs = toInt(process.env.TRON_SCANNER_INTERVAL_MS, 3000);
  const scannerBatchSize = toInt(process.env.TRON_SCANNER_BATCH_BLOCKS, 200);

  const now = new Date().toISOString();
  await mongoose.connect(mongoUri, { dbName: undefined, serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;
  if (!db) throw new Error("database not ready");

  await db.collection("chain_networks").updateOne(
    { chain, network },
    {
      $set: {
        chain,
        family: "tron",
        network,
        chainId,
        rpcUrl,
        apiKey,
        writePrivateKey,
        signerPrivateKey,
        explorerBaseUrl: "https://nile.tronscan.org/#",
        nativeToken: "TRX",
        confirmations: scannerConfirmations,
        status: "active",
        isDefault: true,
        sort: 100,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );

  if (sharedContractAddress) {
    await db.collection("chain_contracts").updateOne(
      { chain, network, contractType: "shared_payment" },
      {
        $set: {
          chain,
          network,
          contractType: "shared_payment",
          address: sharedContractAddress,
          version: "v1",
          abiKey: "shared_payment_tron",
          status: "active",
          deployedAt: now,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );

    const taskId = `${chain}:${network}:shared_payment:${sharedContractAddress}`;
    await db.collection("scanner_tasks").updateOne(
      { taskId },
      {
        $set: {
          taskId,
          chain,
          network,
          contractType: "shared_payment",
          contractAddress: sharedContractAddress,
          startBlock: 0,
          confirmations: scannerConfirmations,
          intervalMs: scannerIntervalMs,
          batchSize: scannerBatchSize,
          status: scannerEnabled ? "active" : "inactive",
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
  }

  const networkDoc = await db.collection("chain_networks").findOne(
    { chain, network },
    { projection: { _id: 0, chain: 1, network: 1, chainId: 1, rpcUrl: 1, nativeToken: 1, confirmations: 1, isDefault: 1 } },
  );
  const contractDoc = await db.collection("chain_contracts").findOne(
    { chain, network, contractType: "shared_payment" },
    { projection: { _id: 0, chain: 1, network: 1, contractType: 1, address: 1, status: 1 } },
  );
  const scannerDoc = await db.collection("scanner_tasks").findOne(
    { chain, network, contractType: "shared_payment" },
    { projection: { _id: 0, taskId: 1, intervalMs: 1, batchSize: 1, confirmations: 1, status: 1 } },
  );

  console.log(
    JSON.stringify(
      {
        ok: true,
        envFile,
        imported: {
          chainNetwork: networkDoc,
          sharedContract: contractDoc,
          scannerTask: scannerDoc,
        },
        secrets: {
          apiKeyConfigured: Boolean(apiKey),
          writePrivateKeyConfigured: Boolean(writePrivateKey),
          signerPrivateKeyConfigured: Boolean(signerPrivateKey),
        },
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
