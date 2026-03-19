import config from "./config.js";
import {
  getContract,
  nativeTokenAddress,
  requireConfigValue,
  toNumberString,
} from "./tron-helpers.mjs";

async function readBalance(contract, merchantWallet, nativeToken) {
  const balance = await contract.getMerchantBalance(merchantWallet, nativeToken).call();
  return BigInt(toNumberString(balance));
}

async function run() {
  const merchantWallet = requireConfigValue("merchantWallet", config.merchantWallet);
  const merchantPrivateKey = requireConfigValue("merchantPrivateKey", config.merchantPrivateKey);
  const withdrawAmount = BigInt(requireConfigValue("merchantWithdrawAmountSun", config.merchantWithdrawAmountSun));

  const { tronWeb, contract, contractAddress } = await getContract(merchantPrivateKey);
  const nativeToken = nativeTokenAddress(tronWeb);

  const before = await readBalance(contract, merchantWallet, nativeToken);
  if (before < withdrawAmount) {
    throw new Error(`merchant balance is insufficient: balance=${before} withdraw=${withdrawAmount}`);
  }

  const txid = await contract.withdrawTRX(withdrawAmount.toString()).send({
    feeLimit: 100_000_000,
    shouldPollResponse: false,
  });

  await new Promise((resolve) => setTimeout(resolve, Number(config.pollIntervalMs || 3000)));

  const after = await readBalance(contract, merchantWallet, nativeToken);
  const deducted = before - after;
  const passed = after < before && deducted === withdrawAmount;

  const report = {
    contractAddress,
    merchantWallet,
    txid,
    beforeBalanceSun: before.toString(),
    afterBalanceSun: after.toString(),
    withdrawAmountSun: withdrawAmount.toString(),
    deductedSun: deducted.toString(),
    checks: {
      balanceReduced: after < before,
      deductedMatchesRequested: deducted === withdrawAmount,
    },
    result: passed ? "Step6 商户提款验收通过" : "Step6 商户提款验收未通过",
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(passed ? 0 : 1);
}

run().catch((error) => {
  console.error("[step6.merchant-withdraw] failed:", error.message);
  process.exit(1);
});
