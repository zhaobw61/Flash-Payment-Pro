<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { message } from 'ant-design-vue';
import { adminApi } from '#/api';
import QueryTableSection from './components/QueryTableSection.vue';

const loading = ref(false);
const saving = ref(false);
const form = reactive({
  supportEmail: '',
  supportTelegram: '',
  updatedAt: '',
  updatedBy: '',
});

async function loadSettings() {
  loading.value = true;
  try {
    const resp: any = await adminApi.getPlatformSupport();
    form.supportEmail = resp?.supportEmail || '';
    form.supportTelegram = resp?.supportTelegram || '';
    form.updatedAt = resp?.updatedAt || '';
    form.updatedBy = resp?.updatedBy || '';
  } finally {
    loading.value = false;
  }
}

async function saveSettings() {
  saving.value = true;
  try {
    const resp: any = await adminApi.updatePlatformSupport({
      supportEmail: form.supportEmail,
      supportTelegram: form.supportTelegram,
    });
    form.updatedAt = resp?.updatedAt || '';
    form.updatedBy = resp?.updatedBy || '';
    message.success('平台联系方式已保存');
  } catch (error: any) {
    message.error(error?.message || '保存失败');
  } finally {
    saving.value = false;
  }
}

onMounted(loadSettings);
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection title="平台联系方式">
      <template #query>
        <a-alert
          type="info"
          show-icon
          message="这里配置的平台联系方式会在商户端和 Web 端右下角浮动入口中统一展示，支付页也会一起展示。"
        />
      </template>
      <a-card :loading="loading" :bordered="false">
        <a-form layout="vertical">
          <a-row :gutter="[16, 0]">
            <a-col :xs="24" :md="12">
              <a-form-item label="平台支持邮箱">
                <a-input v-model:value="form.supportEmail" placeholder="例如 support@flashpay.com" />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :md="12">
              <a-form-item label="平台支持 Telegram">
                <a-input v-model:value="form.supportTelegram" placeholder="例如 @flashpay_official" />
              </a-form-item>
            </a-col>
          </a-row>
          <a-space>
            <a-button type="primary" :loading="saving" @click="saveSettings">保存</a-button>
            <a-button @click="loadSettings">刷新</a-button>
          </a-space>
          <div style="margin-top: 16px; color: #64748b; font-size: 12px">
            最近更新：{{ form.updatedAt || '-' }} / {{ form.updatedBy || '-' }}
          </div>
        </a-form>
      </a-card>
    </QueryTableSection>
  </div>
</template>
