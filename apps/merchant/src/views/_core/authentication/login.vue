<script lang="ts" setup>
import { Alert, Button, Card, Typography } from 'ant-design-vue';
import { computed } from 'vue';

import { useAuthStore } from '#/store';

const authStore = useAuthStore();
const walletAddress = computed(() => localStorage.getItem('flash_merchant_wallet') || '');

defineOptions({ name: 'Login' });
</script>

<template>
  <div class="merchant-login-page">
    <Card :bordered="false" class="merchant-login-card">
      <Typography.Title :level="2">Flash Payment 商户平台</Typography.Title>
      <Typography.Paragraph type="secondary">
        使用 TronLink 钱包授权签名后自动注册并登录商户后台。
      </Typography.Paragraph>

      <Alert
        v-if="walletAddress"
        :message="`上次登录钱包: ${walletAddress}`"
        show-icon
        style="margin-bottom: 16px"
        type="info"
      />

      <Button block size="large" type="primary" @click="authStore.authLogin({})">
        钱包授权登录
      </Button>
    </Card>
  </div>
</template>

<style scoped>
.merchant-login-page {
  min-height: 100%;
  display: grid;
  place-items: center;
  padding: 24px;
}

.merchant-login-card {
  width: min(520px, 100%);
  border-radius: 16px;
}
</style>
