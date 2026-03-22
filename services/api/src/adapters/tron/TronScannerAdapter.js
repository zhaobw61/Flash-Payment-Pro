import { ScannerAdapter } from "../base/ScannerAdapter.js";
import { getTronWeb } from "../../integrations/tron/tronClient.js";

export class TronScannerAdapter extends ScannerAdapter {
  getFamily() {
    return "tron";
  }

  getChain() {
    return String(this.config.chain || "tron");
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

  normalizeEventTokenAddress(value) {
    const input = String(value || "").trim();
    if (!input) return "";
    const lower = input.toLowerCase();
    if (lower === "0x0000000000000000000000000000000000000000") return "";
    if (lower === "410000000000000000000000000000000000000000") return "";
    try {
      if (input.startsWith("41") || input.startsWith("0x")) {
        return String(getTronWeb(this.config).address.fromHex(input));
      }
    } catch {
      return input;
    }
    return input;
  }

  normalizeWalletKey(address) {
    const input = String(address || "").trim();
    if (!input) return "";
    try {
      if (input.startsWith("41") || input.startsWith("0x")) {
        return `tron:${String(getTronWeb(this.config).address.fromHex(input)).toLowerCase()}`;
      }
    } catch {
      return `tron:${input.toLowerCase()}`;
    }
    return `tron:${input.toLowerCase()}`;
  }

  normalizeEvent(raw, context = {}) {
    const result = raw?.result?.result || raw?.result || {};
    const eventName = raw?.event_name || raw?.eventName || "";
    if (!["PaymentReceived", "MerchantWithdrawn"].includes(eventName)) return null;

    const eventIndexRaw = raw?.event_index ?? raw?.eventIndex ?? raw?.log_index ?? raw?.logIndex ?? 0;
    const eventIndex = Number(eventIndexRaw);
    const parsed = {
      eventName,
      blockNumber: Number(raw?.block_number || raw?.blockNumber || 0),
      txHash: raw?.transaction_id || raw?.transactionId || raw?.transaction || "",
      eventIndex: Number.isFinite(eventIndex) ? eventIndex : 0,
      timestamp: raw?.block_timestamp || raw?.timestamp || Date.now(),
      contractAddress: raw?.contract_address || raw?.contractAddress || context.contractAddress || "",
      rawEvent: raw,
    };

    if (eventName === "PaymentReceived") {
      return {
        ...parsed,
        projectId: result.projectId,
        serialNo: result.serialNo,
        amount: result.amount,
        fee: result.fee,
        token: this.normalizeEventTokenAddress(result.token),
        recipient: result.recipient,
        payer: result.payer,
      };
    }

    return {
      ...parsed,
      merchant: result.merchant,
      token: this.normalizeEventTokenAddress(result.token),
      grossAmount: result.grossAmount,
      fee: result.fee,
      netAmount: result.netAmount,
    };
  }

  normalizeEvents(payload) {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) return payload.data;
    return [];
  }

  normalizeBlocks(payload) {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.block)) return payload.block;
    if (Array.isArray(payload?.blocks)) return payload.blocks;
    if (Array.isArray(payload?.data)) return payload.data;
    return [];
  }

  getBlockNumber(block) {
    const number = Number(block?.block_header?.raw_data?.number ?? block?.number ?? 0);
    return Number.isFinite(number) ? number : 0;
  }

  async getLatestConfirmedBlockNumber() {
    const tronWeb = getTronWeb(this.config);
    const currentBlock = await tronWeb.trx.getCurrentBlock();
    const currentNumber = Number(currentBlock?.block_header?.raw_data?.number || 0);
    const confirmations = Math.max(0, Number(this.config.confirmations || 0));
    const confirmed = currentNumber - confirmations;
    return confirmed > 0 ? confirmed : 0;
  }

  async resolveScanToBlock(fromBlock, targetToBlock) {
    try {
      const tronWeb = getTronWeb(this.config);
      const maxWindowSize = 99;
      let cursor = fromBlock;
      let maxBlock = 0;

      while (cursor <= targetToBlock) {
        const right = Math.min(cursor + maxWindowSize - 1, targetToBlock);
        const payload = await tronWeb.trx.getBlockRange(cursor, right + 1);
        const blocks = this.normalizeBlocks(payload);
        for (const item of blocks) {
          const blockNumber = this.getBlockNumber(item);
          if (blockNumber > maxBlock) maxBlock = blockNumber;
        }
        cursor = right + 1;
      }

      if (maxBlock <= 0) return targetToBlock;
      return Math.min(targetToBlock, maxBlock);
    } catch {
      return targetToBlock;
    }
  }

  async fetchEventsByBlockRange(contractAddress, fromBlock, toBlock) {
    const limit = 200;
    const items = [];
    const eventNames = ["PaymentReceived", "MerchantWithdrawn"];

    for (const eventName of eventNames) {
      let fingerprint = "";
      while (true) {
        const search = new URLSearchParams({
          only_confirmed: "true",
          order_by: "block_timestamp,asc",
          event_name: eventName,
          min_block_number: String(fromBlock),
          max_block_number: String(toBlock),
          limit: String(limit),
        });
        if (fingerprint) search.set("fingerprint", fingerprint);

        const url = `${String(this.config.fullHost || "").replace(/\/+$/, "")}/v1/contracts/${contractAddress}/events?${search.toString()}`;
        const response = await fetch(url, {
          headers: this.config.apiKey ? { "TRON-PRO-API-KEY": this.config.apiKey } : undefined,
        });
        if (!response.ok) throw new Error(`fetch events failed: ${response.status}`);

        const json = await response.json();
        const page = this.normalizeEvents(json);
        items.push(...page);
        const next = json?.meta?.fingerprint || json?.fingerprint || "";
        if (!next || page.length < limit) break;
        fingerprint = next;
      }
    }

    return items.sort((a, b) => {
      const ta = Number(a?.block_timestamp || a?.timestamp || 0);
      const tb = Number(b?.block_timestamp || b?.timestamp || 0);
      if (ta !== tb) return ta - tb;
      const ia = Number(a?.event_index ?? a?.eventIndex ?? a?.log_index ?? a?.logIndex ?? 0);
      const ib = Number(b?.event_index ?? b?.eventIndex ?? b?.log_index ?? b?.logIndex ?? 0);
      return ia - ib;
    });
  }
}
