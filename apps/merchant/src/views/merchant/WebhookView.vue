<script setup>
import { message } from "ant-design-vue";
import { onMounted, reactive, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { fmtDate, fmtJson } from "#/utils/format";
import CopyTextValue from "#/views/merchant/components/CopyTextValue.vue";
import JsonDetailModal from "#/views/merchant/components/JsonDetailModal.vue";

const projects = ref([]);
const deliveries = ref([]);
const loading = ref(false);
const saving = ref(false);
const detailOpen = ref(false);
const currentDetail = ref(null);
const selectedProjectId = ref("");
const currentConfig = ref(null);
const form = reactive({
  url: "",
  secret: "",
  enabled: true,
});

async function loadProjects() {
  const resp = await merchantApi.listProjects();
  projects.value = (resp?.items || []).filter((x) => x.status === "active");
  if (!selectedProjectId.value && projects.value[0]?.projectId) {
    selectedProjectId.value = projects.value[0].projectId;
  }
}

async function loadWebhookData() {
  if (!selectedProjectId.value) return;
  loading.value = true;
  try {
    const [configResp, deliveriesResp] = await Promise.all([
      merchantApi.getWebhook(selectedProjectId.value).catch(() => null),
      merchantApi.listDeliveries(selectedProjectId.value).catch(() => ({ items: [] })),
    ]);

    currentConfig.value = configResp;
    deliveries.value = deliveriesResp?.items || [];

    if (configResp) {
      form.url = configResp.url || "";
      form.secret = "";
      form.enabled = configResp.enabled !== false;
    } else {
      form.url = "";
      form.secret = "";
      form.enabled = true;
    }
  } finally {
    loading.value = false;
  }
}

async function saveConfig() {
  if (!selectedProjectId.value) {
    message.warning("请先选择项目");
    return;
  }
  if (!form.url.trim()) {
    message.warning("Webhook URL 必填");
    return;
  }
  saving.value = true;
  try {
    await merchantApi.upsertWebhook(
      selectedProjectId.value,
      {
        url: form.url.trim(),
        secret: form.secret || undefined,
        enabled: form.enabled,
      },
    );
    message.success("Webhook 配置已保存");
    await loadWebhookData();
  } catch (error) {
    message.error(error?.message || "保存失败");
  } finally {
    saving.value = false;
  }
}

async function retryDelivery(deliveryId) {
  if (!selectedProjectId.value) return;
  try {
    await merchantApi.retryDelivery(selectedProjectId.value, deliveryId);
    message.success("重试投递已触发");
    await loadWebhookData();
  } catch (error) {
    message.error(error?.message || "重试失败");
  }
}

const columns = [
  { title: "deliveryId", dataIndex: "deliveryId", key: "deliveryId", width: 220 },
  { title: "eventType", dataIndex: "eventType", key: "eventType", width: 150 },
  { title: "status", dataIndex: "status", key: "status", width: 120 },
  { title: "attempt", dataIndex: "attempt", key: "attempt", width: 90 },
  { title: "responseCode", dataIndex: "responseCode", key: "responseCode", width: 120 },
  { title: "errorMessage", dataIndex: "errorMessage", key: "errorMessage", width: 280 },
  { title: "createdAt", dataIndex: "createdAt", key: "createdAt", width: 180 },
  { title: "操作", key: "actions", width: 180 },
];

function openDetail(record) {
  currentDetail.value = record;
  detailOpen.value = true;
}

onMounted(async () => {
  await loadProjects();
  await loadWebhookData();
});
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <section class="page-hero page-hero--webhook">
        <h2 class="page-hero-title">Webhook 交付中心</h2>
        <p class="page-hero-desc">管理回调配置与投递生命周期，保障通知可验签、可追踪、可重试。</p>
      </section>

      <a-card title="Webhook 配置" :loading="loading" :bordered="false">
        <a-form layout="vertical">
          <a-row :gutter="[16, 0]">
            <a-col :xs="24" :lg="8">
              <a-form-item label="项目">
                <a-select
                  v-model:value="selectedProjectId"
                  :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
                  @change="loadWebhookData"
                />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :lg="16">
              <a-form-item label="回调 URL" required>
                <a-input v-model:value="form.url" placeholder="https://your-domain.com/webhook" />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :lg="8">
              <a-form-item label="签名密钥 (留空表示不修改)">
                <a-input-password v-model:value="form.secret" />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :lg="8">
              <a-form-item label="启用状态">
                <a-switch v-model:checked="form.enabled" checked-children="启用" un-checked-children="禁用" />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :lg="8" class="form-action-end">
              <a-button type="primary" :loading="saving" @click="saveConfig">保存配置</a-button>
            </a-col>
          </a-row>
        </a-form>

        <a-divider />
        <a-typography-title :level="5">当前配置（服务端脱敏）</a-typography-title>
        <pre class="json-block">{{ fmtJson(currentConfig) }}</pre>
      </a-card>

      <a-card title="投递记录" :loading="loading" :bordered="false">
        <a-table :columns="columns" :data-source="deliveries" row-key="deliveryId" :scroll="{ x: 1560 }">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'deliveryId'">
              <CopyTextValue :value="record.deliveryId" />
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="record.status === 'success' ? 'green' : 'red'">{{ record.status }}</a-tag>
            </template>
            <template v-else-if="column.key === 'createdAt'">
              {{ fmtDate(record.createdAt) }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-dropdown trigger="click">
                <a-button size="small">操作</a-button>
                <template #overlay>
                  <a-menu>
                    <a-menu-item key="detail" @click="openDetail(record)">详情</a-menu-item>
                    <a-menu-item key="retry" @click="retryDelivery(record.deliveryId)">重试</a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </template>
          </template>
        </a-table>
      </a-card>
    </a-space>
    <JsonDetailModal v-model:open="detailOpen" title="Webhook 投递详情" :value="currentDetail" />
  </div>
</template>
