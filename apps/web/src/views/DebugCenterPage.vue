<script setup>
import axios from "axios";
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { useWalletStore } from "../stores/wallet";
import { normalizeApiBase } from "../utils/api-base";

const walletStore = useWalletStore();
const apiBase = normalizeApiBase(import.meta.env.VITE_API_BASE_URL, "http://localhost:3000");
const runtimeLoading = ref(false);
const runtimeError = ref("");
const runtimeItems = ref([]);

const toolCards = [
  {
    title: "支付联调台",
    desc: "快速创建项目、配置回调、创建订单和固定收款码，直接生成支付二维码。",
    to: "/payment-lab",
    action: "打开 Payment Lab",
  },
  {
    title: "合约验收台",
    desc: "读取共享合约读写方法，验证 owner 权限、费率、余额、提现与风控开关。",
    to: "/contract-lab",
    action: "打开 Contract Lab",
  },
  {
    title: "开发文档中心",
    desc: "查看完整接入文档、排障手册、上线清单与运维脚本。",
    to: "/docs-center",
    action: "查看文档",
  },
];

const envChecks = computed(() => {
  const hasTronWeb = typeof window !== "undefined" && !!window.tronWeb;
  const walletHex = String(window?.tronWeb?.defaultAddress?.hex || "");
  const walletBase58 = String(window?.tronWeb?.defaultAddress?.base58 || "");
  return [
    {
      label: "钱包注入",
      ok: hasTronWeb,
      value: hasTronWeb ? "已检测到 tronWeb" : "未检测到 tronWeb",
    },
    {
      label: "当前钱包（Base58）",
      ok: !!walletBase58,
      value: walletBase58 || "未连接",
    },
    {
      label: "当前钱包（Hex）",
      ok: !!walletHex,
      value: walletHex || "未连接",
    },
  ];
});

const debugPlaybook = [
  "先在 Payment Lab 创建订单，确认 paymentUrl 与 payParams 正常返回。",
  "TRC20 场景先检查 allowance，再授权，再轮询 allowance（2s/30s）后支付。",
  "支付成功后确认 orders 状态与 payments 事件是否一致。",
  "提现场景验证可提余额、手续费、到账数量和 txHash 记录。",
  "如果重部署合约，先改 .env 新地址，再执行 migrate:shared-contract。",
];

function formatDateTime(value) {
  const text = String(value || "").trim();
  if (!text) return "-";
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}`;
}

function shortenValue(value, head = 10, tail = 6) {
  const text = String(value || "").trim();
  if (!text || text.length <= head + tail + 3) return text || "-";
  return `${text.slice(0, head)}...${text.slice(-tail)}`;
}

const scannerCards = computed(() =>
  (runtimeItems.value || []).map((item, index) => ({
    id: item.taskId || item.taskKey || `${item.chain}-${item.network}-${index}`,
    title: `${String(item.chain || "").toUpperCase()} / ${String(item.network || "").toUpperCase()}`,
    subtitle: [item.family, item.contractType].filter(Boolean).join(" · ") || "scanner task",
    statusText: item.running ? "运行中" : "未运行",
    statusClass: item.running ? "ok" : "bad",
    contractAddress: shortenValue(item.contractAddress),
    latestError: item.latestError || "",
    stats: [
      { label: "任务ID", value: item.taskId || "-" },
      { label: "最近扫描块", value: item.lastScannedBlock ?? "-" },
      { label: "累计事件", value: item.scannedEvents ?? "-" },
      { label: "轮询间隔", value: item.intervalMs ? `${item.intervalMs}ms` : "-" },
      { label: "确认块", value: item.confirmations ?? "-" },
      { label: "连续失败", value: item.consecutiveFailures ?? 0 },
      { label: "下次运行", value: formatDateTime(item.nextRunAt) },
      { label: "最近结束", value: formatDateTime(item.lastTickEndedAt) },
    ],
  })),
);

async function loadScannerRuntime() {
  runtimeLoading.value = true;
  runtimeError.value = "";
  try {
    const { data } = await axios.get(`${apiBase}/api/system/scanner-runtime`, { timeout: 10000 });
    runtimeItems.value = Array.isArray(data?.data?.items) ? data.data.items : [];
  } catch (error) {
    runtimeItems.value = [];
    runtimeError.value = String(error?.response?.data?.message || error?.message || "加载扫描运行态失败");
  } finally {
    runtimeLoading.value = false;
  }
}

onMounted(() => {
  walletStore.hydrate();
  loadScannerRuntime();
});
</script>

<template>
  <section class="debug-shell">
    <div class="debug-hero">
      <p class="debug-eyebrow">Engineering Console</p>
      <h1>调试中心</h1>
      <p>把联调、验收、排障流程放在一个页面，帮助研发、测试、产品和运营一起快速定位问题。</p>
    </div>

    <div class="debug-grid">
      <section class="card debug-card">
        <h2>联调入口</h2>
        <div class="debug-tools">
          <RouterLink v-for="item in toolCards" :key="item.title" :to="item.to" class="debug-tool-item">
            <h3>{{ item.title }}</h3>
            <p>{{ item.desc }}</p>
            <span>{{ item.action }}</span>
          </RouterLink>
        </div>
      </section>

      <section class="card debug-card">
        <h2>当前环境检测</h2>
        <div class="debug-checks">
          <div v-for="item in envChecks" :key="item.label" class="debug-check-item">
            <div class="debug-check-head">
              <strong>{{ item.label }}</strong>
              <span :class="item.ok ? 'ok' : 'bad'">{{ item.ok ? "正常" : "待处理" }}</span>
            </div>
            <p>{{ item.value }}</p>
          </div>
        </div>
      </section>
    </div>

    <section class="card debug-card">
      <h2>标准调试流程</h2>
      <ol class="debug-steps">
        <li v-for="step in debugPlaybook" :key="step">{{ step }}</li>
      </ol>
      <pre><code class="language-bash"># API + 扫块器 + Web
npm run dev:api
npm run dev:scanner
npm run dev:web

# 合约重部署后迁移旧数据
npm run migrate:shared-contract -- --dry-run
npm run migrate:shared-contract</code></pre>
    </section>

    <section class="card debug-card">
      <div class="debug-check-head">
        <h2>扫描运行态</h2>
        <button type="button" class="action-btn" :disabled="runtimeLoading" @click="loadScannerRuntime">
          {{ runtimeLoading ? "刷新中..." : "刷新状态" }}
        </button>
      </div>
      <p v-if="runtimeError" class="muted">{{ runtimeError }}</p>
      <p v-else-if="runtimeLoading && !scannerCards.length" class="muted">正在加载扫描任务运行状态...</p>
      <p v-else-if="!scannerCards.length" class="muted">当前没有已注册的扫描运行态。</p>
      <div v-else class="debug-checks">
        <div v-for="item in scannerCards" :key="item.id" class="debug-check-item">
          <div class="debug-check-head">
            <div>
              <strong>{{ item.title }}</strong>
              <p>{{ item.subtitle }}</p>
            </div>
            <span :class="item.statusClass">{{ item.statusText }}</span>
          </div>
          <p>合约：{{ item.contractAddress }}</p>
          <p v-if="item.latestError" class="bad">最近错误：{{ item.latestError }}</p>
          <div class="debug-runtime-grid">
            <div v-for="stat in item.stats" :key="`${item.id}-${stat.label}`">
              <label>{{ stat.label }}</label>
              <span>{{ stat.value }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="card debug-card">
      <h2>快速入口</h2>
      <div class="debug-quick-links">
        <a href="/pay" target="_blank" rel="noreferrer">支付页（参数模式）</a>
        <a href="/fixed-pay/demo" target="_blank" rel="noreferrer">固定收款页（示例路径）</a>
        <a href="http://localhost:3000/api/system/scanner-runtime" target="_blank" rel="noreferrer">扫描运行态 API</a>
        <span>当前调试网络：{{ walletStore.currentChainLabel }}</span>
      </div>
    </section>
  </section>
</template>
