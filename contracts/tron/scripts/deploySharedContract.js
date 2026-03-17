import fs from "fs";
import path from "path";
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
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFromFile(path.resolve(process.cwd(), "services/api/.env"));

const network = process.env.TRON_NETWORK || "nile";
const fullHost = process.env.TRON_FULL_HOST;
const privateKey = process.env.TRON_PRIVATE_KEY;
const signerPrivateKey = process.env.TRON_SIGNER_PRIVATE_KEY || privateKey;
const paymentFeeRate = Number(process.env.TRON_SHARED_PAY_FEE_RATE_BPS || 15);
const withdrawFeeRate = Number(process.env.TRON_SHARED_WITHDRAW_FEE_RATE_BPS || 15);
const artifactPath =
  process.env.TRON_SHARED_ARTIFACT_PATH || path.resolve("bin/contracts/tron/contracts/SharedPayment.json");

if (!fullHost || !privateKey || !signerPrivateKey) {
  console.error("Missing env: TRON_FULL_HOST, TRON_PRIVATE_KEY, TRON_SIGNER_PRIVATE_KEY");
  process.exit(1);
}

if (!fs.existsSync(artifactPath)) {
  console.error(`Missing compiled artifact: ${artifactPath}`);
  console.error("Build the contract first and point TRON_SHARED_ARTIFACT_PATH to the artifact JSON containing abi + bytecode.");
  process.exit(1);
}

const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
if (!artifact?.abi || !artifact?.bytecode) {
  console.error("Artifact must contain abi and bytecode fields.");
  process.exit(1);
}

const signerAddress = TronWeb.utils.address.fromPrivateKey(signerPrivateKey);
const tronWeb = new TronWeb.TronWeb({
  fullHost,
  privateKey,
  headers: process.env.TRON_API_KEY ? { "TRON-PRO-API-KEY": process.env.TRON_API_KEY } : undefined,
});

console.log(`[deploySharedContract] network=${network}`);
console.log(`[deploySharedContract] signer=${signerAddress}`);
console.log(`[deploySharedContract] paymentFeeRateBps=${paymentFeeRate}`);
console.log(`[deploySharedContract] withdrawFeeRateBps=${withdrawFeeRate}`);

const contract = await tronWeb.contract().new({
  abi: artifact.abi,
  bytecode: artifact.bytecode,
  feeLimit: Number(process.env.TRON_DEPLOY_FEE_LIMIT || 2_000_000_000),
  parameters: [signerAddress, paymentFeeRate, withdrawFeeRate],
});

const deployment = {
  network,
  addressHex: contract.address,
  addressBase58: TronWeb.utils.address.fromHex(contract.address),
  signerAddress,
  paymentFeeRate,
  withdrawFeeRate,
  deployedAt: new Date().toISOString(),
};

const outputPath = path.resolve("contracts/tron/deployments/shared.json");
fs.writeFileSync(outputPath, JSON.stringify(deployment, null, 2));

console.log(JSON.stringify(deployment, null, 2));
