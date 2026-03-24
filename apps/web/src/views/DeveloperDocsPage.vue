<script setup>
import { computed } from "vue";
import { normalizeApiBase } from "../utils/api-base";

const apiBase = normalizeApiBase(import.meta.env.VITE_API_BASE_URL, "http://localhost:3000");
const sampleChain = "tron";
const defaultNetwork = import.meta.env.VITE_DEFAULT_NETWORK || "nile";
const sampleMerchantWallet = "TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj";
const sampleTokenCode = "USDT";
const sampleTokenAddress = "<token-address-from-system-tokens>";
const sampleContractAddress = "<shared-contract-address>";
const sampleMerchantChainHeader = "<merchant-wallet-chain>";
const headerExample = computed(
  () => `x-merchant-wallet: ${sampleMerchantWallet}\nx-merchant-chain: ${sampleMerchantChainHeader}\nContent-Type: application/json`,
);
const createProjectExample = computed(
  () => `curl -X POST '${apiBase}/api/projects' \\
  -H 'x-merchant-wallet: ${sampleMerchantWallet}' \\
  -H 'x-merchant-chain: ${sampleMerchantChainHeader}' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "name": "demo-project",
    "mode": "shared",
    "chain": "${sampleChain}",
    "network": "${defaultNetwork}"
  }'`,
);
const webhookExample = computed(
  () => `curl -X POST '${apiBase}/api/projects/proj_c226e32503e1/webhook' \\
  -H 'x-merchant-wallet: ${sampleMerchantWallet}' \\
  -H 'x-merchant-chain: ${sampleMerchantChainHeader}' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "url": "https://merchant.example.com/webhook/payment",
    "secret": "merchant_webhook_secret",
    "enabled": true
  }'`,
);
const createOrderExample = computed(
  () => `curl -X POST '${apiBase}/api/orders' \\
  -H 'x-merchant-wallet: ${sampleMerchantWallet}' \\
  -H 'x-merchant-chain: ${sampleMerchantChainHeader}' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "projectId": "proj_c226e32503e1",
    "merchantOrderNo": "MO-10001",
    "amount": "1.5",
    "token": "${sampleTokenCode}",
    "tokenAddress": "${sampleTokenAddress}",
    "redirect": "https://merchant.example.com/pay/success"
  }'`,
);
const createFixedLinkExample = computed(
  () => `curl -X POST '${apiBase}/api/payment-links' \\
  -H 'x-merchant-wallet: ${sampleMerchantWallet}' \\
  -H 'x-merchant-chain: ${sampleMerchantChainHeader}' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "projectId": "proj_c226e32503e1",
    "name": "会员充值 10U",
    "amount": "10",
    "token": "${sampleTokenCode}",
    "tokenAddress": "${sampleTokenAddress}",
    "lang": "zh"
  }'`,
);
const queryStatusExample = computed(
  () => `curl '${apiBase}/api/orders/ord_6f0ce0c7f662/status' \\
  -H 'x-merchant-wallet: ${sampleMerchantWallet}' \\
  -H 'x-merchant-chain: ${sampleMerchantChainHeader}'`,
);

const sections = [
  { id: "quickstart", title: "快速开始" },
  { id: "headers", title: "请求头与通用返回" },
  { id: "create-project", title: "1. 创建项目" },
  { id: "set-webhook", title: "2. 配置 Webhook" },
  { id: "create-order", title: "3. 按单支付下单" },
  { id: "create-fixed", title: "4. 创建固定收款码" },
  { id: "fixed-order", title: "5. 固定收款生成订单" },
  { id: "query-status", title: "6. 查询订单状态" },
  { id: "webhook-payload", title: "7. Webhook 回调示例" },
  { id: "faq", title: "常见问题" },
];

const tocLinks = computed(() => sections);
const year = new Date().getFullYear();
</script>

<template>
  <section class="docs-shell docs-shell-merchant">
    <div class="docs-hero docs-hero-merchant">
      <p class="docs-eyebrow">Flash Payment Merchant Docs</p>
      <h1>商户开发者接入文档</h1>
      <p>以下示例均围绕“项目绑定链网络后按该作用域发单”。默认 API 为 `{{ apiBase }}`，示例项目使用 `{{ sampleChain }}/{{ defaultNetwork }}`。</p>
    </div>

    <div class="docs-layout">
      <aside class="docs-toc card">
        <h3>目录</h3>
        <a v-for="item in tocLinks" :key="item.id" :href="`#${item.id}`">{{ item.title }}</a>
      </aside>

      <article class="docs-content">
        <section id="quickstart" class="docs-section card">
          <h2>快速开始</h2>
          <ol>
            <li>先调用 `GET /api/system/tokens?chain=...&network=...` 获取该链网络下允许下单的代币配置。</li>
            <li>创建项目，项目创建后会绑定唯一的 `chain/network/shared contract`。</li>
            <li>配置 Webhook，用于支付确认通知。</li>
            <li>创建订单，拿到 `paymentUrl` 给买家支付，或创建固定收款码。</li>
            <li>商户后端接收 Webhook 或主动查状态确认入账。</li>
          </ol>
          <div class="docs-alert">
            <p><b>说明：</b> `x-merchant-chain` 用于识别商户登录链，`project.chain/network` 才决定该项目实际收款所走的链与网络。</p>
          </div>
        </section>

        <section id="headers" class="docs-section card">
          <h2>请求头与通用返回</h2>
          <pre><code class="language-text">{{ headerExample }}</code></pre>
          <pre><code class="language-json">{
  "code": 0,
  "message": "ok",
  "data": {}
}</code></pre>
          <div class="docs-alert">
            <p><b>x-merchant-wallet</b>：商户管理钱包地址。</p>
            <p><b>x-merchant-chain</b>：该钱包所属链族标识，例如 `tron`、`eth`、`bsc`。当前系统会按链族校验签名和地址格式。</p>
          </div>
        </section>

        <section id="create-project" class="docs-section card">
          <h2>1. 创建项目</h2>
          <pre><code class="language-bash">{{ createProjectExample }}</code></pre>
          <pre><code class="language-json">{
  "code": 0,
  "message": "ok",
  "data": {
    "projectId": "proj_c226e32503e1",
    "merchantId": "merch_xxx",
    "name": "demo-project",
    "mode": "shared",
    "chain": "{{ sampleChain }}",
    "network": "{{ defaultNetwork }}",
    "contractAddress": "{{ sampleContractAddress }}",
    "status": "active"
  }
}</code></pre>
        </section>

        <section id="set-webhook" class="docs-section card">
          <h2>2. 配置 Webhook</h2>
          <pre><code class="language-bash">{{ webhookExample }}</code></pre>
          <pre><code class="language-json">{
  "code": 0,
  "message": "ok",
  "data": {
    "projectId": "proj_c226e32503e1",
    "url": "https://merchant.example.com/webhook/payment",
    "enabled": true,
    "updatedAt": "2026-03-21T09:00:00.000Z"
  }
}</code></pre>
        </section>

        <section id="create-order" class="docs-section card">
          <h2>3. 按单支付下单</h2>
          <pre><code class="language-bash">{{ createOrderExample }}</code></pre>
          <pre><code class="language-json">{
  "code": 0,
  "message": "ok",
  "data": {
    "mode": "order",
    "orderId": "ord_6f0ce0c7f662",
    "projectId": "proj_c226e32503e1",
    "merchantOrderNo": "MO-10001",
    "status": "pending",
    "payParams": {
      "projectId": "proj_c226e32503e1",
      "recipient": "TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj",
      "token": "{{ sampleTokenCode }}",
      "tokenAddress": "{{ sampleTokenAddress }}",
      "amount": "1500000",
      "serialNo": "MO-10001",
      "deadline": 1774123200,
      "contractAddress": "{{ sampleContractAddress }}"
    },
    "signature": "0x...",
    "paymentUrl": "http://localhost:5666/pay?..."
  }
}</code></pre>
          <div class="docs-alert">
            <p><b>金额口径：</b> 请求体里的 `amount` 填人类可读金额；返回里的 `payParams.amount` 为按代币精度转换后的最小单位字符串。</p>
          </div>
        </section>

        <section id="create-fixed" class="docs-section card">
          <h2>4. 创建固定收款码</h2>
          <pre><code class="language-bash">{{ createFixedLinkExample }}</code></pre>
          <pre><code class="language-json">{
  "code": 0,
  "message": "ok",
  "data": {
    "paymentLinkId": "plink_8370756d4f72",
    "projectId": "proj_c226e32503e1",
    "name": "会员充值 10U",
    "amount": "10",
    "token": "{{ sampleTokenCode }}",
    "tokenAddress": "{{ sampleTokenAddress }}",
    "checkoutUrl": "/fixed-pay/plink_8370756d4f72",
    "status": "active"
  }
}</code></pre>
        </section>

        <section id="fixed-order" class="docs-section card">
          <h2>5. 固定收款生成订单</h2>
          <pre><code class="language-bash">curl -X POST 'http://localhost:3000/api/public/payment-links/plink_8370756d4f72/orders' \
  -H 'Content-Type: application/json' \
  -d '{}'</code></pre>
          <pre><code class="language-json">{
  "code": 0,
  "message": "ok",
  "data": {
    "mode": "fixed",
    "paymentLinkId": "plink_8370756d4f72",
    "projectId": "proj_c226e32503e1",
    "name": "会员充值 10U",
    "amount": "10",
    "amountSun": "10000000",
    "token": "USDT",
    "tokenAddress": "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
    "recipient": "TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj",
    "paymentUrl": "http://localhost:5666/pay?...",
    "checkoutUrl": "/fixed-pay/plink_8370756d4f72"
  }
}</code></pre>
        </section>

        <section id="query-status" class="docs-section card">
          <h2>6. 查询订单状态</h2>
          <pre><code class="language-bash">{{ queryStatusExample }}</code></pre>
          <pre><code class="language-json">{
  "code": 0,
  "message": "ok",
  "data": {
    "orderId": "ord_6f0ce0c7f662",
    "merchantOrderNo": "MO-10001",
    "status": "confirmed",
    "confirmedAt": "2026-03-21T09:10:23.000Z"
  }
}</code></pre>
        </section>

        <section id="webhook-payload" class="docs-section card">
          <h2>7. Webhook 回调示例</h2>
          <pre><code class="language-text">POST https://merchant.example.com/webhook/payment
x-flash-payment-signature: sha256=...
x-flash-payment-timestamp: 1774123223</code></pre>
          <pre><code class="language-json">{
  "eventType": "payment.confirmed",
  "eventId": "evt_xxx",
  "occurredAt": "2026-03-21T09:10:23.000Z",
  "data": {
    "projectId": "proj_c226e32503e1",
    "orderId": "ord_6f0ce0c7f662",
    "merchantOrderNo": "MO-10001",
    "txHash": "857be04ed1f...",
    "amount": "1.5",
    "amountSun": "1500000",
    "token": "USDT",
    "status": "confirmed"
  }
}</code></pre>
        </section>

        <section id="faq" class="docs-section card">
          <h2>常见问题</h2>
          <div class="docs-alert">
            <p><b>Q:</b> 为什么代币支付要先授权？</p>
            <p><b>A:</b> 只要是合约代扣型代币支付，都需要先有 allowance，授权后合约才能完成扣款。</p>
            <p><b>Q:</b> 为什么金额显示异常大？</p>
            <p><b>A:</b> 前端需按 `tokenDecimals` 把最小单位转换成人类可读金额。</p>
            <p><b>Q:</b> 代币地址从哪里拿？</p>
            <p><b>A:</b> 以 `GET /api/system/tokens?chain=...&network=...` 返回的 `contractAddress / decimals / code` 为准，不要在商户侧自行硬编码。</p>
          </div>
        </section>
      </article>
    </div>

    <footer class="docs-footer">
      <p>© {{ year }} Flash Payment · Merchant Developer Docs</p>
    </footer>
  </section>
</template>
