<script setup lang="ts">
import { FloatButton, Drawer } from 'ant-design-vue';
import { onMounted, reactive, ref } from 'vue';
import { merchantApi } from '#/api/core/merchant';

const open = ref(false);
const loading = ref(false);
const support = reactive({
  supportEmail: '',
  supportTelegram: '',
});

async function loadSupport() {
  loading.value = true;
  try {
    const resp = await merchantApi.getSystemSupport();
    support.supportEmail = resp?.supportEmail || '';
    support.supportTelegram = resp?.supportTelegram || '';
  } finally {
    loading.value = false;
  }
}

onMounted(loadSupport);
</script>

<template>
  <FloatButton tooltip="联系平台" description="客服" @click="open = true" />
  <Drawer v-model:open="open" title="联系 FlashPay 平台" placement="right" width="360">
    <a-spin :spinning="loading">
      <a-space direction="vertical" size="middle" style="width: 100%">
        <a-card size="small" title="平台支持邮箱">
          <a-typography-text copyable>{{ support.supportEmail || '暂未配置' }}</a-typography-text>
        </a-card>
        <a-card size="small" title="平台 Telegram">
          <a-typography-text copyable>{{ support.supportTelegram || '暂未配置' }}</a-typography-text>
        </a-card>
      </a-space>
    </a-spin>
  </Drawer>
</template>
