import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

let cache = null;

function configFilePath() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  return path.resolve(__dirname, "./token-options.json");
}

function readRawConfig() {
  const filePath = configFilePath();
  const text = fs.readFileSync(filePath, "utf8");
  return JSON.parse(text);
}

function normalizeAlias(value) {
  return String(value || "").trim();
}

export function loadTokenOptionsConfig() {
  if (cache) return cache;
  const raw = readRawConfig();

  const native = raw?.nativeToken || {};
  const nativeAliases = Array.isArray(native.aliases) ? native.aliases.map(normalizeAlias).filter(Boolean) : [];
  const normalizedNative = {
    code: String(native.code || "TRX").toUpperCase(),
    symbol: String(native.symbol || native.code || "TRX").toUpperCase(),
    name: String(native.name || "TRON"),
    contractAddress: String(native.contractAddress || "").trim(),
    aliases: nativeAliases,
    decimals: Number(native.decimals ?? 6),
    icon: String(native.icon || ""),
  };

  const defaultTokens = Array.isArray(raw?.defaultTokens) ? raw.defaultTokens : [];

  cache = {
    chain: String(raw?.chain || "tron"),
    network: String(raw?.network || "nile"),
    nativeToken: normalizedNative,
    defaultTokens,
  };
  return cache;
}

export function getNativeTokenProfile() {
  const config = loadTokenOptionsConfig();
  return config.nativeToken;
}
