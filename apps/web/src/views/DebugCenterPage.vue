<script setup>
import { computed } from "vue";
import { RouterLink } from "vue-router";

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
      label: "TronLink 注入",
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
      <h2>快速入口</h2>
      <div class="debug-quick-links">
        <a href="/pay" target="_blank" rel="noreferrer">支付页（参数模式）</a>
        <a href="/fixed-pay/demo" target="_blank" rel="noreferrer">固定收款页（示例路径）</a>
        <a href="http://localhost:3000/api/tron/listener/status" target="_blank" rel="noreferrer">监听状态 API</a>
      </div>
    </section>
  </section>
</template>
