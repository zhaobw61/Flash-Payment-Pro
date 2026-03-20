<script setup>
import { message } from "ant-design-vue";
import { onMounted, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import StatCard from "#/views/merchant/components/StatCard.vue";
import { fmtDate } from "#/utils/format";

const loading = ref(false);
const stats = ref({
  projects: 0,
  activeProjects: 0,
  pendingOrders: 0,
  confirmedOrders: 0,
  payments: 0,
  paymentLinks: 0,
});
const listener = ref(null);

async function load() {
  loading.value = true;
  try {
    const [projectsResp, ordersResp, paymentsResp, linksResp, listenerResp] = await Promise.all([
      merchantApi.listProjects(),
      merchantApi.listOrders(),
      merchantApi.listPayments(),
      merchantApi.listPaymentLinks(),
      merchantApi.getListenerStatus().catch(() => null),
    ]);

    const projects = projectsResp?.items || [];
    const orders = ordersResp?.items || [];
    const payments = paymentsResp?.items || [];
    const links = linksResp?.items || [];

    stats.value = {
      projects: projects.length,
      activeProjects: projects.filter((x) => x.status === "active").length,
      pendingOrders: orders.filter((x) => x.status === "pending").length,
      confirmedOrders: orders.filter((x) => x.status === "confirmed").length,
      payments: payments.length,
      paymentLinks: links.length,
    };
    listener.value = listenerResp;
  } catch (error) {
    message.error(error?.message || "加载仪表盘失败");
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <a-row :gutter="[16, 16]">
        <a-col :xs="24" :sm="12" :lg="8">
          <StatCard title="项目总数" :value="stats.projects" />
        </a-col>
        <a-col :xs="24" :sm="12" :lg="8">
          <StatCard title="活跃项目" :value="stats.activeProjects" tone="ok" />
        </a-col>
        <a-col :xs="24" :sm="12" :lg="8">
          <StatCard title="固定收款码" :value="stats.paymentLinks" tone="warm" />
        </a-col>
        <a-col :xs="24" :sm="12" :lg="8">
          <StatCard title="待确认订单" :value="stats.pendingOrders" tone="warn" />
        </a-col>
        <a-col :xs="24" :sm="12" :lg="8">
          <StatCard title="已确认订单" :value="stats.confirmedOrders" tone="ok" />
        </a-col>
        <a-col :xs="24" :sm="12" :lg="8">
          <StatCard title="支付记录数" :value="stats.payments" />
        </a-col>
      </a-row>

      <a-card title="链上监听状态" :loading="loading">
        <a-descriptions bordered :column="2" size="small">
          <a-descriptions-item label="监听器状态">
            <a-tag :color="listener?.isRunning ? 'green' : 'red'">
              {{ listener?.isRunning ? "运行中" : "已停止" }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="网络">
            {{ listener?.network || "nile" }}
          </a-descriptions-item>
          <a-descriptions-item label="合约地址">
            <span class="mono">{{ listener?.contractAddress || "-" }}</span>
          </a-descriptions-item>
          <a-descriptions-item label="最近区块">
            {{ listener?.lastScannedBlock || "-" }}
          </a-descriptions-item>
          <a-descriptions-item label="最近批次时间">
            {{ fmtDate(listener?.lastBatchAt) }}
          </a-descriptions-item>
        </a-descriptions>
      </a-card>
    </a-space>
  </div>
</template>
