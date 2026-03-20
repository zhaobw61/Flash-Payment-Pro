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
      <Typography.Title :level="2">Flash Payment 商户工作台</Typography.Title>
      <Typography.Paragraph type="secondary">
        连接商户钱包并完成签名校验后，即可进入收款与订单管理控制台。
      </Typography.Paragraph>

      <Alert
        v-if="walletAddress"
        :message="`最近使用钱包：${walletAddress}`"
        show-icon
        style="margin-bottom: 16px"
        type="info"
      />

      <Button block size="large" type="primary" @click="authStore.authLogin({})">
        连接钱包并登录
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
