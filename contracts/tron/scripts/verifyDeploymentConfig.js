const required = [
  "TRON_NETWORK",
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
