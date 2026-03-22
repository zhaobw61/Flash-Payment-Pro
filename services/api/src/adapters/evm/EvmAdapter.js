import { ethers } from "ethers";
import { ChainAdapter } from "../base/ChainAdapter.js";

export class EvmAdapter extends ChainAdapter {
  getChain() {
    return String(this.config.chain || "");
  }

  getFamily() {
    return "evm";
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
      return ethers.getAddress(input);
    } catch {
      return input;
    }
  }

  isValidAddress(value) {
    return ethers.isAddress(String(value || "").trim());
  }
}
