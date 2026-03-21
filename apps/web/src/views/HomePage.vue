<script setup>
import { onMounted, ref } from "vue";
import { RouterLink } from "vue-router";

const ready = ref(false);

const oldFlow = [
  "选择币种",
  "选择网络",
  "复制地址",
  "打开钱包",
  "确认网络",
  "输入金额",
  "粘贴地址",
  "签名授权",
  "等待入账",
];

const newFlow = [
  { step: "01", title: "点击支付", desc: "唤起支付页" },
  { step: "02", title: "确认支付信息", desc: "一键签名授权" },
  { step: "03", title: "支付完成", desc: "商户自动收款" },
];

const benefitCards = [
  { title: "极致丝滑", desc: "仅需 2 步操作，5 秒可完成支付，无与伦比的支付体验。" },
  { title: "商户主导", desc: "资产由用户钱包直达商户，全链上行为，资金无第三方托管。" },
  { title: "快速集成", desc: "标准接口接入 TRX/TRC20，帮助平台快速拥有链上收款能力。" },
];

onMounted(() => {
  ready.value = true;
});
</script>

<template>
  <section class="home-v2 home-v2-wide" :class="ready ? 'is-ready' : ''">
    <div class="home-v2-bg">
      <span class="bg-grid" />
      <span class="bg-glow bg-glow-a" />
      <span class="bg-glow bg-glow-b" />
    </div>

    <section id="overview" class="hero-v3">
      <div class="hero-v3-copy">
        <p class="hero-tag">Flash Payment · Merchant Gateway</p>
        <h1 class="hero-title-v2">
          <span class="hero-line" style="transition-delay: 80ms">链上支付的</span>
          <span class="hero-line" style="transition-delay: 210ms">未来形态</span>
        </h1>
        <p class="hero-desc hero-desc-tight">
          为商户提供更顺滑的链上支付体验。
          从支付页、TRC20 授权到订单回调，把复杂收款流程压缩成一条标准路径。
        </p>
        <div class="hero-actions hero-actions-hero">
          <RouterLink class="hero-btn hero-btn-primary" to="/docs-center#quickstart">开始商户接入</RouterLink>
          <RouterLink class="hero-btn" to="/docs-center">查看开发文档</RouterLink>
        </div>
      </div>

      <div class="hero-v3-stage" aria-hidden="true">
        <div class="stage-orbit stage-orbit-a" />
        <div class="stage-orbit stage-orbit-b" />
        <div class="stage-beam" />

        <article class="stage-card stage-card-primary">
          <p>FLASHPAY ENGINE</p>
          <strong>Intent-based Payment</strong>
          <span>用户确认支付，商户获得确定结果。</span>
        </article>

        <article class="stage-card stage-card-floating stage-card-top">
          <b>5s</b>
          <span>典型支付路径压缩</span>
        </article>

        <article class="stage-card stage-card-floating stage-card-bottom">
          <b>Webhook</b>
          <span>商户系统自动入账通知</span>
        </article>
      </div>
    </section>

    <section id="why" class="home-section-space-lg">
      <div class="section-v2-head section-v2-head-inline">
        <p>WHY FLASH PAYMENT</p>
        <h2>难道 Web3 支付必须复杂难用吗？</h2>
      </div>
      <p class="compare-subtitle">
        传统链上收款流程步骤多、操作分散，用户流失高。我们把关键路径压缩到更短，让支付与入账更可靠。
      </p>

      <div class="compare-grid">
        <article class="compare-card compare-card-old">
          <h3>传统地址转账路径</h3>
          <div class="old-flow-grid">
            <span v-for="(item, idx) in oldFlow" :key="item">{{ String(idx + 1).padStart(2, "0") }} {{ item }}</span>
          </div>
          <p class="compare-metric old">300s+</p>
        </article>

        <article class="compare-card compare-card-new">
          <h3>Flash Payment</h3>
          <div class="new-flow-list">
            <div v-for="item in newFlow" :key="item.step" class="new-flow-item">
              <span class="dot">{{ item.step }}</span>
              <div>
                <strong>{{ item.title }}</strong>
                <p>{{ item.desc }}</p>
              </div>
            </div>
          </div>
          <p class="compare-metric good">5s</p>
        </article>
      </div>
    </section>

    <section id="docs-menu" class="growth-grid home-section-space-lg">
      <article class="growth-left">
        <h2>
          入金成功率，
          <br />
          <span>决定了业务的生死</span>
        </h2>
        <p>
          在交易所、游戏和金融平台的充值场景中，每减少一次支付操作成本，入金比例都会显著提升。
          Flash Payment 帮助商户以更低接入成本获得更高支付转化。
        </p>
        <p class="growth-number">+700%</p>
      </article>

      <div class="growth-right">
        <article v-for="item in benefitCards" :key="item.title" class="benefit-item">
          <h3>{{ item.title }}</h3>
          <p>{{ item.desc }}</p>
        </article>
      </div>
    </section>

    <footer id="about" class="home-footer">
      <div class="footer-brand">
        <span class="brand-check" />
        <span>FLASHPAY</span>
        <em>PRO</em>
      </div>
      <p>© 2026 FLASHPAY.COM ALL RIGHTS RESERVED.</p>
      <div class="footer-links">
        <a href="/docs-center" target="_self">DOCS</a>
        <a href="/docs-center#faq" target="_self">HELP</a>
        <a href="/docs-center#quickstart" target="_self">START</a>
      </div>
    </footer>
  </section>
</template>
