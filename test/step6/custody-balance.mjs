import config from "./config.js";
import {
  getContract,
  nativeTokenAddress,
  requireConfigValue,
  toNumberString,
} from "./tron-helpers.mjs";

async function run() {
  const merchantWallet = requireConfigValue("merchantWallet", config.merchantWallet);
  const { tronWeb, contract, contractAddress } = await getContract();
  const nativeToken = nativeTokenAddress(tronWeb);

  const merchantBalance = await contract.getMerchantBalance(merchantWallet, nativeToken).call();
  const ownerFeeBalance = await contract.getOwnerFeeBalance(nativeToken).call();
  const totalNativeBalance = await contract.getTotalNativeBalance().call();

  const merchantBalanceSun = BigInt(toNumberString(merchantBalance));
  const ownerFeeBalanceSun = BigInt(toNumberString(ownerFeeBalance));
  const totalNativeBalanceSun = BigInt(toNumberString(totalNativeBalance));

  const report = {
    contractAddress,
    merchantWallet,
    token: "TRX",
    merchantBalanceSun: merchantBalanceSun.toString(),
    ownerFeeBalanceSun: ownerFeeBalanceSun.toString(),
    totalNativeBalanceSun: totalNativeBalanceSun.toString(),
    checks: {
      merchantBalancePositive: merchantBalanceSun > 0n,
      ownerFeeBalanceNonNegative: ownerFeeBalanceSun >= 0n,
      totalNativeBalancePositive: totalNativeBalanceSun > 0n,
    },
    result:
      merchantBalanceSun > 0n
        ? "Step6 合约托管余额验收通过"
        : "Step6 合约托管余额验收未通过",
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.checks.merchantBalancePositive ? 0 : 1);
}

run().catch((error) => {
  console.error("[step6.custody-balance] failed:", error.message);
  process.exit(1);
});
