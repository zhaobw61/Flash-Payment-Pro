import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import readline from "node:readline";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const processes = {
  api: {
    label: "api",
    command: "npm run dev -w @flash-payment/api",
  },
  scanner: {
    label: "scanner",
    command: "npm run scanner:dev -w @flash-payment/api",
  },
  web: {
    label: "web",
    command: "npm run dev -w @flash-payment/web",
  },
  merchant: {
    label: "merchant",
    command: "corepack pnpm -C apps/merchant run dev",
  },
  admin: {
    label: "admin",
    command: "corepack pnpm -C apps/admin run dev",
  },
};

const groups = {
  all: ["api", "scanner", "web", "merchant", "admin"],
  core: ["api", "scanner"],
  clients: ["web", "merchant", "admin"],
};

const target = String(process.argv[2] || "all").trim();
const selected = groups[target];

if (!selected) {
  console.error(`Unknown dev group: ${target}`);
  console.error(`Available groups: ${Object.keys(groups).join(", ")}`);
  process.exit(1);
}

const children = [];
let shuttingDown = false;

function pipeOutput(stream, label, type = "log") {
  const rl = readline.createInterface({ input: stream });
  rl.on("line", (line) => {
    const prefix = `[${label}]`;
    if (type === "error") {
      console.error(`${prefix} ${line}`);
      return;
    }
    console.log(`${prefix} ${line}`);
  });
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
  setTimeout(() => {
    for (const child of children) {
      if (!child.killed) child.kill("SIGKILL");
    }
    process.exit(code);
  }, 1000).unref();
}

for (const key of selected) {
  const item = processes[key];
  const command = item.command;
  const child = spawn(command, {
    cwd: rootDir,
    shell: true,
    env: { ...process.env },
    stdio: ["inherit", "pipe", "pipe"],
  });
  children.push(child);
  pipeOutput(child.stdout, item.label);
  pipeOutput(child.stderr, item.label, "error");
  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    if (signal) {
      console.error(`[${item.label}] exited with signal ${signal}`);
      shutdown(1);
      return;
    }
    if (Number(code || 0) !== 0) {
      console.error(`[${item.label}] exited with code ${code}`);
      shutdown(code || 1);
    }
  });
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
