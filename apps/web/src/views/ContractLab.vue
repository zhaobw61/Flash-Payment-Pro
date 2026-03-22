<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { SHARED_PAYMENT_ABI } from "../constants/sharedPaymentAbi";
import { useToast } from "../composables/toast";
import { useWalletStore } from "../stores/wallet";

const NATIVE_TOKEN_HEX = "410000000000000000000000000000000000000000";
const FEE_LIMIT = 100_000_000;
let ethersModulePromise = null;
const walletStore = useWalletStore();
const ERROR_HINTS = {
  ExpiredDeadline: "请求已过期，通常是 `deadline` 过短或本地时间偏差导致。",
  FeeRateTooHigh: "设置的费率超过合约允许上限，请检查 bps 参数。",
  InsufficientBalance: "余额不足，当前余额无法覆盖本次支付或提现。",
  InvalidAmount: "金额无效，请确认传入的是大于 0 的最小单位整数。",
  InvalidRecipient: "收款地址无效，请检查接收地址格式。",
  InvalidSignature: "签名校验失败，请确认后端签名和请求参数完全一致。",
  InvalidSigner: "当前 signer 地址不在合约认可范围内，请检查配置。",
  MsgValueMismatch: "原生币 `msg.value` 与支付金额不一致。",
  ProjectPausedError: "项目或合约当前处于暂停状态，暂时无法执行支付。",
  SerialNoEmpty: "流水号不能为空。",
  SerialNoUsed: "流水号已被使用，不能重复支付。",
  TokenNotSupported: "当前代币未被该合约支持。",
  TransferFailed: "代币或原生币转账失败，请检查授权、余额与合约状态。",
  Unauthorized: "当前钱包没有权限执行该方法，通常需要 owner 或商户本人。",
};
const METHOD_RISK_META = {
  transferOwnership: { level: "high", label: "高风险", note: "会直接变更管理员，执行前请再次确认目标地址。" },
  emergencyTokenRecover: { level: "high", label: "高风险", note: "会把代币强制转出合约，通常仅用于应急恢复。" },
  pause: { level: "high", label: "高风险", note: "会暂停支付能力，可能影响全部商户与订单。" },
  unpause: { level: "medium", label: "重要", note: "会恢复支付能力，建议确认风险已解除后再执行。" },
  setSigner: { level: "high", label: "高风险", note: "会变更验签 signer，错误配置会导致下单或支付失败。" },
  setPaymentFeeRate: { level: "medium", label: "重要", note: "会影响全局支付手续费，建议先在测试网验收。" },
  setWithdrawFeeRate: { level: "medium", label: "重要", note: "会影响全局提现手续费，建议核对 bps。" },
  setMerchantPaymentFeeRate: { level: "medium", label: "重要", note: "会覆盖商户支付费率配置。" },
  setMerchantWithdrawFeeRate: { level: "medium", label: "重要", note: "会覆盖商户提现费率配置。" },
  clearMerchantPaymentFeeRate: { level: "medium", label: "重要", note: "会清除商户支付费率覆盖配置。" },
  clearMerchantWithdrawFeeRate: { level: "medium", label: "重要", note: "会清除商户提现费率覆盖配置。" },
  ownerWithdrawTRXFees: { level: "medium", label: "重要", note: "会从平台手续费池提取 TRX。" },
  ownerWithdrawTokenFees: { level: "medium", label: "重要", note: "会从平台手续费池提取代币。" },
};
const METHOD_ZH = {
  BPS_DENOMINATOR: "BPS 分母",
  DEFAULT_FEE_BPS: "默认手续费率",
  MAX_PAYMENT_FEE_BPS: "支付费率上限",
  MAX_WITHDRAW_FEE_BPS: "提现费率上限",
  NATIVE_TOKEN: "原生币地址常量",
  clearMerchantPaymentFeeRate: "清除商户支付费率",
  clearMerchantWithdrawFeeRate: "清除商户提现费率",
  emergencyTokenRecover: "紧急恢复代币",
  getMerchantBalance: "查询商户余额",
  getMerchantPaymentFeeRate: "查询商户支付费率",
  getMerchantWithdrawFeeRate: "查询商户提现费率",
  getMyMerchantBalance: "查询我的商户余额",
  getMyOwnerFeeBalance: "查询我的平台手续费余额",
  getNativeSummary: "查询原生币汇总",
  getOwnerFeeBalance: "查询平台手续费余额",
  getPaymentDigest: "查询支付摘要",
  getTokenSummary: "查询代币汇总",
  getTotalNativeBalance: "查询合约原生币总余额",
  getTotalTokenBalance: "查询合约代币总余额",
  isPaymentSerialNoUsed: "查询流水号是否已使用",
  owner: "查询管理员地址",
  ownerWithdrawTRXFees: "管理员提取 TRX 手续费",
  ownerWithdrawTokenFees: "管理员提取代币手续费",
  pause: "暂停合约",
  paused: "查询是否暂停",
  pay: "支付",
  paymentFeeRate: "查询支付费率",
  previewWithdraw: "预估提现",
  setMerchantPaymentFeeRate: "设置商户支付费率",
  setMerchantWithdrawFeeRate: "设置商户提现费率",
  setPaymentFeeRate: "设置全局支付费率",
  setSigner: "设置签名人",
  setWithdrawFeeRate: "设置全局提现费率",
  signer: "查询签名人",
  transferOwnership: "转移管理员",
  unpause: "恢复合约",
  withdrawFeeRate: "查询提现费率",
  withdrawTRX: "商户提现 TRX",
  withdrawToken: "商户提现代币",
};

const form = reactive({
  contractAddress: "",
});

const wallet = reactive({
  connected: false,
  address: "",
});

const loading = ref(false);
const methodsReady = ref(false);
const results = ref([]);
const toast = useToast();
const currentFamily = computed(() => String(walletStore.currentChainScope?.family || "tron"));
const isTronNetwork = computed(() => currentFamily.value === "tron");
const isEvmNetwork = computed(() => currentFamily.value === "evm");
const currentChainLabel = computed(() => walletStore.currentChainLabel || "TronNile");
const addressPlaceholder = computed(() => (isTronNetwork.value ? "T..." : "0x..."));
const currentExplorerBaseUrl = computed(() => String(walletStore.currentChain?.explorerBaseUrl || "").trim());
const walletButtonLabel = computed(() => {
  if (wallet.connected) return "已连接钱包";
  return isTronNetwork.value ? "连接 TronLink" : "连接 MetaMask / EVM 钱包";
});

const methodState = reactive({});

const allFunctions = SHARED_PAYMENT_ABI.filter((item) => item.type === "function");
const excludedMethods = allFunctions.filter((item) => item.inputs.some((input) => String(input.type).startsWith("tuple")));
const callableFunctions = allFunctions.filter((item) => !item.inputs.some((input) => String(input.type).startsWith("tuple")));
const readMethods = callableFunctions.filter((item) => item.stateMutability === "view" || item.stateMutability === "pure");
const writeMethods = callableFunctions.filter((item) => item.stateMutability !== "view" && item.stateMutability !== "pure");

function pushResult(title, payload) {
  results.value.unshift({
    title,
    time: new Date().toLocaleString(),
    payload,
  });
}

function notifyResult(title, payload) {
  const text = formatPayload(payload);
  const brief = text.length > 1200 ? `${text.slice(0, 1200)}\n...(结果过长已截断)` : text;
  toast.info(`${title}：${brief}`, 3200);
}

function methodLabel(name) {
  const zh = METHOD_ZH[name] || "未标注";
  return `${name}（${zh}）`;
}

function methodRiskMeta(name) {
  return METHOD_RISK_META[name] || null;
}

function formatPayload(payload) {
  try {
    return JSON.stringify(
      payload,
      (_key, value) => (typeof value === "bigint" ? value.toString() : value),
      2,
    );
  } catch (error) {
    return JSON.stringify({ message: `序列化失败: ${error.message}` }, null, 2);
  }
}

function toPlain(value) {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map((item) => toPlain(item));
  if (value && typeof value === "object") {
    const result = {};
    for (const key of Object.keys(value)) {
      result[key] = toPlain(value[key]);
    }
    return result;
  }
  return value;
}

function asNumberString(value) {
  const text = String(value ?? "");
  if (!text) return "0";
  return text;
}

function bpsToPercentText(bps) {
  const num = Number(String(bps || "0"));
  if (!Number.isFinite(num)) return `${bps} bps`;
  return `${bps} bps（${(num / 100).toFixed(2)}%）`;
}

function pickTupleValue(output, key, index) {
  if (output && output[key] !== undefined) return output[key];
  if (Array.isArray(output) && output[index] !== undefined) return output[index];
  return undefined;
}

async function loadEthers() {
  if (!ethersModulePromise) {
    ethersModulePromise = import("ethers").then((module) => module.ethers);
  }
  return ethersModulePromise;
}

function isEvmAddress(value) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(value || "").trim());
}

function buildExplorerUrl(type, value) {
  const base = currentExplorerBaseUrl.value.replace(/\/+$/, "");
  const raw = String(value || "").trim();
  if (!base || !raw) return "";
  if (isTronNetwork.value) {
    if (type === "tx") return `${base}/transaction/${raw}`;
    if (type === "address") return `${base}/address/${raw}`;
    return "";
  }
  if (type === "tx") return `${base}/tx/${raw}`;
  if (type === "address") return `${base}/address/${raw}`;
  return "";
}

async function decodeCustomError(error) {
  const candidates = [
    error?.data,
    error?.info?.error?.data,
    error?.error?.data,
    error?.revert?.data,
  ].filter(Boolean);
  if (!candidates.length) return null;
  try {
    const ethers = await loadEthers();
    const iface = new ethers.Interface(SHARED_PAYMENT_ABI);
    for (const candidate of candidates) {
      const parsed = iface.parseError(candidate);
      if (parsed?.name) {
        return {
          name: parsed.name,
          args: Array.isArray(parsed.args) ? parsed.args.map((item) => item?.toString?.() || String(item)) : [],
        };
      }
    }
  } catch (_error) {}
  return null;
}

async function describeContractError(error) {
  const rawMessage = String(
    error?.shortMessage ||
      error?.reason ||
      error?.message ||
      error?.error?.message ||
      "",
  ).trim();
  const decoded = await decodeCustomError(error);
  if (decoded?.name) {
    return {
      message: rawMessage || decoded.name,
      hint: ERROR_HINTS[decoded.name] || "",
      decodedError: decoded.name,
      decodedArgs: decoded.args || [],
    };
  }

  const matchedName = Object.keys(ERROR_HINTS).find((name) => rawMessage.includes(name));
  if (matchedName) {
    return {
      message: rawMessage,
      hint: ERROR_HINTS[matchedName],
      decodedError: matchedName,
      decodedArgs: [],
    };
  }

  if (rawMessage.toLowerCase().includes("unknown function")) {
    return {
      message: rawMessage,
      hint: "当前链上合约可能不是最新版本（ABI 与已部署合约不一致），请确认部署地址和编译产物版本。",
      decodedError: "",
      decodedArgs: [],
    };
  }
  if (rawMessage.toLowerCase().includes("user rejected")) {
    return {
      message: rawMessage,
      hint: "你已在钱包中取消本次操作，链上状态不会变化。",
      decodedError: "",
      decodedArgs: [],
    };
  }
  return {
    message: rawMessage || "执行失败",
    hint: "",
    decodedError: "",
    decodedArgs: [],
  };
}

function explainReadResult(methodName, output) {
  const plain = toPlain(output);
  switch (methodName) {
    case "BPS_DENOMINATOR":
      return [`BPS 分母为 ${plain}，说明 10000 = 100%。`];
    case "DEFAULT_FEE_BPS":
    case "MAX_PAYMENT_FEE_BPS":
    case "MAX_WITHDRAW_FEE_BPS":
    case "paymentFeeRate":
    case "withdrawFeeRate":
      return [`当前费率为 ${bpsToPercentText(plain)}。`];
    case "paused":
      return [plain ? "合约当前处于暂停状态。" : "合约当前为可用状态（未暂停）。"];
    case "owner":
      return [`当前管理员地址：${plain}`];
    case "signer":
      return [`当前签名地址：${plain}`];
    case "NATIVE_TOKEN":
      return [`原生币标识地址：${plain}`];
    case "getMerchantBalance":
    case "getMyMerchantBalance":
    case "getOwnerFeeBalance":
    case "getMyOwnerFeeBalance":
    case "getTotalNativeBalance":
    case "getTotalTokenBalance":
      return [`查询结果：${asNumberString(plain)}（最小单位）。`];
    case "isPaymentSerialNoUsed":
      return [plain ? "该 serialNo 已被使用，不能再次支付。" : "该 serialNo 尚未使用，可以支付。"];
    case "getMerchantPaymentFeeRate":
    case "getMerchantWithdrawFeeRate": {
      const enabled = pickTupleValue(plain, "enabled", 0);
      const configuredRate = pickTupleValue(plain, "configuredRate", 1);
      const effectiveRate = pickTupleValue(plain, "effectiveRate", 2);
      return [
        `是否启用商户覆盖费率：${enabled ? "是" : "否"}`,
        `配置费率：${bpsToPercentText(configuredRate)}`,
        `实际生效费率：${bpsToPercentText(effectiveRate)}`,
      ];
    }
    case "getNativeSummary": {
      const merchantNativeBalance = pickTupleValue(plain, "merchantNativeBalance", 0);
      const ownerNativeFeeBalance = pickTupleValue(plain, "ownerNativeFeeBalance", 1);
      const totalNativeBalance = pickTupleValue(plain, "totalNativeBalance", 2);
      return [
        `商户原生币余额：${merchantNativeBalance}`,
        `平台手续费余额（原生币）：${ownerNativeFeeBalance}`,
        `合约原生币总余额：${totalNativeBalance}`,
      ];
    }
    case "getTokenSummary": {
      const merchantTokenBalance = pickTupleValue(plain, "merchantTokenBalance", 0);
      const ownerTokenFeeBalance = pickTupleValue(plain, "ownerTokenFeeBalance", 1);
      const totalTokenBalance = pickTupleValue(plain, "totalTokenBalance", 2);
      return [
        `商户代币余额：${merchantTokenBalance}`,
        `平台手续费余额（代币）：${ownerTokenFeeBalance}`,
        `合约代币总余额：${totalTokenBalance}`,
      ];
    }
    case "previewWithdraw": {
      const available = pickTupleValue(plain, "available", 0);
      const fee = pickTupleValue(plain, "fee", 1);
      const netAmount = pickTupleValue(plain, "netAmount", 2);
      const sufficient = pickTupleValue(plain, "sufficient", 3);
      return [
        `当前可提余额：${available}`,
        `预计手续费：${fee}`,
        `预计到账：${netAmount}`,
        `余额是否充足：${sufficient ? "是" : "否"}`,
      ];
    }
    default:
      return ["已返回原始数据，请结合方法含义查看。"];
  }
}

function initMethodState() {
  for (const method of callableFunctions) {
    if (!methodState[method.name]) {
      methodState[method.name] = {
        args: method.inputs.map(() => ""),
      };
    }
  }
  methodsReady.value = true;
}

function getTronWeb() {
  if (!isTronNetwork.value) throw new Error("当前网络不是 Tron，无法使用 tronWeb");
  const tronWeb = window.tronWeb;
  if (!tronWeb) throw new Error("未检测到 tronWeb，请先安装并解锁 TronLink");
  return tronWeb;
}

function normalizeAddressArg(tronWeb, value) {
  const input = String(value || "").trim();
  if (!input) return input;
  if (["TRX", "NATIVE", "0", "0X0", "0X00", "0X0000000000000000000000000000000000000000"].includes(input.toUpperCase())) {
    return tronWeb.address.fromHex(NATIVE_TOKEN_HEX);
  }
  if (input.startsWith("0x") && input.length === 42) {
    return tronWeb.address.fromHex(input);
  }
  return input;
}

function normalizeEvmAddressArg(value, zeroAddress) {
  const input = String(value || "").trim();
  if (!input) return input;
  if (["ETH", "BNB", "MATIC", "NATIVE", "0", "0X0", "0X00", "0X0000000000000000000000000000000000000000"].includes(input.toUpperCase())) {
    return zeroAddress;
  }
  return input;
}

async function parseArgByType(context, value, type) {
  const raw = String(value ?? "").trim();
  if (type.startsWith("uint") || type.startsWith("int")) return raw || "0";
  if (type === "bool") return raw.toLowerCase() === "true";
  if (type === "address") {
    if (context.family === "tron") return normalizeAddressArg(context.tronWeb, raw);
    const ethers = context.ethers || (await loadEthers());
    const normalized = normalizeEvmAddressArg(raw, ethers.ZeroAddress);
    if (!isEvmAddress(normalized)) {
      throw new Error(`地址参数格式不正确：${raw}`);
    }
    return normalized;
  }
  if (type === "bytes32" && raw && !raw.startsWith("0x") && context.family === "evm") {
    const ethers = context.ethers || (await loadEthers());
    return ethers.encodeBytes32String(raw);
  }
  return raw;
}

async function getMethodArgs(context, method) {
  const values = methodState[method.name]?.args || [];
  for (let i = 0; i < method.inputs.length; i += 1) {
    const input = method.inputs[i];
    const current = String(values[i] ?? "").trim();
    if (!current) {
      throw new Error(`参数 ${input.name || `arg${i}`} 不能为空`);
    }
  }
  const args = [];
  for (let i = 0; i < method.inputs.length; i += 1) {
    args.push(await parseArgByType(context, values[i], method.inputs[i].type));
  }
  return args;
}

async function connectWallet() {
  loading.value = true;
  try {
    await walletStore.connectWallet();
    wallet.address = String(walletStore.address || "").trim();
    wallet.connected = Boolean(wallet.address);
    const result = { address: wallet.address };
    pushResult("钱包连接成功", result);
    notifyResult("钱包连接成功", result);
  } catch (error) {
    const result = { message: error.message };
    pushResult("钱包连接失败", result);
    notifyResult("钱包连接失败", result);
  } finally {
    loading.value = false;
  }
}

async function getContractContext() {
  const contractAddress = String(form.contractAddress || "").trim();
  if (!contractAddress) throw new Error("请先填写合约地址");
  if (isTronNetwork.value) {
    const tronWeb = getTronWeb();
    if (!tronWeb.utils.address.isAddress(contractAddress)) throw new Error("Tron 合约地址格式不正确");
    const contract = await tronWeb.contract(SHARED_PAYMENT_ABI, contractAddress);
    return { family: "tron", tronWeb, contract, contractAddress };
  }

  const ethereum = window.ethereum;
  if (!ethereum) throw new Error("未检测到 EVM 钱包，请先安装并解锁 MetaMask / OKX Wallet");
  if (!isEvmAddress(contractAddress)) throw new Error("EVM 合约地址格式不正确");
  const ethers = await loadEthers();
  const provider = new ethers.BrowserProvider(ethereum);
  await provider.send("eth_requestAccounts", []);
  const signer = await provider.getSigner();
  const contract = new ethers.Contract(contractAddress, SHARED_PAYMENT_ABI, signer);
  return { family: "evm", ethers, provider, signer, contract, contractAddress };
}

async function runRead(method) {
  loading.value = true;
  try {
    const context = await getContractContext();
    const args = await getMethodArgs(context, method);
    const output = context.family === "tron"
      ? await context.contract[method.name](...args).call()
      : await context.contract[method.name](...args);
    const explain = explainReadResult(method.name, output);
    const title = `读取 ${methodLabel(method.name)} 成功`;
    const result = { explain, raw: toPlain(output) };
    pushResult(title, result);
    notifyResult(title, result);
  } catch (error) {
    const { message, hint, decodedError, decodedArgs } = await describeContractError(error);
    const title = `读取 ${methodLabel(method.name)} 失败`;
    const result = { message, hint, decodedError, decodedArgs };
    pushResult(title, result);
    notifyResult(title, result);
  } finally {
    loading.value = false;
  }
}

async function runWrite(method) {
  loading.value = true;
  try {
    const context = await getContractContext();
    const args = await getMethodArgs(context, method);
    let txid = "";
    if (context.family === "tron") {
      txid = await context.contract[method.name](...args).send({
        feeLimit: FEE_LIMIT,
        shouldPollResponse: false,
      });
    } else {
      const txResponse = await context.contract[method.name](...args);
      txid = String(txResponse?.hash || "");
      const receipt = await txResponse.wait();
      if (!receipt || Number(receipt.status || 0) !== 1) {
        throw new Error("交易执行失败");
      }
    }
    const title = `执行 ${methodLabel(method.name)} 成功`;
    const result = {
      explain: [
        `交易已提交链上，TxID：${txid}`,
        "请到区块浏览器或支付记录里继续确认最终结果。",
      ],
      txid,
      txUrl: buildExplorerUrl("tx", txid),
      contractUrl: buildExplorerUrl("address", context.contractAddress),
    };
    pushResult(title, result);
    notifyResult(title, result);
  } catch (error) {
    const { message, hint, decodedError, decodedArgs } = await describeContractError(error);
    const title = `执行 ${methodLabel(method.name)} 失败`;
    const result = { message, hint, decodedError, decodedArgs };
    pushResult(title, result);
    notifyResult(title, result);
  } finally {
    loading.value = false;
  }
}

const tips = computed(() => {
  const familyTips = isTronNetwork.value
    ? [
        "地址参数支持 TRX/NATIVE（自动映射为原生币地址）。",
        "uint 参数请填最小单位整数（例如 TRX 使用 sun）。",
      ]
    : [
        "地址参数支持 ETH/BNB/MATIC/NATIVE（自动映射为零地址）。",
        "uint 参数请填最小单位整数（例如 USDT 6 位精度传 1000000 表示 1 U）。",
      ];
  return [
    `当前网络：${currentChainLabel.value}`,
    `当前链族：${isTronNetwork.value ? "Tron" : "EVM"}`,
    `方法覆盖：共 ${allFunctions.length} 个 function，当前可直接验收 ${callableFunctions.length} 个。`,
    `排除方法：${excludedMethods.map((item) => item.name).join("、") || "无"}`,
    ...familyTips,
    "排除的 tuple 方法请走支付流程页或专用脚本验收。",
  ];
});

onMounted(() => {
  walletStore.hydrate();
  walletStore.syncWallet().catch(() => {});
  initMethodState();
});

watch(
  () => [walletStore.address, walletStore.currentChainScope.key],
  () => {
    wallet.address = String(walletStore.address || "").trim();
    wallet.connected = Boolean(wallet.address);
  },
  { immediate: true },
);
</script>

<template>
  <section class="space-y-4">
    <div class="card">
      <h2 class="card-title">合约验收控制台</h2>
      <p class="muted">当前网络：{{ currentChainLabel }}</p>
      <div v-if="isEvmNetwork" class="docs-alert mt-3">
        <h4>EVM 验收台已启用 Beta 支持</h4>
        <p>当前可直接读取与执行共享支付合约的标准 ABI 方法，底层走 `ethers + BrowserProvider`。</p>
        <p>若方法依赖管理员权限、代币授权或特定链状态，结果仍以后端扫描与链上浏览器为准。</p>
      </div>
    </div>

    <div class="card">
      <div class="grid gap-3 md:grid-cols-3">
        <label class="field md:col-span-2">
          <span>SharedPayment 合约地址</span>
          <input v-model="form.contractAddress" :placeholder="addressPlaceholder" />
        </label>
        <div class="flex items-end">
          <button class="action-btn w-full" :disabled="loading" @click="connectWallet">
            {{ walletButtonLabel }}
          </button>
        </div>
      </div>
      <p class="mt-2 muted">当前钱包：{{ wallet.address || "未连接" }}</p>
      <div class="mt-3 space-y-1">
        <p v-for="tip in tips" :key="tip" class="muted">{{ tip }}</p>
      </div>
    </div>

    <div v-if="methodsReady" class="grid gap-4 lg:grid-cols-2">
      <div class="card">
        <h3 class="card-title">只读方法</h3>
        <div class="space-y-3">
          <article v-for="method in readMethods" :key="`read-${method.name}`" class="method-item">
            <p class="text-sm font-medium">{{ methodLabel(method.name) }}</p>
            <div v-if="method.inputs.length" class="mt-2 grid gap-2">
              <label v-for="(input, index) in method.inputs" :key="`${method.name}-${input.name}-${index}`" class="field">
                <span>{{ input.name || `arg${index}` }} ({{ input.type }})</span>
                <input v-model="methodState[method.name].args[index]" />
              </label>
            </div>
            <button class="mt-2 action-btn" :disabled="loading" @click="runRead(method)">读取</button>
          </article>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">写入方法</h3>
        <div class="space-y-3">
          <article v-for="method in writeMethods" :key="`write-${method.name}`" class="method-item">
            <div class="flex items-center gap-2 flex-wrap">
              <p class="text-sm font-medium">{{ methodLabel(method.name) }}</p>
              <span
                v-if="methodRiskMeta(method.name)"
                class="method-risk-badge"
                :class="`is-${methodRiskMeta(method.name).level}`"
              >
                {{ methodRiskMeta(method.name).label }}
              </span>
            </div>
            <p v-if="methodRiskMeta(method.name)" class="mt-1 muted">
              {{ methodRiskMeta(method.name).note }}
            </p>
            <div v-if="method.inputs.length" class="mt-2 grid gap-2">
              <label v-for="(input, index) in method.inputs" :key="`${method.name}-${input.name}-${index}`" class="field">
                <span>{{ input.name || `arg${index}` }} ({{ input.type }})</span>
                <input v-model="methodState[method.name].args[index]" />
              </label>
            </div>
            <button class="mt-2 action-btn" :disabled="loading" @click="runWrite(method)">执行</button>
          </article>
        </div>
      </div>
    </div>

    <div class="card">
      <h3 class="card-title">执行日志</h3>
      <div class="space-y-2">
        <article v-for="(item, index) in results" :key="index" class="log-item">
          <p class="mb-2 muted">{{ item.time }} · {{ item.title }}</p>
          <div v-if="item.payload?.txUrl || item.payload?.contractUrl" class="mb-2 flex flex-wrap gap-2">
            <a v-if="item.payload?.txUrl" class="action-btn" :href="item.payload.txUrl" target="_blank" rel="noreferrer">打开交易</a>
            <a v-if="item.payload?.contractUrl" class="action-btn" :href="item.payload.contractUrl" target="_blank" rel="noreferrer">打开合约</a>
          </div>
          <pre>{{ formatPayload(item.payload) }}</pre>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.method-risk-badge {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.method-risk-badge.is-high {
  color: #ffd7d7;
  background: rgba(187, 53, 53, 0.18);
  border: 1px solid rgba(255, 105, 105, 0.32);
}

.method-risk-badge.is-medium {
  color: #ffe8bf;
  background: rgba(170, 116, 14, 0.18);
  border: 1px solid rgba(255, 192, 89, 0.28);
}
</style>
