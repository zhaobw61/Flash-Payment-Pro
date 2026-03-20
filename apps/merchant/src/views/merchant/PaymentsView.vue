<script setup>
import { message } from "ant-design-vue";
import { onMounted, reactive, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { fmtDate, fmtJson } from "#/utils/format";

const loading = ref(false);
const projects = ref([]);
const payments = ref([]);
const selected = ref(null);
const filter = reactive({
  projectId: "",
  status: "",
});

async function loadProjects() {
  const resp = await merchantApi.listProjects();
  projects.value = resp?.items || [];
}

async function loadPayments() {
  loading.value = true;
  try {
    const resp = await merchantApi.listPayments({
      projectId: filter.projectId || undefined,
      status: filter.status || undefined,
    });
    payments.value = resp?.items || [];
  } catch (error) {
    message.error(error?.message || "加载支付记录失败");
  } finally {
    loading.value = false;
  }
}

const columns = [
  { title: "支付ID", dataIndex: "paymentId", key: "paymentId", width: 220 },
  { title: "订单ID", dataIndex: "orderId", key: "orderId", width: 220 },
  { title: "项目ID", dataIndex: "projectId", key: "projectId", width: 180 },
  { title: "交易Hash", dataIndex: "txHash", key: "txHash", width: 320 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 100 },
  { title: "手续费", dataIndex: "fee", key: "fee", width: 100 },
  { title: "状态", dataIndex: "status", key: "status", width: 100 },
  { title: "确认时间", dataIndex: "confirmedAt", key: "confirmedAt", width: 180 },
  { title: "操作", key: "actions", width: 100 },
];

onMounted(async () => {
  await loadProjects();
  await loadPayments();
});
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <a-card title="支付记录" :bordered="false">
        <template #extra>
          <a-space>
            <a-select
              v-model:value="filter.projectId"
              allow-clear
              placeholder="按项目筛选"
              style="width: 260px"
              :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
            />
            <a-select
              v-model:value="filter.status"
              allow-clear
              placeholder="状态"
              style="width: 140px"
              :options="[
                { label: 'confirmed', value: 'confirmed' },
                { label: 'pending', value: 'pending' },
              ]"
            />
            <a-button @click="loadPayments">查询</a-button>
          </a-space>
        </template>

        <a-table :columns="columns" :data-source="payments" :loading="loading" row-key="paymentId" :scroll="{ x: 1640 }">
          <template #bodyCell="{ column, record }">
            <template v-if="['paymentId', 'orderId', 'projectId', 'txHash'].includes(column.key)">
              <span class="mono">{{ record[column.key] || "-" }}</span>
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="record.status === 'confirmed' ? 'green' : 'orange'">{{ record.status }}</a-tag>
            </template>
            <template v-else-if="column.key === 'confirmedAt'">
              {{ fmtDate(record.confirmedAt || record.createdAt) }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-button size="small" @click="selected = record">详情</a-button>
            </template>
          </template>
        </a-table>
      </a-card>

      <a-card v-if="selected" title="支付详情" :bordered="false">
        <pre class="json-block">{{ fmtJson(selected) }}</pre>
      </a-card>
    </a-space>
  </div>
</template>
