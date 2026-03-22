import fs from "node:fs";
import path from "node:path";

export function resolveEnvFile(input = "") {
  const raw = String(input || process.env.ENV_FILE || "").trim();
  if (!raw) {
    return path.resolve(process.cwd(), "services/api/.env");
  }
  return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
}

export function parseEnvFile(filePath) {
  const resolved = resolveEnvFile(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`env file not found: ${resolved}`);
  }
  const text = fs.readFileSync(resolved, "utf8");
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();
    env[key] = value;
  }
  return { path: resolved, env };
}

export function resolveExistingEnvFile(filePath, { allowExampleFallback = false } = {}) {
  const resolved = resolveEnvFile(filePath);
  if (fs.existsSync(resolved)) return resolved;
  if (allowExampleFallback && !resolved.endsWith(".example")) {
    const examplePath = `${resolved}.example`;
    if (fs.existsSync(examplePath)) return examplePath;
  }
  return resolved;
}

export function maskMongoUri(uri) {
  return String(uri || "").replace(/\/\/([^:@/]+):([^@/]+)@/, "//***:***@");
}

export function shorten(value, head = 8, tail = 6) {
  const text = String(value || "").trim();
  if (!text || text.length <= head + tail + 3) return text;
  return `${text.slice(0, head)}...${text.slice(-tail)}`;
}
