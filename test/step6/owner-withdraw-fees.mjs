import config from "./config.js";
import {
  getContract,
  nativeTokenAddress,
  requireConfigValue,
  toNumberString,
} from "./tron-helpers.mjs";

async function readOwnerFee(contract, nativeToken) {
  const balance = await contract.getOwnerFeeBalance(nativeToken).call();
  return BigInt(toNumberString(balance));
}

async function run() {
  const ownerPrivateKey = requireConfigValue("ownerPrivateKey", config.ownerPrivateKey);
  const ownerWallet = requireConfigValue("merchantWallet", config.merchantWallet);
  const withdrawAmount = BigInt(requireConfigValue("ownerWithdrawAmountSun", config.ownerWithdrawAmountSun));

  const { tronWeb, contract, contractAddress } = await getContract(ownerPrivateKey);
  const nativeToken = nativeTokenAddress(tronWeb);

  const before = await readOwnerFee(contract, nativeToken);
  if (before < withdrawAmount) {
    throw new Error(`owner fee balance is insufficient: balance=${before} withdraw=${withdrawAmount}`);
  }

  const txid = await contract.ownerWithdrawTRXFees(withdrawAmount.toString(), ownerWallet).send({
    feeLimit: 100_000_000,
    shouldPollResponse: false,
  });

  await new Promise((resolve) => setTimeout(resolve, Number(config.pollIntervalMs || 3000)));

  const after = await readOwnerFee(contract, nativeToken);
  const deducted = before - after;
  const passed = after < before && deducted === withdrawAmount;

  const report = {
    contractAddress,
    ownerWallet,
    txid,
    beforeOwnerFeeBalanceSun: before.toString(),
    afterOwnerFeeBalanceSun: after.toString(),
    withdrawAmountSun: withdrawAmount.toString(),
    deductedSun: deducted.toString(),
    checks: {
      balanceReduced: after < before,
      deductedMatchesRequested: deducted === withdrawAmount,
    },
    result: passed ? "Step6 owner 手续费提款验收通过" : "Step6 owner 手续费提款验收未通过",
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(passed ? 0 : 1);
}

run().catch((error) => {
  console.error("[step6.owner-withdraw-fees] failed:", error.message);
  process.exit(1);
});
