<script setup>
import { message } from "ant-design-vue";
import { computed, onMounted, reactive, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { fmtDate } from "#/utils/format";
import AddressToggleValue from "#/views/merchant/components/AddressToggleValue.vue";
import CopyTextValue from "#/views/merchant/components/CopyTextValue.vue";
import JsonDetailModal from "#/views/merchant/components/JsonDetailModal.vue";
import QueryTableSection from "#/views/merchant/components/QueryTableSection.vue";

const loading = ref(false);
const projects = ref([]);
const payments = ref([]);
const tokenOptions = ref([]);
const selected = ref(null);
const detailOpen = ref(false);
const paymentPagination = reactive({
  current: 1,
  pageSize: 10,
  total: 0,
  showSizeChanger: true,
  showTotal: (total) => `共 ${total} 条`,
});
const filter = reactive({
  projectId: "",
  status: "",
  txHash: "",
  token: "",
  payer: "",
  merchantOrderNo: "",
  dateRange: [],
});

async function loadProjects() {
  const resp = await merchantApi.listProjects({ page: 1, pageSize: 200 });
  projects.value = resp?.items || [];
}

async function loadTokenOptions() {
  const resp = await merchantApi.getSystemTokens();
  tokenOptions.value = resp?.items || [];
}

function dateStr(input) {
  if (!input) return "";
  if (typeof input === "string") return input;
  if (typeof input?.format === "function") return input.format("YYYY-MM-DD");
  return "";
}

async function loadPayments(params = {}) {
  loading.value = true;
  try {
    const [dateFromRaw, dateToRaw] = filter.dateRange || [];
    const resp = await merchantApi.listPayments({
      projectId: filter.projectId || undefined,
      status: filter.status || undefined,
      txHash: filter.txHash || undefined,
      token: filter.token || undefined,
      payer: filter.payer || undefined,
      merchantOrderNo: filter.merchantOrderNo || undefined,
      dateFrom: dateStr(dateFromRaw) || undefined,
      dateTo: dateStr(dateToRaw) || undefined,
      page: params.page ?? paymentPagination.current,
      pageSize: params.pageSize ?? paymentPagination.pageSize,
    });
    payments.value = resp?.items || [];
    paymentPagination.current = Number(resp?.page || 1);
    paymentPagination.pageSize = Number(resp?.pageSize || paymentPagination.pageSize);
    paymentPagination.total = Number(resp?.total || 0);
  } catch (error) {
    message.error(error?.message || "加载支付记录失败");
  } finally {
    loading.value = false;
  }
}

function openDetail(record) {
  selected.value = record;
  detailOpen.value = true;
}

function resetFilters() {
  filter.projectId = "";
  filter.status = "";
  filter.txHash = "";
  filter.token = "";
  filter.payer = "";
  filter.merchantOrderNo = "";
  filter.dateRange = [];
  loadPayments({ page: 1 });
}

function handleTableChange(pagination) {
  loadPayments({
    page: pagination.current,
    pageSize: pagination.pageSize,
  });
}

function formatUnits(raw, decimals) {
  const text = String(raw ?? "").trim();
  if (!/^\d+$/.test(text)) return text || "-";
  const unit = Math.max(0, Number(decimals ?? 6));
  if (unit === 0) return text;
  const digits = text.padStart(unit + 1, "0");
  const intPart = digits.slice(0, -unit).replace(/^0+(?=\d)/, "");
  const fracPart = digits.slice(-unit).replace(/0+$/, "");
  return fracPart ? `${intPart}.${fracPart}` : intPart;
}

const nativeToken = computed(() => tokenOptions.value.find((item) => item.isNative) || null);
const tokenByCode = computed(() => {
  const map = new Map();
  tokenOptions.value.forEach((item) => {
    map.set(String(item.code || "").toUpperCase(), item);
  });
  return map;
});
const tokenByAddress = computed(() => {
  const map = new Map();
  tokenOptions.value.forEach((item) => {
    const address = String(item.contractAddress || "").trim().toLowerCase();
    if (address) map.set(address, item);
  });
  return map;
});

function normalizeTokenValue(value) {
  return String(value || "").trim();
}

function inferToken(record = {}) {
  const tokenRaw = normalizeTokenValue(record.token);
  const tokenUpper = tokenRaw.toUpperCase();
  const tokenLower = tokenRaw.toLowerCase();
  if (
    !tokenRaw
    || tokenUpper === "TRX"
    || tokenLower === "0x0000000000000000000000000000000000000000"
    || tokenLower === "410000000000000000000000000000000000000000"
  ) {
    return tokenByCode.value.get("TRX") || nativeToken.value || { code: "TRX", decimals: 6 };
  }

  const codeHit = tokenByCode.value.get(tokenUpper);
  if (codeHit) return codeHit;

  const addrHit = tokenByAddress.value.get(tokenRaw.toLowerCase());
  if (addrHit) return addrHit;

  return {
    code: tokenRaw.length > 16 ? `${tokenRaw.slice(0, 6)}...${tokenRaw.slice(-4)}` : tokenRaw,
    decimals: 6,
  };
}

function formatTokenAmount(record, field) {
  const token = inferToken(record);
  const value = String(record?.[field] ?? "").trim();
  if (!value) return "-";
  return `${formatUnits(value, token.decimals)} ${token.code}`;
}

const columns = [
  { title: "支付ID", dataIndex: "paymentId", key: "paymentId", width: 220 },
  { title: "订单ID", dataIndex: "orderId", key: "orderId", width: 220 },
  { title: "商户订单号", dataIndex: "merchantOrderNo", key: "merchantOrderNo", width: 220 },
  { title: "项目ID", dataIndex: "projectId", key: "projectId", width: 180 },
  { title: "链", dataIndex: "chain", key: "chain", width: 90 },
  { title: "网络", dataIndex: "network", key: "network", width: 110 },
  { title: "付款地址", dataIndex: "payer", key: "payer", width: 220 },
  { title: "交易Hash", dataIndex: "txHash", key: "txHash", width: 320 },
  { title: "币种", dataIndex: "token", key: "token", width: 120 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 160 },
  { title: "手续费", dataIndex: "fee", key: "fee", width: 160 },
  { title: "状态", dataIndex: "status", key: "status", width: 100 },
  { title: "确认时间", dataIndex: "confirmedAt", key: "confirmedAt", width: 180 },
  { title: "操作", key: "actions", width: 120 },
];

onMounted(async () => {
  await Promise.all([loadProjects(), loadTokenOptions()]);
  await loadPayments();
});
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <section class="page-hero page-hero--payments">
        <h2 class="page-hero-title">支付清结算视图</h2>
        <p class="page-hero-desc">沉淀链上支付明细，支持按项目与状态筛选，便于财务核账与审计复盘。</p>
      </section>

      <QueryTableSection title="支付记录">
        <template #query>
          <a-form-item label="项目">
            <a-select
              v-model:value="filter.projectId"
              allow-clear
              placeholder="按项目筛选"
              style="width: 260px"
              :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
            />
          </a-form-item>
          <a-form-item label="状态">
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
          </a-form-item>
          <a-form-item label="交易哈希">
            <a-input
              v-model:value="filter.txHash"
              allow-clear
              placeholder="按 txHash 精确筛选"
              style="width: 280px"
            />
          </a-form-item>
          <a-form-item label="商户订单号">
            <a-input
              v-model:value="filter.merchantOrderNo"
              allow-clear
              placeholder="按商户订单号筛选"
              style="width: 220px"
            />
          </a-form-item>
          <a-form-item label="付款地址">
            <a-input
              v-model:value="filter.payer"
              allow-clear
              placeholder="按付款地址筛选"
              style="width: 240px"
            />
          </a-form-item>
          <a-form-item label="币种">
            <a-select
              v-model:value="filter.token"
              allow-clear
              placeholder="币种"
              style="width: 140px"
              :options="tokenOptions.map((item) => ({ label: item.code, value: item.code }))"
            />
          </a-form-item>
          <a-form-item label="时间范围">
            <a-range-picker v-model:value="filter.dateRange" style="width: 280px" />
          </a-form-item>
        </template>
        <template #queryActions>
          <a-button type="primary" @click="loadPayments({ page: 1 })">查询</a-button>
          <a-button @click="resetFilters">重置</a-button>
        </template>

        <a-table
          :columns="columns"
          :data-source="payments"
          :loading="loading"
          row-key="paymentId"
          :scroll="{ x: 2040 }"
          :pagination="paymentPagination"
          @change="handleTableChange"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="['paymentId', 'orderId', 'merchantOrderNo', 'projectId', 'txHash'].includes(column.key)">
              <CopyTextValue :value="record[column.key] || '-'" :short="column.key !== 'merchantOrderNo'" />
            </template>
            <template v-else-if="column.key === 'chain'">
              <a-tag color="blue">{{ String(record.chain || '-').toUpperCase() }}</a-tag>
            </template>
            <template v-else-if="column.key === 'network'">
              <a-tag color="purple">{{ String(record.network || '-').toUpperCase() }}</a-tag>
            </template>
            <template v-else-if="column.key === 'payer'">
              <AddressToggleValue :value="record.payer || ''" short />
            </template>
            <template v-else-if="column.key === 'token'">
              {{ inferToken(record).code }}
            </template>
            <template v-else-if="column.key === 'amount'">
              {{ formatTokenAmount(record, "amount") }}
            </template>
            <template v-else-if="column.key === 'fee'">
              {{ formatTokenAmount(record, "fee") }}
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="record.status === 'confirmed' ? 'green' : 'orange'">{{ record.status }}</a-tag>
            </template>
            <template v-else-if="column.key === 'confirmedAt'">
              {{ fmtDate(record.confirmedAt || record.createdAt) }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-button size="small" @click="openDetail(record)">详情</a-button>
            </template>
          </template>
        </a-table>
      </QueryTableSection>
    </a-space>

    <JsonDetailModal v-model:open="detailOpen" title="支付详情" :value="selected" />
  </div>
</template>
