const fs = require("fs");
const path = require("path");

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

const required = [
  "TRON_PRIVATE_KEY",
  "TRON_FULL_HOST",
  "TRON_SIGNER_PRIVATE_KEY",
  "TRON_FEE_VAULT_ADDRESS",
];
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error("Missing env:", missing.join(", "));
  process.exit(1);
}

console.log("Deployment config is valid.");
