<script setup>
import axios from "axios";
import QRCode from "qrcode";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { SHARED_PAYMENT_ABI } from "../constants/sharedPaymentAbi";
import { TRC20_ABI } from "../constants/trc20Abi";
import { useToast } from "../composables/toast";
import { useWalletStore } from "../stores/wallet";
import { normalizeApiBase } from "../utils/api-base";

const route = useRoute();
const toast = useToast();
const walletStore = useWalletStore();
const qrDataUrl = ref("");
const paying = ref(false);
const payTxid = ref("");
const polling = ref(false);
const autoPayTried = ref(false);
const redirectSeconds = ref(5);
const redirectStarted = ref(false);
const pollInfo = ref({
  serialUsed: false,
  txSuccess: false,
});
let pollTimer = null;
let redirectTimer = null;
let ethersModulePromise = null;
const paymentRecorded = ref(false);
const statusHint = ref("");
const payerAddress = ref("");

const query = computed(() => route.query || {});
const apiBase = computed(() =>
  normalizeApiBase(route.query.apiBase || import.meta.env.VITE_API_BASE_URL, "http://localhost:3000"),
);
const paymentUrl = computed(() => window.location.href);
const paidDone = computed(() => pollInfo.value.serialUsed || pollInfo.value.txSuccess);
const autoPay = computed(() => String(query.value.autoPay || "1").trim() !== "0");
const txSubmitted = computed(() => Boolean(String(payTxid.value || "").trim()));
const redirectTarget = computed(() => {
  const raw = String(query.value.redirect || "").trim();
  return raw || "/";
});
const paymentChain = computed(() => String(query.value.chain || "tron").trim().toLowerCase() || "tron");
const paymentNetwork = computed(() => String(query.value.network || walletStore.currentChainScope?.network || "").trim());
const paymentFamily = computed(() => (["eth", "ethereum", "bsc", "evm"].includes(paymentChain.value) ? "evm" : "tron"));
const walletHintLabel = computed(() => (paymentFamily.value === "tron" ? "TronLink" : "MetaMask / EVM 钱包"));

const tokenName = computed(() => {
  const token = String(query.value.token || "");
  if (!token || token === "TRX") return "TRX";
  return token;
});

function formatUnits(raw, decimals) {
  const text = String(raw || "").trim();
  if (!/^\d+$/.test(text)) return text;
  const unit = Math.max(0, Number(decimals || 0));
  if (unit === 0) return text;
  const digits = text.padStart(unit + 1, "0");
  const intPart = digits.slice(0, -unit).replace(/^0+(?=\d)/, "");
  const fracPart = digits.slice(-unit).replace(/0+$/, "");
  return fracPart ? `${intPart}.${fracPart}` : intPart;
}

const productTitle = computed(() => {
  const fromBrand = String(query.value.brand || "").trim();
  const fromTitle = String(query.value.title || "").trim();
  const fromSerial = String(query.value.serialNo || "").trim();
  return fromTitle || fromBrand || (fromSerial ? `订单 ${fromSerial}` : "商品支付");
});
const productOrderNo = computed(() => String(query.value.serialNo || "-"));

const amountDisplay = computed(() => {
  const explicitDisplay = String(query.value.displayAmount || "").trim();
  if (explicitDisplay) return `${explicitDisplay} ${tokenName.value}`;

  const amountRaw = String(query.value.amount || "0");
  const token = tokenName.value;
  const tokenDecimals = Number(query.value.tokenDecimals ?? (token === "TRX" ? 6 : 6));
  if (!/^\d+$/.test(amountRaw)) return `${amountRaw} ${token}`;
  return `${formatUnits(amountRaw, tokenDecimals)} ${token}`;
});

async function updateQrCode() {
  qrDataUrl.value = await QRCode.toDataURL(paymentUrl.value, {
    width: 320,
    margin: 1,
  });
}

function isTronAddress(tronWeb, value) {
  if (!value) return false;
  if (typeof tronWeb?.isAddress === "function") return tronWeb.isAddress(value);
  if (typeof tronWeb?.address?.toHex === "function") {
    try {
      tronWeb.address.toHex(value);
      return true;
    } catch (_error) {
      return false;
    }
  }
  return false;
}

function isEvmAddress(value) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(value || "").trim());
}

function toBigIntSafe(value) {
  const raw = value?.toString?.() ?? String(value ?? "0");
  if (!/^\d+$/.test(raw)) throw new Error(`invalid integer value: ${raw}`);
  return BigInt(raw);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loadEthers() {
  if (!ethersModulePromise) {
    ethersModulePromise = import("ethers").then((module) => module.ethers);
  }
  return ethersModulePromise;
}

function isWalletRejected(error) {
  const code = Number(error?.code);
  if (code === 4001) return true;
  const message = String(error?.message || error?.error || "").toLowerCase();
  return ["rejected", "reject", "denied", "cancel", "declined", "user rejected"].some((item) => message.includes(item));
}

function resetToPending(hint = "") {
  stopPolling();
  payTxid.value = "";
  pollInfo.value = {
    serialUsed: false,
    txSuccess: false,
  };
  statusHint.value = hint;
}

async function waitTxSuccess(tronWeb, txid, { retries = 20, intervalMs = 1500 } = {}) {
  for (let i = 0; i < retries; i += 1) {
    try {
      const info = await tronWeb.trx.getTransactionInfo(txid);
      const result = String(info?.receipt?.result || "");
      if (result === "SUCCESS") return;
      if (result && result !== "SUCCESS") {
        throw new Error(`交易执行失败: ${result}`);
      }
    } catch (_error) {}
    await sleep(intervalMs);
  }
  throw new Error("授权交易确认超时，请稍后重试");
}

async function waitEvmTxSuccess(txResponse) {
  const receipt = await txResponse.wait();
  if (!receipt || Number(receipt.status || 0) !== 1) {
    throw new Error("交易执行失败");
  }
  return receipt;
}

async function waitAllowanceSufficient(
  tokenContract,
  ownerAddress,
  spenderAddress,
  requiredAmount,
  { intervalMs = 2000, timeoutMs = 30000 } = {},
) {
  const startedAt = Date.now();
  while (Date.now() - startedAt <= timeoutMs) {
    try {
      const allowanceRaw = await tokenContract.allowance(ownerAddress, spenderAddress).call();
      const allowance = toBigIntSafe(allowanceRaw);
      if (allowance >= requiredAmount) return true;
    } catch (_error) {}
    await sleep(intervalMs);
  }
  return false;
}

async function waitEvmAllowanceSufficient(
  tokenContract,
  ownerAddress,
  spenderAddress,
  requiredAmount,
  { intervalMs = 2000, timeoutMs = 30000 } = {},
) {
  const startedAt = Date.now();
  while (Date.now() - startedAt <= timeoutMs) {
    try {
      const allowance = await tokenContract.allowance(ownerAddress, spenderAddress);
      if (BigInt(allowance?.toString?.() || "0") >= requiredAmount) return true;
    } catch (_error) {}
    await sleep(intervalMs);
  }
  return false;
}

async function checkSerialUsed() {
  const contractAddress = String(query.value.contractAddress || "");
  const serialNo = String(query.value.serialNo || "");
  if (!contractAddress || !serialNo) return false;
  const { data } = await axios.get(`${apiBase.value}/api/tron/contracts/shared/serial-used`, {
    params: { contractAddress, serialNo },
    timeout: 10000,
  });
  return Boolean(data?.data?.used);
}

async function checkTxSuccess() {
  const txid = String(payTxid.value || "");
  if (!txid) return false;
  const { data } = await axios.get(`${apiBase.value}/api/tron/tx/${txid}`, { timeout: 10000 });
  return data?.data?.info?.receipt?.result === "SUCCESS";
}

async function pollOnce() {
  const [serialUsed, txSuccess] = await Promise.all([checkSerialUsed(), checkTxSuccess()]);
  pollInfo.value = { serialUsed, txSuccess };
  if (serialUsed || txSuccess) stopPolling();
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  polling.value = false;
}

function stopRedirectCountdown() {
  if (redirectTimer) {
    clearInterval(redirectTimer);
    redirectTimer = null;
  }
}

function resolveRedirectUrl(raw) {
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("/")) return `${window.location.origin}${raw}`;
  return `${window.location.origin}/${raw}`;
}

function jumpToTarget() {
  window.location.href = resolveRedirectUrl(redirectTarget.value);
}

function startRedirectCountdown() {
  if (redirectStarted.value) return;
  redirectStarted.value = true;
  redirectSeconds.value = 5;
  stopRedirectCountdown();
  redirectTimer = setInterval(() => {
    redirectSeconds.value -= 1;
    if (redirectSeconds.value <= 0) {
      stopRedirectCountdown();
      jumpToTarget();
    }
  }, 1000);
}

async function startPolling() {
  if (polling.value) return;
  polling.value = true;
  try {
    await pollOnce();
  } catch (_error) {}
  if (!polling.value || paidDone.value) return;
  pollTimer = setInterval(async () => {
    try {
      await pollOnce();
    } catch (_error) {}
  }, 5000);
}

function buildPaymentRequest(contractToken, amountRaw, recipient, deadline) {
  return {
    projectId: String(query.value.projectId),
    recipient,
    token: contractToken,
    amount: amountRaw,
    serialNo: String(query.value.serialNo),
    deadline,
  };
}

async function runTronPay() {
  const tronLink = window.tronLink;
  let tronWeb = window.tronWeb;
  if (!tronLink || !tronWeb) {
    toast.error(`未检测到 ${walletHintLabel.value}，请先安装并解锁钱包`);
    return;
  }

  if (typeof tronLink.request === "function") {
    await tronLink.request({ method: "tron_requestAccounts" });
  }
  await walletStore.syncWallet();
  payerAddress.value = String(walletStore.address || "");

  const contractAddress = String(query.value.contractAddress || "");
  const signature = String(query.value.signature || "");
  const amountRaw = String(query.value.amount || "0");
  const amount = Number(amountRaw || 0);
  const deadline = Number(query.value.deadline || 0);
  const recipient = String(query.value.recipient || "");

  if (!contractAddress || !signature || !query.value.projectId || !query.value.serialNo || !recipient) {
    throw new Error("支付参数不完整");
  }
  if (!isTronAddress(tronWeb, contractAddress) || !isTronAddress(tronWeb, recipient)) {
    throw new Error("地址参数不合法");
  }

  const rawToken = String(query.value.token || "").trim();
  const tokenAddress = String(query.value.tokenAddress || "").trim();
  const tokenUpper = rawToken.toUpperCase();
  let contractToken = "410000000000000000000000000000000000000000";
  if (rawToken && tokenUpper !== "TRX") {
    if (isTronAddress(tronWeb, rawToken)) {
      contractToken = rawToken;
    } else if (isTronAddress(tronWeb, tokenAddress)) {
      contractToken = tokenAddress;
    } else {
      throw new Error("token 参数不合法");
    }
  }
  const requestArray = [
    String(query.value.projectId),
    recipient,
    contractToken,
    amountRaw,
    String(query.value.serialNo),
    deadline,
  ];

  const isNativePayment = tokenUpper === "TRX" || contractToken === "410000000000000000000000000000000000000000";
  let approvedJustNow = false;
  if (!isNativePayment) {
    const ownerAddress =
      String(tronWeb?.defaultAddress?.base58 || "") ||
      String(tronWeb?.defaultAddress?.hex ? tronWeb.address.fromHex(tronWeb.defaultAddress.hex) : "");
    if (!ownerAddress || !isTronAddress(tronWeb, ownerAddress)) {
      throw new Error("无法读取钱包地址，请先在 TronLink 中连接账户");
    }

    const tokenContract = await tronWeb.contract(TRC20_ABI, contractToken);
    const required = toBigIntSafe(amountRaw);
    const allowanceRaw = await tokenContract.allowance(ownerAddress, contractAddress).call();
    const allowance = toBigIntSafe(allowanceRaw);
    if (allowance < required) {
      statusHint.value = "正在请求授权，请在钱包中确认授权额度";
      toast.info("检测到额度不足，正在发起授权并等待额度生效");
      let approveError = "";
      try {
        await tokenContract.approve(contractAddress, amountRaw).send({
          feeLimit: 100_000_000,
          shouldPollResponse: false,
        });
      } catch (error) {
        if (isWalletRejected(error)) {
          resetToPending("你已取消授权，订单仍保持待支付状态，可稍后重新发起支付");
          toast.info("你已取消授权，订单仍保持待支付状态");
          return;
        }
        approveError = error?.message || "授权发起失败";
      }

      const allowanceReady = await waitAllowanceSufficient(
        tokenContract,
        ownerAddress,
        contractAddress,
        required,
        { intervalMs: 2000, timeoutMs: 30000 },
      );
      if (!allowanceReady) {
        resetToPending();
        throw new Error(approveError || "30 秒内未检测到授权额度生效，请在钱包确认授权后重试");
      }
      approvedJustNow = true;
    }
    if (approvedJustNow) {
      statusHint.value = "授权已生效，正在重新拉起钱包发起支付";
      toast.info("授权成功，正在重新拉起钱包并发起支付");
      if (typeof tronLink.request === "function") {
        await tronLink.request({ method: "tron_requestAccounts" });
      }
      await sleep(300);
      const refreshed = window.tronWeb;
      if (!refreshed) {
        throw new Error("授权后未检测到钱包连接，请重试");
      }
      tronWeb = refreshed;
    }
  }

  const contract = await tronWeb.contract(SHARED_PAYMENT_ABI, contractAddress);
  const sendOptions = {
    callValue: isNativePayment ? amount : 0,
    feeLimit: 100_000_000,
    shouldPollResponse: false,
  };

  let txid = "";
  if (typeof contract.pay === "function") {
    try {
      statusHint.value = "正在唤起钱包，请确认支付";
      txid = await contract.pay(requestArray, signature).send(sendOptions);
    } catch (error) {
      if (isWalletRejected(error)) {
        resetToPending("你已取消本次支付，订单仍保持待支付状态");
        toast.info("你已取消本次支付，订单仍保持待支付状态");
        return;
      }
      txid = await contract.pay(buildPaymentRequest(contractToken, amountRaw, recipient, deadline), signature).send(sendOptions);
    }
  } else {
    throw new Error("钱包未识别 pay 方法");
  }
  payTxid.value = txid;
  statusHint.value = "交易已提交，等待链上确认";
  toast.success("交易已提交");
  startPolling();
}

async function runEvmPay() {
  const ethers = await loadEthers();
  const ethereum = window.ethereum;
  if (!ethereum) {
    toast.error(`未检测到 ${walletHintLabel.value}，请先安装并解锁钱包`);
    return;
  }

  const provider = new ethers.BrowserProvider(ethereum);
  await provider.send("eth_requestAccounts", []);
  const signer = await provider.getSigner();
  payerAddress.value = await signer.getAddress();

  const contractAddress = String(query.value.contractAddress || "").trim();
  const signature = String(query.value.signature || "").trim();
  const amountRaw = String(query.value.amount || "0").trim();
  const recipient = String(query.value.recipient || "").trim();

  if (!contractAddress || !signature || !query.value.projectId || !query.value.serialNo || !recipient) {
    throw new Error("支付参数不完整");
  }
  if (!isEvmAddress(contractAddress) || !isEvmAddress(recipient)) {
    throw new Error("EVM 地址参数不合法");
  }

  const rawToken = String(query.value.token || "").trim();
  const tokenAddress = String(query.value.tokenAddress || "").trim();
  const tokenUpper = rawToken.toUpperCase();
  let contractToken = ethers.ZeroAddress;
  if (rawToken && !["ETH", "BNB", "MATIC", "NATIVE"].includes(tokenUpper)) {
    if (isEvmAddress(rawToken)) {
      contractToken = rawToken;
    } else if (isEvmAddress(tokenAddress)) {
      contractToken = tokenAddress;
    } else {
      throw new Error("token 参数不合法");
    }
  }

  const request = buildPaymentRequest(contractToken, amountRaw, recipient, BigInt(Number(query.value.deadline || 0)));
  const isNativePayment = contractToken === ethers.ZeroAddress;
  const ownerAddress = await signer.getAddress();
  let approvedJustNow = false;

  if (!isNativePayment) {
    const tokenContract = new ethers.Contract(contractToken, TRC20_ABI, signer);
    const required = BigInt(amountRaw);
    const allowance = await tokenContract.allowance(ownerAddress, contractAddress);
    if (BigInt(allowance?.toString?.() || "0") < required) {
      statusHint.value = "正在请求授权，请在钱包中确认授权额度";
      toast.info("检测到额度不足，正在发起授权并等待额度生效");
      let approveError = "";
      try {
        const approveTx = await tokenContract.approve(contractAddress, amountRaw);
        await waitEvmTxSuccess(approveTx);
      } catch (error) {
        if (isWalletRejected(error)) {
          resetToPending("你已取消授权，订单仍保持待支付状态，可稍后重新发起支付");
          toast.info("你已取消授权，订单仍保持待支付状态");
          return;
        }
        approveError = error?.message || "授权发起失败";
      }

      const allowanceReady = await waitEvmAllowanceSufficient(
        tokenContract,
        ownerAddress,
        contractAddress,
        required,
        { intervalMs: 2000, timeoutMs: 30000 },
      );
      if (!allowanceReady) {
        resetToPending();
        throw new Error(approveError || "30 秒内未检测到授权额度生效，请在钱包确认授权后重试");
      }
      approvedJustNow = true;
    }
  }

  if (approvedJustNow) {
    statusHint.value = "授权已生效，正在重新拉起钱包发起支付";
    toast.info("授权成功，正在重新拉起钱包并发起支付");
    await provider.send("eth_requestAccounts", []);
  }

  const contract = new ethers.Contract(contractAddress, SHARED_PAYMENT_ABI, signer);
  statusHint.value = "正在唤起钱包，请确认支付";
  const txResponse = await contract.pay(request, signature, {
    value: isNativePayment ? BigInt(amountRaw) : 0n,
  });
  payTxid.value = String(txResponse?.hash || "");
  toast.success("交易已提交");
  statusHint.value = "交易已提交，等待链上确认";
  await waitEvmTxSuccess(txResponse);
  pollInfo.value = {
    serialUsed: false,
    txSuccess: true,
  };
  statusHint.value = "";
}

async function payNow() {
  if (paying.value) return;
  paying.value = true;
  statusHint.value = "";
  try {
    if (paymentFamily.value === "tron") {
      await runTronPay();
    } else if (paymentFamily.value === "evm") {
      await runEvmPay();
    } else {
      throw new Error(`暂不支持 ${paymentChain.value} 支付`);
    }
  } catch (error) {
    if (isWalletRejected(error)) {
      resetToPending("你已取消本次支付，订单仍保持待支付状态");
      toast.info("你已取消本次支付，订单仍保持待支付状态");
      return;
    }
    resetToPending();
    toast.error(error?.message || "支付失败");
  } finally {
    paying.value = false;
  }
}

onMounted(updateQrCode);
watch(() => route.fullPath, updateQrCode);
onMounted(startPolling);
onMounted(async () => {
  if (autoPay.value && !autoPayTried.value && !paidDone.value) {
    autoPayTried.value = true;
    await payNow();
  }
});
watch(paidDone, (done) => {
  if (!done) return;
  stopPolling();
  statusHint.value = "";
  if (!paymentRecorded.value) {
    walletStore.recordPayment({
      title: productTitle.value,
      serialNo: String(query.value.serialNo || ""),
      token: tokenName.value,
      amountDisplay: amountDisplay.value,
      txid: String(payTxid.value || ""),
      payerAddress: payerAddress.value || walletStore.address,
      recipient: String(query.value.recipient || ""),
      projectId: String(query.value.projectId || ""),
      status: "confirmed",
      source: String(query.value.flow || "pay"),
      paidAt: new Date().toISOString(),
    });
    paymentRecorded.value = true;
  }
  startRedirectCountdown();
});
onMounted(() => {
  walletStore.hydrate();
  walletStore.syncWallet();
  if (paidDone.value) startRedirectCountdown();
});
onBeforeUnmount(() => {
  stopPolling();
  stopRedirectCountdown();
});
</script>

<template>
  <section class="checkout-shell">
    <div class="checkout-panel">
      <header class="checkout-head">
        <div>
          <p class="checkout-brand">Flash Payment</p>
          <h1 class="checkout-title">安全支付收银台</h1>
          <p class="checkout-subtitle">
            请确认订单信息后完成支付，系统将自动确认并回跳商户页面。当前网络：{{ paymentChain }}
            <template v-if="paymentNetwork"> / {{ paymentNetwork }}</template>
          </p>
        </div>
      </header>

      <div class="checkout-grid">
        <div class="checkout-order">
          <h2 class="order-title">{{ productTitle }}</h2>
          <div class="order-details">
            <div class="detail-item">
              <label>商品信息</label>
              <span>{{ productTitle }}</span>
            </div>
            <div class="detail-item">
              <label>订单编号</label>
              <span>{{ productOrderNo }}</span>
            </div>
            <div class="detail-item">
              <label>支付代币</label>
              <span>{{ tokenName }}</span>
            </div>
            <div class="amount-item">
              <label>应付金额</label>
              <span>{{ amountDisplay }}</span>
            </div>
          </div>

          <div v-if="paidDone" class="checkout-status success">
            <p>支付成功，页面即将自动跳转</p>
            <button class="action-btn checkout-btn" @click="jumpToTarget">
              {{ redirectSeconds }} 秒后自动跳转，点击立即前往
            </button>
          </div>
          <div v-else class="checkout-status">
            <p v-if="statusHint">{{ statusHint }}</p>
            <p v-else-if="autoPay && paying">正在唤起 {{ walletHintLabel }}，请在钱包内完成支付确认</p>
            <p v-else-if="txSubmitted">交易已提交，等待链上确认</p>
            <p v-else>请扫码支付，或点击下方按钮唤起钱包</p>
          </div>
        </div>

        <aside v-if="!paidDone" class="checkout-qr">
          <p class="qr-title">扫码支付</p>
          <div class="qr-box">
            <img v-if="qrDataUrl" :src="qrDataUrl" alt="payment qrcode" class="qr-image" />
          </div>
          <p class="qr-tips">支持当前链钱包扫码支付</p>
        </aside>
        <aside v-else class="checkout-qr">
          <p class="qr-title">支付已完成</p>
          <div class="qr-box">
            <div class="checkout-success-box">
              <strong>SUCCESS</strong>
              <span>订单已确认，正在跳转回商户页面</span>
            </div>
          </div>
          <p class="qr-tips">无需继续扫码或重复发起支付</p>
        </aside>
      </div>

      <div class="pay-button-area" v-if="!paidDone && !txSubmitted && (!autoPay || !paying)">
        <button class="pay-btn" :disabled="paying" @click="payNow">
          {{ paying ? "支付中..." : "立即支付" }}
        </button>
      </div>
    </div>
  </section>
</template>
