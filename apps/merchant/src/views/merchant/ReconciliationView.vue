<script setup>
import { message } from "ant-design-vue";
import { onMounted, reactive, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import QueryTableSection from "#/views/merchant/components/QueryTableSection.vue";

const loading = ref(false);
const projects = ref([]);
const rows = ref([]);

const filter = reactive({
  projectId: "",
  dateRange: [],
});

function dateStr(input) {
  if (!input) return "";
  if (typeof input === "string") return input;
  if (typeof input?.format === "function") return input.format("YYYY-MM-DD");
  return "";
}

async function loadProjects() {
  const resp = await merchantApi.listProjects({ page: 1, pageSize: 200 });
  projects.value = resp?.items || [];
}

async function loadDailySummary() {
  loading.value = true;
  try {
    const [dateFromRaw, dateToRaw] = filter.dateRange || [];
    const resp = await merchantApi.getDailyReconciliation({
      projectId: filter.projectId || undefined,
      dateFrom: dateStr(dateFromRaw) || undefined,
      dateTo: dateStr(dateToRaw) || undefined,
    });
    rows.value = resp?.items || [];
  } catch (error) {
    message.error(error?.message || "加载对账数据失败");
  } finally {
    loading.value = false;
  }
}

function resetFilters() {
  filter.projectId = "";
  filter.dateRange = [];
  loadDailySummary();
}

const columns = [
  { title: "日期", dataIndex: "date", key: "date", width: 140 },
  { title: "币种", dataIndex: "token", key: "token", width: 100 },
  { title: "订单数", dataIndex: "orderCount", key: "orderCount", width: 120 },
  { title: "待确认订单", dataIndex: "pendingOrderCount", key: "pendingOrderCount", width: 140 },
  { title: "已确认支付", dataIndex: "confirmedPaymentCount", key: "confirmedPaymentCount", width: 140 },
  { title: "实收金额", dataIndex: "grossAmount", key: "grossAmount", width: 140 },
  { title: "手续费", dataIndex: "feeAmount", key: "feeAmount", width: 140 },
];

onMounted(async () => {
  await loadProjects();
  await loadDailySummary();
});
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <section class="page-hero page-hero--dashboard">
        <h2 class="page-hero-title">对账中心</h2>
        <p class="page-hero-desc">按天查看订单、支付、手续费和待确认数据，方便财务核对与运营追踪。</p>
      </section>

      <QueryTableSection title="按日汇总">
        <template #query>
          <a-form-item label="项目">
            <a-select
              v-model:value="filter.projectId"
              allow-clear
              style="width: 280px"
              :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
            />
          </a-form-item>
          <a-form-item label="时间范围">
            <a-range-picker v-model:value="filter.dateRange" style="width: 280px" />
          </a-form-item>
        </template>
        <template #queryActions>
          <a-button type="primary" @click="loadDailySummary">查询</a-button>
          <a-button @click="resetFilters">重置</a-button>
        </template>

        <a-table :columns="columns" :data-source="rows" :loading="loading" row-key="date" :scroll="{ x: 980 }" />
      </QueryTableSection>
    </a-space>
  </div>
</template>
