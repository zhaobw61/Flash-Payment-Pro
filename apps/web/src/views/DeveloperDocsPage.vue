<script setup>
import { computed } from "vue";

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
      <p>以下示例均可直接联调用。默认 API 为 `http://localhost:3000`，网络为 `tron/nile`。</p>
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
            <li>创建项目，拿到 `projectId`。</li>
            <li>配置 Webhook，用于支付确认通知。</li>
            <li>创建订单，拿到 `paymentUrl` 给买家支付。</li>
            <li>商户后端接收 Webhook 或主动查状态确认入账。</li>
          </ol>
        </section>

        <section id="headers" class="docs-section card">
          <h2>请求头与通用返回</h2>
          <pre><code class="language-text">x-merchant-wallet: TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj
x-merchant-chain: tron
Content-Type: application/json</code></pre>
          <pre><code class="language-json">{
  "code": 0,
  "message": "ok",
  "data": {}
}</code></pre>
        </section>

        <section id="create-project" class="docs-section card">
          <h2>1. 创建项目</h2>
          <pre><code class="language-bash">curl -X POST 'http://localhost:3000/api/projects' \
  -H 'x-merchant-wallet: TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj' \
  -H 'x-merchant-chain: tron' \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "demo-project",
    "mode": "shared",
    "chain": "tron",
    "network": "nile"
  }'</code></pre>
          <pre><code class="language-json">{
  "code": 0,
  "message": "ok",
  "data": {
    "projectId": "proj_c226e32503e1",
    "merchantId": "merch_xxx",
    "name": "demo-project",
    "mode": "shared",
    "chain": "tron",
    "network": "nile",
    "contractAddress": "TTr9ivBw9GN1RjRkzRwBDxQyV3J6s15dzq",
    "status": "active"
  }
}</code></pre>
        </section>

        <section id="set-webhook" class="docs-section card">
          <h2>2. 配置 Webhook</h2>
          <pre><code class="language-bash">curl -X POST 'http://localhost:3000/api/projects/proj_c226e32503e1/webhook' \
  -H 'x-merchant-wallet: TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj' \
  -H 'x-merchant-chain: tron' \
  -H 'Content-Type: application/json' \
  -d '{
    "url": "https://merchant.example.com/webhook/payment",
    "secret": "merchant_webhook_secret",
    "enabled": true
  }'</code></pre>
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
          <pre><code class="language-bash">curl -X POST 'http://localhost:3000/api/orders' \
  -H 'x-merchant-wallet: TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj' \
  -H 'x-merchant-chain: tron' \
  -H 'Content-Type: application/json' \
  -d '{
    "projectId": "proj_c226e32503e1",
    "merchantOrderNo": "MO-10001",
    "amount": "1.5",
    "token": "USDT",
    "tokenAddress": "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
    "redirect": "https://merchant.example.com/pay/success"
  }'</code></pre>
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
      "token": "USDT",
      "tokenAddress": "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
      "amount": "1500000",
      "serialNo": "MO-10001",
      "deadline": 1774123200,
      "contractAddress": "TTr9ivBw9GN1RjRkzRwBDxQyV3J6s15dzq"
    },
    "signature": "0x...",
    "paymentUrl": "http://localhost:5666/pay?..."
  }
}</code></pre>
        </section>

        <section id="create-fixed" class="docs-section card">
          <h2>4. 创建固定收款码</h2>
          <pre><code class="language-bash">curl -X POST 'http://localhost:3000/api/payment-links' \
  -H 'x-merchant-wallet: TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj' \
  -H 'x-merchant-chain: tron' \
  -H 'Content-Type: application/json' \
  -d '{
    "projectId": "proj_c226e32503e1",
    "name": "会员充值 10U",
    "amount": "10",
    "token": "USDT",
    "tokenAddress": "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
    "lang": "zh"
  }'</code></pre>
          <pre><code class="language-json">{
  "code": 0,
  "message": "ok",
  "data": {
    "paymentLinkId": "plink_8370756d4f72",
    "projectId": "proj_c226e32503e1",
    "name": "会员充值 10U",
    "amount": "10",
    "token": "USDT",
    "tokenAddress": "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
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
          <pre><code class="language-bash">curl 'http://localhost:3000/api/orders/ord_6f0ce0c7f662/status' \
  -H 'x-merchant-wallet: TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj' \
  -H 'x-merchant-chain: tron'</code></pre>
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
            <p><b>Q:</b> TRC20 支付为什么先授权？</p>
            <p><b>A:</b> 代币支付需要 allowance，授权后才可由合约扣款。</p>
            <p><b>Q:</b> 为什么金额显示异常大？</p>
            <p><b>A:</b> 前端需按 `tokenDecimals` 把最小单位转换成人类可读金额。</p>
          </div>
        </section>
      </article>
    </div>

    <footer class="docs-footer">
      <p>© {{ year }} Flash Payment · Merchant Developer Docs</p>
    </footer>
  </section>
</template>
