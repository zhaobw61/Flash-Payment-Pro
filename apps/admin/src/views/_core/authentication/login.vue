<script lang="ts" setup>
import { Button, Card, Form, Input, Typography } from 'ant-design-vue';
import { reactive } from 'vue';

import { useAuthStore } from '#/store';

const authStore = useAuthStore();
const form = reactive({
  username: '',
  password: '',
});

async function submit() {
  await authStore.authLogin(form);
}

defineOptions({ name: 'Login' });
</script>

<template>
  <div class="merchant-login-page">
    <Card :bordered="false" class="merchant-login-card">
      <Typography.Title :level="2">Flash Payment 管理控制台</Typography.Title>
      <Typography.Paragraph type="secondary">
        使用管理员账号密码登录，查看平台全局数据与运行状态。
      </Typography.Paragraph>

      <Form layout="vertical" :model="form" @finish="submit">
        <Form.Item
          label="管理员账号"
          name="username"
          :rules="[{ required: true, message: '请输入管理员账号' }]"
        >
          <Input v-model:value="form.username" placeholder="请输入账号" />
        </Form.Item>
        <Form.Item
          label="登录密码"
          name="password"
          :rules="[{ required: true, message: '请输入登录密码' }]"
        >
          <Input.Password v-model:value="form.password" placeholder="请输入密码" />
        </Form.Item>

        <Button
          block
          html-type="submit"
          size="large"
          type="primary"
          :loading="authStore.loginLoading"
        >
          登录管理端
        </Button>
      </Form>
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
