<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import { SHARED_PAYMENT_ABI } from "../constants/sharedPaymentAbi";
import { useToast } from "../composables/toast";

const NATIVE_TOKEN_HEX = "410000000000000000000000000000000000000000";
const FEE_LIMIT = 100_000_000;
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

function parseArgByType(tronWeb, value, type) {
  const raw = String(value ?? "").trim();
  if (type.startsWith("uint") || type.startsWith("int")) return raw || "0";
  if (type === "bool") return raw.toLowerCase() === "true";
  if (type === "address") return normalizeAddressArg(tronWeb, raw);
  return raw;
}

function getMethodArgs(tronWeb, method) {
  const values = methodState[method.name]?.args || [];
  for (let i = 0; i < method.inputs.length; i += 1) {
    const input = method.inputs[i];
    const current = String(values[i] ?? "").trim();
    if (!current) {
      throw new Error(`参数 ${input.name || `arg${i}`} 不能为空`);
    }
  }
  return method.inputs.map((input, index) => parseArgByType(tronWeb, values[index], input.type));
}

async function connectWallet() {
  loading.value = true;
  try {
    const tronLink = window.tronLink;
    const tronWeb = getTronWeb();
    if (tronLink?.request) {
      await tronLink.request({ method: "tron_requestAccounts" });
    }
    wallet.address = tronWeb.defaultAddress?.base58 || "";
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

async function getContract() {
  const tronWeb = getTronWeb();
  const contractAddress = String(form.contractAddress || "").trim();
  if (!contractAddress) throw new Error("请先填写合约地址");
  if (!tronWeb.utils.address.isAddress(contractAddress)) throw new Error("合约地址格式不正确");
  const contract = await tronWeb.contract(SHARED_PAYMENT_ABI, contractAddress);
  return { tronWeb, contract };
}

async function runRead(method) {
  loading.value = true;
  try {
    const { tronWeb, contract } = await getContract();
    const args = getMethodArgs(tronWeb, method);
    const output = await contract[method.name](...args).call();
    const explain = explainReadResult(method.name, output);
    const title = `读取 ${methodLabel(method.name)} 成功`;
    const result = { explain, raw: toPlain(output) };
    pushResult(title, result);
    notifyResult(title, result);
  } catch (error) {
    const message = String(error?.message || "");
    const hint = message.includes("unknown function")
      ? "当前链上合约可能不是最新版本（ABI 与已部署合约不一致），请确认部署地址和编译产物版本。"
      : "";
    const title = `读取 ${methodLabel(method.name)} 失败`;
    const result = { message, hint };
    pushResult(title, result);
    notifyResult(title, result);
  } finally {
    loading.value = false;
  }
}

async function runWrite(method) {
  loading.value = true;
  try {
    const { tronWeb, contract } = await getContract();
    const args = getMethodArgs(tronWeb, method);
    const txid = await contract[method.name](...args).send({
      feeLimit: FEE_LIMIT,
      shouldPollResponse: false,
    });
    const title = `执行 ${methodLabel(method.name)} 成功`;
    const result = {
      explain: [
        `交易已提交链上，TxID：${txid}`,
        "请到区块浏览器或支付记录里继续确认最终结果。",
      ],
      txid,
    };
    pushResult(title, result);
    notifyResult(title, result);
  } catch (error) {
    const message = String(error?.message || "");
    const hint = message.includes("unknown function")
      ? "当前链上合约可能不是最新版本（ABI 与已部署合约不一致），请确认部署地址和编译产物版本。"
      : "";
    const title = `执行 ${methodLabel(method.name)} 失败`;
    const result = { message, hint };
    pushResult(title, result);
    notifyResult(title, result);
  } finally {
    loading.value = false;
  }
}

const tips = computed(() => [
  `方法覆盖：共 ${allFunctions.length} 个 function，当前可直接验收 ${callableFunctions.length} 个。`,
  `排除方法：${excludedMethods.map((item) => item.name).join("、") || "无"}`,
  "地址参数支持 TRX/NATIVE（自动映射为原生币地址）。",
  "uint 参数请填最小单位整数（例如 TRX 使用 sun）。",
  "排除的 tuple 方法请走支付流程页或专用脚本验收。",
]);

onMounted(() => {
  initMethodState();
});
</script>

<template>
  <section class="space-y-4">
    <div class="card">
      <h2 class="card-title">合约验收控制台</h2>
      <div class="grid gap-3 md:grid-cols-3">
        <label class="field md:col-span-2">
          <span>SharedPayment 合约地址</span>
          <input v-model="form.contractAddress" placeholder="T..." />
        </label>
        <div class="flex items-end">
          <button class="action-btn w-full" :disabled="loading" @click="connectWallet">
            {{ wallet.connected ? "已连接钱包" : "连接 TronLink" }}
          </button>
        </div>
      </div>
      <p class="mt-2 text-xs text-slate-500">当前钱包：{{ wallet.address || "未连接" }}</p>
      <div class="mt-3 space-y-1">
        <p v-for="tip in tips" :key="tip" class="text-xs text-slate-500">{{ tip }}</p>
      </div>
    </div>

    <div v-if="methodsReady" class="grid gap-4 lg:grid-cols-2">
      <div class="card">
        <h3 class="card-title">只读方法</h3>
        <div class="space-y-3">
          <article v-for="method in readMethods" :key="`read-${method.name}`" class="rounded-xl border border-slate-200 p-3">
            <p class="text-sm font-medium text-slate-800">{{ methodLabel(method.name) }}</p>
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
          <article v-for="method in writeMethods" :key="`write-${method.name}`" class="rounded-xl border border-slate-200 p-3">
            <p class="text-sm font-medium text-slate-800">{{ methodLabel(method.name) }}</p>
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
          <p class="mb-2 text-xs text-slate-500">{{ item.time }} · {{ item.title }}</p>
          <pre>{{ formatPayload(item.payload) }}</pre>
        </article>
      </div>
    </div>
  </section>
</template>
