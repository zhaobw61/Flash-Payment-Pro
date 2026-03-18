export function getOptions(chain) {
  if (chain !== "tron") {
    return { chain, network: "unsupported", wallets: [] };
  }

  return {
    chain,
    network: "nile",
    wallets: ["TronLink", "TokenPocket"],
  };
}

