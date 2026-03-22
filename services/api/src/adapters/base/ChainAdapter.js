export class ChainAdapter {
  constructor(config = {}) {
    this.config = config;
  }

  getKey() {
    return `${this.getChain()}:${this.getNetwork()}`;
  }

  getChain() {
    throw new Error("getChain() must be implemented");
  }

  getFamily() {
    throw new Error("getFamily() must be implemented");
  }

  getNetwork() {
    throw new Error("getNetwork() must be implemented");
  }

  getChainId() {
    throw new Error("getChainId() must be implemented");
  }

  normalizeAddress(_value) {
    throw new Error("normalizeAddress() must be implemented");
  }

  isValidAddress(_value) {
    throw new Error("isValidAddress() must be implemented");
  }

  buildExplorerTxUrl(txHash) {
    const base = String(this.config.explorerBaseUrl || "").replace(/\/+$/, "");
    if (!base || !txHash) return "";
    return `${base}/tx/${txHash}`;
  }

  buildExplorerAddressUrl(address) {
    const base = String(this.config.explorerBaseUrl || "").replace(/\/+$/, "");
    if (!base || !address) return "";
    return `${base}/address/${address}`;
  }
}
