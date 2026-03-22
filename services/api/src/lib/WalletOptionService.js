function normalizeChainFamily(chain) {
  const family = String(chain || "").trim().toLowerCase();
  if (["eth", "ethereum", "bsc", "evm"].includes(family)) return "evm";
  return family;
}

export function getOptions(chain, network = "") {
  const family = normalizeChainFamily(chain);
  if (family === "evm") {
    return {
      chain: String(chain || "eth").trim() || "eth",
      family,
      network: String(network || "").trim(),
      wallets: ["MetaMask", "OKX Wallet", "TokenPocket"],
    };
  }

  if (family !== "tron") {
    return { chain, family, network: String(network || "").trim() || "unsupported", wallets: [] };
  }

  return {
    chain: String(chain || "tron").trim() || "tron",
    family,
    network: String(network || "").trim(),
    wallets: ["TronLink", "TokenPocket"],
  };
}
