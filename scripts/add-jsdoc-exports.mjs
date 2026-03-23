import fs from "node:fs";
import path from "node:path";

const targets = [
  path.resolve(process.cwd(), "services/api/src/controllers"),
  path.resolve(process.cwd(), "services/api/src/services"),
];

function listJsFiles(dir) {
  const result = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      result.push(...listJsFiles(full));
      continue;
    }
    if (stat.isFile() && full.endsWith(".js")) result.push(full);
  }
  return result;
}

function parseParams(signature = "") {
  const rawParts = signature
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const params = [];
  let index = 1;
  for (const rawPart of rawParts) {
    const withoutDefault = rawPart.split("=")[0].trim();
    const plain = withoutDefault.replace(/^\.\.\./, "").trim();
    if (!plain) continue;
    if (plain.startsWith("{") || plain.startsWith("[")) {
      params.push(`param${index}`);
      index += 1;
      continue;
    }
    params.push(plain);
  }
  return params;
}

function hasLeadingJsdoc(lines, index) {
  for (let i = index - 1; i >= 0; i -= 1) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.endsWith("*/")) return true;
    return false;
  }
  return false;
}

function buildJsdoc(functionName, paramNames, isAsync) {
  const lines = [];
  lines.push("/**");
  lines.push(` * ${functionName} 接口函数。`);
  for (const paramName of paramNames) {
    lines.push(` * @param {any} ${paramName}`);
  }
  lines.push(` * @returns {${isAsync ? "Promise<any>" : "any"}}`);
  lines.push(" */");
  return lines;
}

function processFile(filePath) {
  const source = fs.readFileSync(filePath, "utf8");
  const lines = source.split(/\r?\n/);
  const output = [];
  let inserted = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const match = line.match(/^export\s+(async\s+)?function\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)\s*\{/);
    if (match && !hasLeadingJsdoc(lines, i)) {
      const isAsync = Boolean(match[1]);
      const functionName = String(match[2] || "").trim();
      const params = parseParams(String(match[3] || ""));
      output.push(...buildJsdoc(functionName, params, isAsync));
      inserted += 1;
    }
    output.push(line);
  }

  if (inserted > 0) {
    fs.writeFileSync(filePath, `${output.join("\n")}\n`, "utf8");
  }
  return inserted;
}

let changedFiles = 0;
let insertedCount = 0;
for (const target of targets) {
  const files = listJsFiles(target);
  for (const filePath of files) {
    const inserted = processFile(filePath);
    if (inserted > 0) {
      changedFiles += 1;
      insertedCount += inserted;
    }
  }
}

console.log(
  JSON.stringify(
    {
      ok: true,
      changedFiles,
      insertedCount,
    },
    null,
    2,
  ),
);
