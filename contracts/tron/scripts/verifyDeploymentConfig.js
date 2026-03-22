import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

function loadEnvFromFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = value;
  }
}

function resolveApiEnvPath() {
  function withExampleFallback(targetPath) {
    if (fs.existsSync(targetPath)) return targetPath;
    if (!targetPath.endsWith(".example")) {
      const examplePath = `${targetPath}.example`;
      if (fs.existsSync(examplePath)) return examplePath;
    }
    return targetPath;
  }
  const explicit = String(process.env.ENV_FILE || "").trim();
  if (explicit) {
    const resolved = path.isAbsolute(explicit) ? explicit : path.resolve(process.cwd(), explicit);
    return withExampleFallback(resolved);
  }
  const candidates = [
    path.resolve(process.cwd(), "services/api/.env"),
    path.resolve(process.cwd(), "../services/api/.env"),
    path.resolve(process.cwd(), "../../services/api/.env"),
  ];
  for (const candidate of candidates) {
    const resolved = withExampleFallback(candidate);
    if (fs.existsSync(resolved)) return resolved;
  }
  return withExampleFallback(path.resolve(process.cwd(), "services/api/.env"));
}

function parseArgs(argv) {
  const result = { chain: "tron", network: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const token = String(argv[i] || "").trim();
    if ((token === "--chain" || token === "-c") && argv[i + 1]) {
      result.chain = String(argv[i + 1] || "").trim();
      i += 1;
      continue;
    }
    if ((token === "--network" || token === "-n") && argv[i + 1]) {
      result.network = String(argv[i + 1] || "").trim();
      i += 1;
    }
  }
  return result;
}

function mask(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (text.length <= 10) return "********";
  return `${text.slice(0, 6)}...${text.slice(-4)}`;
}

function isValidSharedAddress(address) {
  const text = String(address || "").trim().toLowerCase();
  if (!text) return false;
  if (text === "0x0000000000000000000000000000000000000000") return false;
  if (text === "410000000000000000000000000000000000000000") return false;
  if (text === "t9yd14nj9j7xab4dbgeix9h8unkkhxuwvb") return false;
  return true;
}

async function resolveTargetNetwork(db, { chain, network }) {
  const chainText = String(chain || "tron").trim();
  const networkText = String(network || "").trim();
  if (chainText && networkText) {
    return db.collection("chain_networks").findOne({
      chain: chainText,
      network: networkText,
      status: "active",
    });
  }
  return (
    (await db.collection("chain_networks").findOne({ chain: chainText, status: "active", isDefault: true })) ||
    (await db
      .collection("chain_networks")
      .findOne({ chain: chainText, status: "active" }, { sort: { sort: 1, network: 1 } }))
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const resolvedEnvPath = resolveApiEnvPath();
  loadEnvFromFile(resolvedEnvPath);

  const mongoUri = String(process.env.MONGODB_URI || "").trim();
  if (!mongoUri) {
    throw new Error("MONGODB_URI is required");
  }

  await mongoose.connect(mongoUri, { dbName: undefined, serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;
  if (!db) throw new Error("database not ready");

  const networkConfig = await resolveTargetNetwork(db, args);
  if (!networkConfig) {
    throw new Error(
      `active chain_network is missing for ${String(args.chain || "tron").trim()}/${String(args.network || "").trim() || "*"}`,
    );
  }

  const chain = String(networkConfig.chain || "").trim();
  const network = String(networkConfig.network || "").trim();
  const family = String(networkConfig.family || chain).trim().toLowerCase();
  const rpcUrl = String(networkConfig.rpcUrl || "").trim();
  const apiKey = String(networkConfig.apiKey || "").trim();
  const writePrivateKey = String(networkConfig.writePrivateKey || "").trim();
  const signerPrivateKey = String(networkConfig.signerPrivateKey || "").trim();
  const fallbackSigner = signerPrivateKey || writePrivateKey;

  const sharedContract = await db.collection("chain_contracts").findOne({
    chain,
    network,
    contractType: "shared_payment",
    status: "active",
  });
  const sharedAddress = String(sharedContract?.address || "").trim();

  const checks = [
    { key: "family", ok: family === "tron", detail: family || "missing" },
    { key: "rpcUrl", ok: Boolean(rpcUrl), detail: rpcUrl || "missing" },
    { key: "writePrivateKey", ok: Boolean(writePrivateKey), detail: writePrivateKey ? mask(writePrivateKey) : "missing" },
    { key: "signerPrivateKey", ok: Boolean(fallbackSigner), detail: signerPrivateKey ? mask(signerPrivateKey) : writePrivateKey ? "fallback=writePrivateKey" : "missing" },
    { key: "apiKey", ok: true, detail: apiKey ? "configured" : "empty (optional)" },
    { key: "sharedContract", ok: isValidSharedAddress(sharedAddress), detail: sharedAddress || "missing" },
  ];

  const failed = checks.filter((item) => !item.ok);
  const payload = {
    ok: failed.length === 0,
    envFile: resolvedEnvPath,
    scope: { chain, network },
    checks,
  };
  console.log(JSON.stringify(payload, null, 2));
  if (failed.length > 0) process.exitCode = 1;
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
