import fs from "fs/promises";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(currentDir, "../src");

async function listJavaScriptFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        return listJavaScriptFiles(fullPath);
      }
      return fullPath.endsWith(".js") ? [fullPath] : [];
    }),
  );

  return files.flat();
}

function checkFile(filePath) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--check", filePath], { stdio: "inherit" });
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`syntax check failed: ${filePath}`));
    });
  });
}

const files = await listJavaScriptFiles(srcDir);
for (const filePath of files) {
  await checkFile(filePath);
}

console.log(`checked ${files.length} files`);
