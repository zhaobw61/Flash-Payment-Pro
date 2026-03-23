<script setup>
import { message } from "ant-design-vue";
import { computed, onMounted, reactive, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import JsonDetailModal from "#/views/merchant/components/JsonDetailModal.vue";
import QueryTableSection from "#/views/merchant/components/QueryTableSection.vue";

const loading = ref(false);
const projects = ref([]);
const rows = ref([]);
const detailOpen = ref(false);
const currentDetail = ref(null);

const filter = reactive({
  projectId: "",
  dateRange: [],
});

const selectedProject = computed(() =>
  projects.value.find((item) => item.projectId === filter.projectId) || null,
);

const linkDisplay = computed(() => {
  if (selectedProject.value?.chain || selectedProject.value?.network) {
    return `${selectedProject.value?.chain || "-"} / ${selectedProject.value?.network || "-"}`;
  }
  const keySet = new Set(
    rows.value.map((item) => `${String(item?.chain || "-")}::${String(item?.network || "-")}`),
  );
  if (keySet.size === 0) return "- / -";
  if (keySet.size === 1) {
    const [single] = keySet;
    const [chain, network] = String(single).split("::");
    return `${chain || "-"} / ${network || "-"}`;
  }
  return "多链 / 多网络";
});

const summary = computed(() => {
  return rows.value.reduce(
    (acc, item) => {
      acc.orderCount += Number(item?.orderCount || 0);
      acc.pendingOrderCount += Number(item?.pendingOrderCount || 0);
      acc.confirmedPaymentCount += Number(item?.confirmedPaymentCount || 0);
      acc.grossAmount += Number(item?.grossAmount || 0);
      acc.feeAmount += Number(item?.feeAmount || 0);
      return acc;
    },
    {
      orderCount: 0,
      pendingOrderCount: 0,
      confirmedPaymentCount: 0,
      grossAmount: 0,
      feeAmount: 0,
    },
  );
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
  { title: "链", key: "chain", width: 90 },
  { title: "网络", key: "network", width: 110 },
  { title: "币种", dataIndex: "token", key: "token", width: 100 },
  { title: "订单数", dataIndex: "orderCount", key: "orderCount", width: 120 },
  { title: "待确认订单", dataIndex: "pendingOrderCount", key: "pendingOrderCount", width: 140 },
  { title: "已确认支付", dataIndex: "confirmedPaymentCount", key: "confirmedPaymentCount", width: 140 },
  { title: "实收金额", dataIndex: "grossAmount", key: "grossAmount", width: 140 },
  { title: "手续费", dataIndex: "feeAmount", key: "feeAmount", width: 140 },
  { title: "操作", key: "actions", width: 110 },
];

function openDetail(record) {
  currentDetail.value = buildReconciliationDetail(record);
  detailOpen.value = true;
}

function buildReconciliationDetail(record = {}) {
  return {
    date: record.date || "-",
    chain: record.chain || "-",
    network: record.network || "-",
    token: record.token || "-",
    decimals: record.decimals ?? "-",
    orderCount: record.orderCount ?? 0,
    pendingOrderCount: record.pendingOrderCount ?? 0,
    confirmedPaymentCount: record.confirmedPaymentCount ?? 0,
    grossAmount: record.grossAmount || "0",
    grossAmountSun: record.grossAmountSun || "0",
    feeAmount: record.feeAmount || "0",
    feeAmountSun: record.feeAmountSun || "0",
  };
}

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

        <a-row :gutter="[16, 16]" style="margin-bottom: 16px">
          <a-col :xs="24" :md="8">
            <a-card size="small">
              <div class="text-xs text-gray-500">订单总数</div>
              <div class="text-2xl font-semibold">{{ summary.orderCount }}</div>
            </a-card>
          </a-col>
          <a-col :xs="24" :md="8">
            <a-card size="small">
              <div class="text-xs text-gray-500">已确认支付</div>
              <div class="text-2xl font-semibold">{{ summary.confirmedPaymentCount }}</div>
            </a-card>
          </a-col>
          <a-col :xs="24" :md="8">
            <a-card size="small">
              <div class="text-xs text-gray-500">待确认订单</div>
              <div class="text-2xl font-semibold">{{ summary.pendingOrderCount }}</div>
            </a-card>
          </a-col>
        </a-row>

        <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
          <a-descriptions-item label="当前项目">
            {{ selectedProject?.name || filter.projectId || "全部项目" }}
          </a-descriptions-item>
          <a-descriptions-item label="链路">{{ linkDisplay }}</a-descriptions-item>
          <a-descriptions-item label="实收金额合计">{{ summary.grossAmount }}</a-descriptions-item>
          <a-descriptions-item label="手续费合计">{{ summary.feeAmount }}</a-descriptions-item>
        </a-descriptions>

        <a-table
          :columns="columns"
          :data-source="rows"
          :loading="loading"
          row-key="(record) => `${record.date}-${record.chain || ''}-${record.network || ''}-${record.token}`"
          :scroll="{ x: 1160 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'chain'">
              <a-tag color="blue">{{ String(record?.chain || '-').toUpperCase() }}</a-tag>
            </template>
            <template v-else-if="column.key === 'network'">
              <a-tag color="purple">{{ String(record?.network || '-').toUpperCase() }}</a-tag>
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-button size="small" @click="openDetail(record)">详情</a-button>
            </template>
          </template>
        </a-table>
      </QueryTableSection>
    </a-space>
    <JsonDetailModal v-model:open="detailOpen" title="对账明细" :value="currentDetail" />
  </div>
</template>
