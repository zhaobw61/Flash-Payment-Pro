import { ChainAdapter } from "../base/ChainAdapter.js";
import { getTronWeb } from "../../integrations/tron/tronClient.js";

export class TronAdapter extends ChainAdapter {
  getTronClient() {
    const fullHost = String(this.config.fullHost || "").trim();
    const apiKey = String(this.config.apiKey || "").trim();
    const privateKey = String(this.config.privateKey || "").trim();
    const options = {};
    if (fullHost) options.fullHost = fullHost;
    if (apiKey) options.apiKey = apiKey;
    if (privateKey) options.privateKey = privateKey;
    return getTronWeb(options);
  }

  getChain() {
    return String(this.config.chain || "tron");
  }

  getFamily() {
    return "tron";
  }

  getNetwork() {
    return String(this.config.network || "");
  }

  getChainId() {
    return String(this.config.chainId || "");
  }

  normalizeAddress(value) {
    const input = String(value || "").trim();
    if (!input) return "";
    try {
      const tronWeb = this.getTronClient();
      if (input.startsWith("T")) return input;
      if (input.startsWith("41")) return String(tronWeb.address.fromHex(input));
      if (input.startsWith("0x")) return String(tronWeb.address.fromHex(`41${input.slice(2)}`));
    } catch {
      return input;
    }
    return input;
  }

  toHexAddress(value) {
    const input = String(value || "").trim();
    if (!input) return "";
    try {
      const tronWeb = this.getTronClient();
      const normalized = this.normalizeAddress(input);
      if (!normalized) return "";
      return String(tronWeb.address.toHex(normalized) || "").trim();
    } catch {
      return "";
    }
  }

  isValidAddress(value) {
    const input = String(value || "").trim();
    if (!input) return false;
    try {
      const tronWeb = this.getTronClient();
      return Boolean(tronWeb.isAddress(input) || tronWeb.isAddress(this.normalizeAddress(input)));
    } catch {
      return false;
    }
  }

  buildExplorerTxUrl(txHash) {
    const base = String(this.config.explorerBaseUrl || "").replace(/\/+$/, "");
    if (!base || !txHash) return "";
    return `${base}/#/transaction/${txHash}`;
  }

  buildExplorerAddressUrl(address) {
    const normalized = this.normalizeAddress(address);
    const base = String(this.config.explorerBaseUrl || "").replace(/\/+$/, "");
    if (!base || !normalized) return "";
    return `${base}/#/address/${normalized}`;
  }
}
