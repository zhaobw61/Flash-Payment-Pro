import { ScannerAdapter } from "../base/ScannerAdapter.js";
import { ethers } from "ethers";
import { getSharedPaymentAbi } from "../../integrations/tron/abiLoader.js";

let sharedPaymentInterface = null;

function getSharedPaymentInterface() {
  if (!sharedPaymentInterface) {
    sharedPaymentInterface = new ethers.Interface(getSharedPaymentAbi());
  }
  return sharedPaymentInterface;
}

export class EvmScannerAdapter extends ScannerAdapter {
  getFamily() {
    return "evm";
  }

  getChain() {
    return String(this.config.chain || "eth");
  }

  getNetwork() {
    return String(this.config.network || "");
  }

  createTaskKey(task = {}) {
    return [
      this.getChain(),
      this.getNetwork(),
      String(task.contractType || "").trim(),
      String(task.contractAddress || "").trim().toLowerCase(),
    ].join(":");
  }

  normalizeWalletKey(address) {
    const input = String(address || "").trim();
    if (!input) return "";
    try {
      return `evm:${ethers.getAddress(input).toLowerCase()}`;
    } catch {
      return `evm:${input.toLowerCase()}`;
    }
  }

  normalizeEventAddress(address) {
    const input = String(address || "").trim();
    if (!input) return "";
    try {
      return ethers.getAddress(input);
    } catch {
      return input;
    }
  }

  getEventTopics() {
    const iface = getSharedPaymentInterface();
    return [
      iface.getEvent("PaymentReceived").topicHash,
      iface.getEvent("MerchantWithdrawn").topicHash,
    ];
  }

  normalizeEvent(log, context = {}) {
    const iface = getSharedPaymentInterface();
    let parsedLog;
    try {
      parsedLog = iface.parseLog({
        topics: Array.isArray(log?.topics) ? log.topics : [],
        data: log?.data || "0x",
      });
    } catch {
      return null;
    }
    if (!parsedLog) return null;

    const eventName = String(parsedLog.name || "").trim();
    if (!["PaymentReceived", "MerchantWithdrawn"].includes(eventName)) return null;

    const base = {
      eventName,
      blockNumber: Number(log?.blockNumber || 0),
      txHash: String(log?.transactionHash || ""),
      eventIndex: Number(log?.index ?? log?.logIndex ?? 0) || 0,
      timestamp: Number(context.blockTimestamp || 0),
      contractAddress: this.normalizeEventAddress(log?.address || context.contractAddress || ""),
      rawEvent: log,
    };

    if (eventName === "PaymentReceived") {
      return {
        ...base,
        projectId: String(parsedLog.args?.projectId || ""),
        serialNo: String(parsedLog.args?.serialNo || ""),
        payer: this.normalizeEventAddress(parsedLog.args?.payer),
        recipient: this.normalizeEventAddress(parsedLog.args?.recipient),
        amount: String(parsedLog.args?.amount ?? "0"),
        fee: String(parsedLog.args?.fee ?? "0"),
        token: this.normalizeEventAddress(parsedLog.args?.token),
      };
    }

    return {
      ...base,
      merchant: this.normalizeEventAddress(parsedLog.args?.merchant),
      token: this.normalizeEventAddress(parsedLog.args?.token),
      grossAmount: String(parsedLog.args?.grossAmount ?? "0"),
      fee: String(parsedLog.args?.fee ?? "0"),
      netAmount: String(parsedLog.args?.netAmount ?? "0"),
    };
  }
}
