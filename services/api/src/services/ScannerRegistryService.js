import { createScannerAdapter } from "../adapters/index.js";
import { listRunnableScannerTasks } from "./ScannerTaskService.js";
import { info, warn } from "../utils/logger.js";

async function startTronScannerTask(task) {
  const { startTronListener } = await import("./TronListenerService.js");
  const status = await startTronListener(task);
  return {
    taskId: task.taskId,
    chain: task.chain,
    family: task.family,
    network: task.network,
    contractType: task.contractType,
    contractAddress: task.contractAddress,
    status,
  };
}

async function startEvmScannerTask(task) {
  const { startEvmListener } = await import("./EvmListenerService.js");
  const status = await startEvmListener(task);
  return {
    taskId: task.taskId,
    chain: task.chain,
    family: task.family,
    network: task.network,
    contractType: task.contractType,
    contractAddress: task.contractAddress,
    status,
  };
}

/**
 * startConfiguredScannerTasks 接口函数。
 * @returns {Promise<any>}
 */
export async function startConfiguredScannerTasks() {
  const tasks = await listRunnableScannerTasks();
  const started = [];
  const skipped = [];
  const failed = [];

  for (const task of tasks) {
    const family = String(task.family || task.chain || "").trim().toLowerCase();
    let scannerAdapter;
    try {
      scannerAdapter = createScannerAdapter({
        chain: task.chain,
        family,
        network: task.network,
      });
    } catch (err) {
      skipped.push({
        taskId: task.taskId,
        chain: task.chain,
        family,
        network: task.network,
        contractType: task.contractType,
        reason: err instanceof Error ? err.message : "unsupported scanner adapter",
      });
      continue;
    }

    const taskKey = scannerAdapter.createTaskKey(task);
    try {
      if (family === "tron" && task.contractType === "shared_payment") {
        const result = await startTronScannerTask(task);
        started.push({ ...result, taskKey });
        continue;
      }

      if (family === "evm" && task.contractType === "shared_payment") {
        const result = await startEvmScannerTask(task);
        started.push({ ...result, taskKey });
        continue;
      }
    } catch (err) {
      failed.push({
        taskId: task.taskId,
        taskKey,
        chain: task.chain,
        family,
        network: task.network,
        contractType: task.contractType,
        reason: err instanceof Error ? err.message : "scanner task start failed",
      });
      continue;
    }

    skipped.push({
      taskId: task.taskId,
      taskKey,
      chain: task.chain,
      family,
      network: task.network,
      contractType: task.contractType,
      reason: "scanner adapter is not wired for this contract type yet",
    });
  }

  if (tasks.length === 0) {
    warn("scanner.registry", "no runnable scanner tasks found", {});
  } else {
    info("scanner.registry", "scanner task bootstrap finished", {
      runnableTasks: tasks.length,
      started: started.length,
      skipped: skipped.length,
      failed: failed.length,
    });
  }

  return {
    runnableTasks: tasks.length,
    started,
    skipped,
    failed,
  };
}

/**
 * listRuntimeScannerStatuses 接口函数。
 * @returns {Promise<any>}
 */
export async function listRuntimeScannerStatuses() {
  const { listTronListenerStatuses } = await import("./TronListenerService.js");
  const { listEvmListenerStatuses } = await import("./EvmListenerService.js");

  const items = [];
  items.push(...listTronListenerStatuses());
  items.push(...listEvmListenerStatuses());
  return items;
}

