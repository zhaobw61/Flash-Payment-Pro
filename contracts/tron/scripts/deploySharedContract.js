import fs from "fs";
import path from "path";
import TronWeb from "tronweb";

const network = process.env.TRON_NETWORK || "nile";
const fullHost = process.env.TRON_FULL_HOST;
const privateKey = process.env.TRON_PRIVATE_KEY;
const signerPrivateKey = process.env.TRON_SIGNER_PRIVATE_KEY || privateKey;
const feeVault = process.env.TRON_FEE_VAULT_ADDRESS;
const feeRate = Number(process.env.TRON_SHARED_FEE_RATE_BPS || 100);
const artifactPath =
  process.env.TRON_SHARED_ARTIFACT_PATH || path.resolve("bin/contracts/tron/contracts/SharedPayment.json");

if (!fullHost || !privateKey || !signerPrivateKey || !feeVault) {
  console.error("Missing env: TRON_FULL_HOST, TRON_PRIVATE_KEY, TRON_SIGNER_PRIVATE_KEY, TRON_FEE_VAULT_ADDRESS");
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

const signerAddress = TronWeb.address.fromPrivateKey(signerPrivateKey);
const tronWeb = new TronWeb({
  fullHost,
  privateKey,
  headers: process.env.TRON_API_KEY ? { "TRON-PRO-API-KEY": process.env.TRON_API_KEY } : undefined,
});

console.log(`[deploySharedContract] network=${network}`);
console.log(`[deploySharedContract] signer=${signerAddress}`);
console.log(`[deploySharedContract] feeVault=${feeVault}`);
console.log(`[deploySharedContract] feeRateBps=${feeRate}`);

const contract = await tronWeb.contract().new({
  abi: artifact.abi,
  bytecode: artifact.bytecode,
  feeLimit: Number(process.env.TRON_DEPLOY_FEE_LIMIT || 2_000_000_000),
  parameters: [signerAddress, feeVault, feeRate],
});

const deployment = {
  network,
  address: contract.address,
  signerAddress,
  feeVault,
  feeRate,
  deployedAt: new Date().toISOString(),
};

const outputPath = path.resolve("contracts/tron/deployments/shared.json");
fs.writeFileSync(outputPath, JSON.stringify(deployment, null, 2));

console.log(JSON.stringify(deployment, null, 2));
