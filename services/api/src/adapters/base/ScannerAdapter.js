export class ScannerAdapter {
  constructor(config = {}) {
    this.config = config;
  }

  getFamily() {
    throw new Error("getFamily() must be implemented");
  }

  getChain() {
    throw new Error("getChain() must be implemented");
  }

  getNetwork() {
    throw new Error("getNetwork() must be implemented");
  }

  createTaskKey(_task) {
    throw new Error("createTaskKey() must be implemented");
  }

  normalizeEvent(_raw, _context = {}) {
    throw new Error("normalizeEvent() must be implemented");
  }

  normalizeWalletKey(_address) {
    throw new Error("normalizeWalletKey() must be implemented");
  }

  async getLatestConfirmedBlockNumber() {
    throw new Error("getLatestConfirmedBlockNumber() must be implemented");
  }

  async resolveScanToBlock(_fromBlock, _targetToBlock) {
    throw new Error("resolveScanToBlock() must be implemented");
  }

  async fetchEventsByBlockRange(_contractAddress, _fromBlock, _toBlock) {
    throw new Error("fetchEventsByBlockRange() must be implemented");
  }

  toTimestampMs(input) {
    const numeric = Number(input);
    if (!Number.isFinite(numeric) || numeric <= 0) return 0;
    return numeric > 1_000_000_000_000 ? numeric : numeric * 1000;
  }
}
