import mongoose from "mongoose";
import { parseEnvFile, resolveEnvFile, resolveExistingEnvFile, shorten } from "./network-env-utils.mjs";

const requestedEnvFile = process.argv[2] || process.env.ENV_FILE || "services/api/.env";
const resolvedInput = resolveExistingEnvFile(requestedEnvFile, { allowExampleFallback: true });
const { path: envFile, env } = parseEnvFile(resolvedInput);

function resultItem(name, ok, detail) {
  return { name, ok, detail };
}

function hasValidContractAddress(address) {
  const text = String(address || "").trim().toLowerCase();
  if (!text) return false;
  if (text === "0x0000000000000000000000000000000000000000") return false;
  if (text === "410000000000000000000000000000000000000000") return false;
  if (text === "t9yd14nj9j7xab4dbgeix9h8unkkhxuwvb") return false;
  return true;
}

async function checkMongo() {
  const uri = String(env.MONGODB_URI || "").trim();
  if (!uri) return resultItem("mongo", false, "MONGODB_URI 未配置");
  try {
    await mongoose.connect(uri, { dbName: undefined, serverSelectionTimeoutMS: 5000 });
    const dbName = mongoose.connection?.db?.databaseName || "unknown";
    return resultItem("mongo", true, `connected:${dbName}`);
  } catch (error) {
    return resultItem("mongo", false, error?.message || "connect failed");
  }
}

async function checkRpcNode(network) {
  const chain = String(network?.chain || "").trim();
  const networkName = String(network?.network || "").trim();
  const family = String(network?.family || chain).trim().toLowerCase();
  const rpcUrl = String(network?.rpcUrl || "").trim();
  const apiKey = String(network?.apiKey || "").trim();
  const label = `rpc:${chain}/${networkName}`;
  if (!rpcUrl) return resultItem(label, false, "rpcUrl 未配置");

  try {
    if (family === "tron") {
      const response = await fetch(`${rpcUrl.replace(/\/+$/, "")}/wallet/getnowblock`, {
        method: "POST",
        headers: apiKey ? { "TRON-PRO-API-KEY": apiKey } : undefined,
      });
      if (!response.ok) return resultItem(label, false, `HTTP ${response.status}`);
      const block = await response.json();
      const blockNumber = Number(block?.block_header?.raw_data?.number || 0);
      return resultItem(label, true, `latestBlock:${blockNumber}`);
    }

    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_blockNumber",
        params: [],
      }),
    });
    if (!response.ok) return resultItem(label, false, `HTTP ${response.status}`);
    const data = await response.json();
    if (data?.error) return resultItem(label, false, data.error?.message || "rpc error");
    const blockNumber = Number.parseInt(String(data?.result || "0"), 16);
    return resultItem(label, Number.isFinite(blockNumber), `latestBlock:${blockNumber}`);
  } catch (error) {
    return resultItem(label, false, error?.message || "node request failed");
  }
}

function checkRequiredValue(key) {
  const value = String(env[key] || "").trim();
  return resultItem(key, Boolean(value), Boolean(value) ? shorten(value) : "missing");
}

async function checkConfigCenter() {
  const db = mongoose.connection?.db;
  if (!db) return [resultItem("configCenter", false, "db not connected")];

  const [networks, contracts, scannerTasks] = await Promise.all([
    db.collection("chain_networks").find({ status: "active" }).sort({ sort: 1, chain: 1, network: 1 }).toArray(),
    db.collection("chain_contracts").find({ status: "active", contractType: "shared_payment" }).toArray(),
    db.collection("scanner_tasks").find({ status: "active" }).toArray(),
  ]);

  const results = [];
  results.push(resultItem("activeChainNetworks", networks.length > 0, `count=${networks.length}`));

  for (const item of networks) {
    const chain = String(item?.chain || "").trim();
    const network = String(item?.network || "").trim();
    const scope = `${chain}/${network}`;
    const signerKey = String(item?.signerPrivateKey || "").trim();
    const writeKey = String(item?.writePrivateKey || "").trim();
    const apiKey = String(item?.apiKey || "").trim();

    results.push(resultItem(`rpcUrl:${scope}`, Boolean(String(item?.rpcUrl || "").trim()), shorten(item?.rpcUrl || "")));
    results.push(resultItem(`chainId:${scope}`, Boolean(String(item?.chainId || "").trim()), String(item?.chainId || "missing")));
    results.push(resultItem(`writeKey:${scope}`, Boolean(writeKey), writeKey ? "configured" : "missing"));
    results.push(
      resultItem(
        `signerKey:${scope}`,
        Boolean(signerKey || writeKey),
        signerKey ? "configured" : writeKey ? "fallback=writeKey" : "missing",
      ),
    );
    results.push(resultItem(`apiKey:${scope}`, true, apiKey ? "configured" : "empty (optional)"));
    results.push(await checkRpcNode(item));

    const shared = contracts.find(
      (contract) =>
        String(contract?.chain || "").trim() === chain && String(contract?.network || "").trim() === network,
    );
    const sharedAddress = String(shared?.address || "").trim();
    results.push(
      resultItem(
        `sharedContract:${scope}`,
        hasValidContractAddress(sharedAddress),
        sharedAddress ? shorten(sharedAddress) : "missing",
      ),
    );
  }

  for (const task of scannerTasks) {
    const chain = String(task?.chain || "").trim();
    const network = String(task?.network || "").trim();
    const contractAddress = String(task?.contractAddress || "").trim();
    const contractType = String(task?.contractType || "").trim();
    const taskId = String(task?.taskId || `${chain}/${network}/${contractType}`).trim();
    const hasNetwork = networks.some(
      (item) => String(item?.chain || "").trim() === chain && String(item?.network || "").trim() === network,
    );
    results.push(
      resultItem(
        `scannerTask:${taskId}`,
        hasNetwork && hasValidContractAddress(contractAddress),
        `network=${hasNetwork ? "ok" : "missing"}, contract=${shorten(contractAddress) || "missing"}`,
      ),
    );
  }

  return results;
}

async function main() {
  const results = [
    resultItem("envFile", true, resolveEnvFile(envFile)),
    checkRequiredValue("MONGODB_URI"),
    checkRequiredValue("ADMIN_JWT_SECRET"),
    checkRequiredValue("ADMIN_REGISTER_KEY"),
    await checkMongo(),
  ];

  if (results.every((item) => item.ok)) {
    results.push(...(await checkConfigCenter()));
  }

  const failed = results.filter((item) => !item.ok);
  console.log(
    JSON.stringify(
      {
        ok: failed.length === 0,
        envFile,
        results,
      },
      null,
      2,
    ),
  );

  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(
      JSON.stringify(
        {
          ok: false,
          error: error?.message || String(error),
        },
        null,
        2,
      ),
    );
    process.exit(1);
  })
  .finally(async () => {
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
  });
