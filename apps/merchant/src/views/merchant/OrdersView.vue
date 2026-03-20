<script setup>
import { message } from "ant-design-vue";
import { onMounted, reactive, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { fmtDate, fmtJson } from "#/utils/format";

const loading = ref(false);
const creating = ref(false);
const projects = ref([]);
const orders = ref([]);
const createdOrder = ref(null);
const filter = reactive({
  projectId: "",
});
const createForm = reactive({
  projectId: "",
  merchantOrderNo: `MO-${Date.now()}`,
  amount: "0.01",
  token: "TRX",
});

async function loadProjects() {
  const resp = await merchantApi.listProjects();
  projects.value = (resp?.items || []).filter((x) => x.status === "active");
  if (!createForm.projectId && projects.value[0]?.projectId) createForm.projectId = projects.value[0].projectId;
}

async function loadOrders() {
  loading.value = true;
  try {
    const resp = await merchantApi.listOrders({
      projectId: filter.projectId || undefined,
    });
    orders.value = resp?.items || [];
  } finally {
    loading.value = false;
  }
}

async function createOrder() {
  if (!createForm.projectId) {
    message.warning("请先选择项目");
    return;
  }

  creating.value = true;
  try {
    const resp = await merchantApi.createOrder({
      projectId: createForm.projectId,
      merchantOrderNo: createForm.merchantOrderNo.trim(),
      amount: createForm.amount,
      token: createForm.token,
    });
    createdOrder.value = resp;
    message.success("订单创建成功");
    createForm.merchantOrderNo = `MO-${Date.now()}`;
    await loadOrders();
  } catch (error) {
    message.error(error?.message || "订单创建失败");
  } finally {
    creating.value = false;
  }
}

async function refreshStatus(orderId) {
  try {
    const status = await merchantApi.getOrderStatus(orderId);
    message.info(`订单 ${orderId} 当前状态: ${status.status}`);
    await loadOrders();
  } catch (error) {
    message.error(error?.message || "查询状态失败");
  }
}

const columns = [
  { title: "订单ID", dataIndex: "orderId", key: "orderId", width: 240 },
  { title: "项目ID", dataIndex: "projectId", key: "projectId", width: 220 },
  { title: "商户单号", dataIndex: "merchantOrderNo", key: "merchantOrderNo", width: 220 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 120 },
  { title: "币种", dataIndex: "token", key: "token", width: 100 },
  { title: "状态", dataIndex: "status", key: "status", width: 110 },
  { title: "创建时间", dataIndex: "createdAt", key: "createdAt", width: 180 },
  { title: "操作", key: "actions", width: 120 },
];

onMounted(async () => {
  await loadProjects();
  await loadOrders();
});
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <a-card title="创建按单支付订单" :bordered="false">
        <a-form layout="inline">
          <a-form-item label="项目" required>
            <a-select
              v-model:value="createForm.projectId"
              style="width: 260px"
              :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
            />
          </a-form-item>
          <a-form-item label="商户单号" required>
            <a-input v-model:value="createForm.merchantOrderNo" style="width: 220px" />
          </a-form-item>
          <a-form-item label="金额" required>
            <a-input v-model:value="createForm.amount" style="width: 120px" />
          </a-form-item>
          <a-form-item label="币种">
            <a-input v-model:value="createForm.token" style="width: 100px" />
          </a-form-item>
          <a-form-item>
            <a-button type="primary" :loading="creating" @click="createOrder">创建订单</a-button>
          </a-form-item>
        </a-form>

        <a-alert
          v-if="createdOrder?.paymentUrl"
          type="success"
          show-icon
          style="margin-top: 16px"
          message="订单创建成功，已生成一次性支付链接"
          :description="createdOrder.paymentUrl"
        />
      </a-card>

      <a-card title="订单列表" :bordered="false">
        <template #extra>
          <a-space>
            <a-select
              v-model:value="filter.projectId"
              allow-clear
              placeholder="按项目筛选"
              style="width: 280px"
              :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
            />
            <a-button @click="loadOrders">查询</a-button>
          </a-space>
        </template>

        <a-table :columns="columns" :data-source="orders" :loading="loading" row-key="orderId" :scroll="{ x: 1480 }">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'orderId' || column.key === 'projectId' || column.key === 'merchantOrderNo'">
              <span class="mono">{{ record[column.key] }}</span>
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="record.status === 'confirmed' ? 'green' : 'orange'">{{ record.status }}</a-tag>
            </template>
            <template v-else-if="column.key === 'createdAt'">
              {{ fmtDate(record.createdAt) }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-button size="small" @click="refreshStatus(record.orderId)">刷新状态</a-button>
            </template>
          </template>
        </a-table>
      </a-card>

      <a-card v-if="createdOrder" title="最近创建订单详情" :bordered="false">
        <pre class="json-block">{{ fmtJson(createdOrder) }}</pre>
      </a-card>
    </a-space>
  </div>
</template>
