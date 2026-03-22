import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import TronWeb from "tronweb";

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
  const result = {
    chain: "tron",
    network: "",
    artifactPath: "",
    payFeeBps: Number.NaN,
    withdrawFeeBps: Number.NaN,
    feeLimit: Number.NaN,
  };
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
      continue;
    }
    if (token === "--artifact" && argv[i + 1]) {
      result.artifactPath = String(argv[i + 1] || "").trim();
      i += 1;
      continue;
    }
    if (token === "--pay-fee-bps" && argv[i + 1]) {
      result.payFeeBps = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (token === "--withdraw-fee-bps" && argv[i + 1]) {
      result.withdrawFeeBps = Number(argv[i + 1]);
      i += 1;
      continue;
    }
    if (token === "--fee-limit" && argv[i + 1]) {
      result.feeLimit = Number(argv[i + 1]);
      i += 1;
    }
  }
  return result;
}

function isFiniteNumber(value) {
  return Number.isFinite(Number(value));
}

function normalizeAddressHexToBase58(input) {
  const value = String(input || "").trim();
  if (!value) return "";
  try {
    if (value.startsWith("41") || value.startsWith("0x")) {
      return TronWeb.utils.address.fromHex(value);
    }
  } catch {
    return value;
  }
  return value;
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

  const defaultByChain = await db.collection("chain_networks").findOne({
    chain: chainText,
    status: "active",
    isDefault: true,
  });
  if (defaultByChain) return defaultByChain;

  const firstByChain = await db.collection("chain_networks").findOne(
    {
      chain: chainText,
      status: "active",
    },
    { sort: { sort: 1, network: 1 } },
  );
  if (firstByChain) return firstByChain;

  return null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const resolvedEnvPath = resolveApiEnvPath();
  loadEnvFromFile(resolvedEnvPath);

  const mongoUri = String(process.env.MONGODB_URI || "").trim();
  if (!mongoUri) {
    throw new Error("MONGODB_URI is required (deploy script reads chain config from config center)");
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

  const family = String(networkConfig.family || networkConfig.chain || "").trim().toLowerCase();
  if (family !== "tron") {
    throw new Error(`deploySharedContract only supports tron family, current=${family || "unknown"}`);
  }

  const chain = String(networkConfig.chain || "tron").trim();
  const network = String(networkConfig.network || "").trim();
  const fullHost = String(networkConfig.rpcUrl || "").trim();
  const apiKey = String(networkConfig.apiKey || "").trim();
  const privateKey = String(networkConfig.writePrivateKey || "").trim();
  const signerPrivateKey = String(networkConfig.signerPrivateKey || privateKey).trim();
  const paymentFeeRate = isFiniteNumber(args.payFeeBps)
    ? Number(args.payFeeBps)
    : Number(process.env.SHARED_PAY_FEE_RATE_BPS || 15);
  const withdrawFeeRate = isFiniteNumber(args.withdrawFeeBps)
    ? Number(args.withdrawFeeBps)
    : Number(process.env.SHARED_WITHDRAW_FEE_RATE_BPS || 15);
  const feeLimit = isFiniteNumber(args.feeLimit) ? Number(args.feeLimit) : Number(process.env.SHARED_DEPLOY_FEE_LIMIT || 2_000_000_000);
  const artifactPath = args.artifactPath
    ? path.isAbsolute(args.artifactPath)
      ? args.artifactPath
      : path.resolve(process.cwd(), args.artifactPath)
    : process.env.SHARED_ARTIFACT_PATH
      ? path.resolve(process.cwd(), process.env.SHARED_ARTIFACT_PATH)
      : path.resolve("bin/contracts/tron/contracts/SharedPayment.json");

  if (!fullHost || !privateKey || !signerPrivateKey) {
    throw new Error(`config center missing rpcUrl/writePrivateKey/signerPrivateKey for ${chain}/${network}`);
  }
  if (!fs.existsSync(artifactPath)) {
    throw new Error(`compiled artifact is missing: ${artifactPath}`);
  }

  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
  if (!artifact?.abi || !artifact?.bytecode) {
    throw new Error("artifact must contain abi + bytecode");
  }

  const signerAddress = TronWeb.utils.address.fromPrivateKey(signerPrivateKey);
  const tronWeb = new TronWeb.TronWeb({
    fullHost,
    privateKey,
    headers: apiKey ? { "TRON-PRO-API-KEY": apiKey } : undefined,
  });

  console.log(`[deploySharedContract] chain=${chain} network=${network}`);
  console.log(`[deploySharedContract] envFile=${resolvedEnvPath}`);
  console.log(`[deploySharedContract] signer=${signerAddress}`);
  console.log(`[deploySharedContract] feeBps payment=${paymentFeeRate}, withdraw=${withdrawFeeRate}`);

  const contract = await tronWeb.contract().new({
    abi: artifact.abi,
    bytecode: artifact.bytecode,
    feeLimit,
    parameters: [signerAddress, paymentFeeRate, withdrawFeeRate],
  });

  const addressBase58 = normalizeAddressHexToBase58(contract.address);
  const now = new Date().toISOString();
  await db.collection("chain_contracts").updateOne(
    {
      chain,
      network,
      contractType: "shared_payment",
    },
    {
      $set: {
        address: addressBase58,
        status: "active",
        version: "v1",
        abiKey: "shared_payment_tron",
        deployedAt: now,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true },
  );

  const deployment = {
    chain,
    network,
    addressHex: contract.address,
    addressBase58,
    signerAddress,
    paymentFeeRate,
    withdrawFeeRate,
    feeLimit,
    deployedAt: now,
  };

  const deploymentDir = path.resolve("contracts/tron/deployments");
  fs.mkdirSync(deploymentDir, { recursive: true });
  fs.writeFileSync(path.resolve(deploymentDir, "shared.json"), JSON.stringify(deployment, null, 2));
  fs.writeFileSync(path.resolve(deploymentDir, `shared.${chain}.${network}.json`), JSON.stringify(deployment, null, 2));
  console.log(JSON.stringify(deployment, null, 2));
}

main()
  .catch((error) => {
    console.error("[deploySharedContract] failed", error?.message || error);
    process.exit(1);
  })
  .finally(async () => {
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
  });
