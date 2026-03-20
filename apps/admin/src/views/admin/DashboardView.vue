<script setup lang="ts">
import { onMounted, reactive } from 'vue';
import { adminApi } from '#/api';
import StatCard from './components/StatCard.vue';

const loading = reactive({ value: false });
const data = reactive({
  merchantTotal: 0,
  projectTotal: 0,
  orderTotal: 0,
  paymentTotal: 0,
  pendingOrderTotal: 0,
  withdrawalTotal: 0,
  scanner: null as null | Record<string, any>,
});

async function fetchOverview() {
  loading.value = true;
  try {
    const result = await adminApi.getDashboardOverview();
    Object.assign(data, result || {});
  } finally {
    loading.value = false;
  }
}

onMounted(fetchOverview);
</script>

<template>
  <div class="merchant-page">
    <a-card :bordered="false">
      <template #title>平台运营总览</template>
      <a-space direction="vertical" style="width: 100%" :size="16">
        <a-row :gutter="[16, 16]">
          <a-col :xs="24" :sm="12" :lg="8">
            <StatCard title="商户总数" :value="data.merchantTotal" />
          </a-col>
          <a-col :xs="24" :sm="12" :lg="8">
            <StatCard title="项目总数" :value="data.projectTotal" tone="success" />
          </a-col>
          <a-col :xs="24" :sm="12" :lg="8">
            <StatCard title="订单总数" :value="data.orderTotal" />
          </a-col>
          <a-col :xs="24" :sm="12" :lg="8">
            <StatCard title="支付记录" :value="data.paymentTotal" tone="success" />
          </a-col>
          <a-col :xs="24" :sm="12" :lg="8">
            <StatCard title="待确认订单" :value="data.pendingOrderTotal" tone="danger" />
          </a-col>
          <a-col :xs="24" :sm="12" :lg="8">
            <StatCard title="提现记录" :value="data.withdrawalTotal" />
          </a-col>
        </a-row>

        <a-descriptions bordered size="small" :column="2" title="扫块状态">
          <a-descriptions-item label="状态">
            <a-tag :color="data.scanner?.status === 'success' ? 'green' : 'orange'">
              {{ data.scanner?.status || '-' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="合约">{{ data.scanner?.contractAddress || '-' }}</a-descriptions-item>
          <a-descriptions-item label="区块范围">
            {{ data.scanner ? `${data.scanner.fromBlock} ~ ${data.scanner.toBlock}` : '-' }}
          </a-descriptions-item>
          <a-descriptions-item label="最新确认区块">{{ data.scanner?.latestConfirmedBlock || '-' }}</a-descriptions-item>
          <a-descriptions-item label="最近完成时间">{{ data.scanner?.endedAt || '-' }}</a-descriptions-item>
        </a-descriptions>
      </a-space>
    </a-card>
  </div>
</template>
