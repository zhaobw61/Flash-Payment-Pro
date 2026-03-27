<script setup>
import { message } from "ant-design-vue";
import { computed, onMounted, reactive, ref, watch } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { fmtDate } from "#/utils/format";
import CopyTextValue from "#/views/merchant/components/CopyTextValue.vue";
import FormActionModal from "#/views/merchant/components/FormActionModal.vue";
import JsonDetailModal from "#/views/merchant/components/JsonDetailModal.vue";
import QueryTableSection from "#/views/merchant/components/QueryTableSection.vue";

const props = defineProps({
  embedded: {
    type: Boolean,
    default: false,
  },
});

const loading = ref(false);
const creating = ref(false);
const projects = ref([]);
const tokenOptions = ref([]);
const orders = ref([]);
const createdOrder = ref(null);
const createOpen = ref(false);
const detailOpen = ref(false);
const selectedOrder = ref(null);
const orderPagination = reactive({
  current: 1,
  pageSize: 10,
  total: 0,
  showSizeChanger: true,
  showTotal: (total) => `共 ${total} 条`,
});
const filter = reactive({
  projectId: "",
  status: "",
  merchantOrderNo: "",
  dateRange: [],
});
const createForm = reactive({
  projectId: "",
  merchantOrderNo: `MO-${Date.now()}`,
  amount: "0.01",
  token: "",
  redirect: "",
});
const buyerWebBase = String(import.meta.env.VITE_PUBLIC_WEB_BASE_URL || "").trim().replace(/\/+$/, "");

function resolveBuyerUrl(url = "") {
  const raw = String(url || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (!buyerWebBase) return raw;
  if (raw.startsWith("/")) return `${buyerWebBase}${raw}`;
  return `${buyerWebBase}/${raw}`;
}

function dateStr(input) {
  if (!input) return "";
  if (typeof input === "string") return input;
  if (typeof input?.format === "function") return input.format("YYYY-MM-DD");
  return "";
}

async function loadProjects() {
  const resp = await merchantApi.listProjects({ page: 1, pageSize: 200 });
  projects.value = (resp?.items || []).filter((x) => x.status === "active");
  if (!createForm.projectId && projects.value[0]?.projectId) createForm.projectId = projects.value[0].projectId;
}

async function loadTokenOptions(scope = {}) {
  try {
    const resp = await merchantApi.getSystemTokens({
      chain: scope.chain || undefined,
      network: scope.network || undefined,
    });
    tokenOptions.value = resp?.items || [];
    if (!tokenOptions.value.some((item) => item.code === createForm.token)) {
      createForm.token = tokenOptions.value[0]?.code || "";
    }
  } catch (error) {
    message.error(error?.message || "加载代币选项失败");
  }
}

async function loadOrders(params = {}) {
  loading.value = true;
  try {
    const [dateFromRaw, dateToRaw] = filter.dateRange || [];
    const resp = await merchantApi.listOrders({
      projectId: filter.projectId || undefined,
      status: filter.status || undefined,
      merchantOrderNo: filter.merchantOrderNo || undefined,
      dateFrom: dateStr(dateFromRaw) || undefined,
      dateTo: dateStr(dateToRaw) || undefined,
      page: params.page ?? orderPagination.current,
      pageSize: params.pageSize ?? orderPagination.pageSize,
    });
    orders.value = resp?.items || [];
    orderPagination.current = Number(resp?.page || 1);
    orderPagination.pageSize = Number(resp?.pageSize || orderPagination.pageSize);
    orderPagination.total = Number(resp?.total || 0);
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
      tokenAddress: selectedTokenOption.value?.contractAddress || undefined,
      redirect: String(createForm.redirect || "").trim(),
    });
    createdOrder.value = resp;
    message.success("订单创建成功");
    createForm.merchantOrderNo = `MO-${Date.now()}`;
    await loadOrders({ page: 1 });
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

function openOrderDetail(record) {
  selectedOrder.value = buildOrderDetail(record);
  detailOpen.value = true;
}

function openCreateModal() {
  createdOrder.value = null;
  createOpen.value = true;
}

function handleTableChange(pagination) {
  loadOrders({
    page: pagination.current,
    pageSize: pagination.pageSize,
  });
}

function continueCreate() {
  createdOrder.value = null;
  createForm.merchantOrderNo = `MO-${Date.now()}`;
}

function viewCreatedOrder() {
  selectedOrder.value = buildOrderDetail(createdOrder.value);
  detailOpen.value = true;
}

function inferOrderPaymentUrl(record = {}) {
  const explicit = String(record.paymentUrl || "").trim();
  if (explicit) return resolveBuyerUrl(explicit);
  const serialNo = String(record.merchantOrderNo || "").trim();
  const linkMatch = serialNo.match(/^[A-Z]{2}-(plink_[A-Za-z0-9]+)-\d+-\d+$/);
  if (linkMatch?.[1]) return resolveBuyerUrl(`/fixed-pay/${linkMatch[1]}`);
  return "-";
}

function buildOrderDetail(record = {}) {
  const project = projectById.value.get(record.projectId) || null;
  return {
    orderId: record.orderId || "-",
    projectId: record.projectId || "-",
    merchantOrderNo: record.merchantOrderNo || "-",
    chain: record.chain || project?.chain || "-",
    network: record.network || project?.network || "-",
    status: record.status || "-",
    amount: record.amount || "-",
    token: record.token || "-",
    tokenAddress: record.tokenAddress || "-",
    paymentUrl: inferOrderPaymentUrl(record),
    redirect: record.redirect || "-",
    createdAt: fmtDate(record.createdAt),
    updatedAt: fmtDate(record.updatedAt),
    confirmedAt: fmtDate(record.confirmedAt),
  };
}

function openPaymentPage(url) {
  const raw = String(url || "").trim();
  if (!raw) {
    message.warning("暂无支付链接");
    return;
  }
  const target = resolveBuyerUrl(raw) || raw;
  window.open(target, "_blank", "noopener,noreferrer");
}

function resetFilters() {
  filter.projectId = "";
  filter.status = "";
  filter.merchantOrderNo = "";
  filter.dateRange = [];
  loadOrders({ page: 1 });
}

const selectedTokenOption = computed(() =>
  tokenOptions.value.find((item) => item.code === createForm.token),
);
const selectedProject = computed(() =>
  projects.value.find((item) => item.projectId === createForm.projectId) || null,
);
const projectById = computed(() => {
  const map = new Map();
  projects.value.forEach((item) => {
    map.set(item.projectId, item);
  });
  return map;
});

const tokenSelectOptions = computed(() =>
  tokenOptions.value.map((item) => ({
    label: item.isNative
      ? `${item.code}（原生）`
      : `${item.code}（${item.name || item.symbol || "Token"}）`,
    value: item.code,
  })),
);
const pageTitle = computed(() => (props.embedded ? "一次性付款码" : "订单运营台"));
const pageDescription = computed(() =>
  props.embedded
    ? "针对一次性支付场景创建订单和支付链接，适合临时收款。"
    : "面向按单支付场景，完成订单创建、状态跟踪与支付链接分发。",
);
const tableTitle = computed(() => (props.embedded ? "一次性付款码列表" : "订单列表"));
const createButtonText = computed(() => (props.embedded ? "新建一次性付款码" : "新建订单"));
const createModalTitle = computed(() => (props.embedded ? "新建一次性付款码" : "新建订单"));

const columns = [
  { title: "订单ID", dataIndex: "orderId", key: "orderId", width: 240 },
  { title: "项目ID", dataIndex: "projectId", key: "projectId", width: 220 },
  { title: "商户单号", dataIndex: "merchantOrderNo", key: "merchantOrderNo", width: 220 },
  { title: "链", dataIndex: "chain", key: "chain", width: 90 },
  { title: "网络", dataIndex: "network", key: "network", width: 110 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 120 },
  { title: "币种", dataIndex: "token", key: "token", width: 100 },
  { title: "状态", dataIndex: "status", key: "status", width: 110 },
  { title: "创建时间", dataIndex: "createdAt", key: "createdAt", width: 180 },
  { title: "操作", key: "actions", width: 180 },
];

onMounted(async () => {
  await loadProjects();
  await loadTokenOptions({
    chain: selectedProject.value?.chain,
    network: selectedProject.value?.network,
  });
  await loadOrders();
});

watch(
  () => createForm.projectId,
  () => {
    loadTokenOptions({
      chain: selectedProject.value?.chain,
      network: selectedProject.value?.network,
    });
  },
);
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <section v-if="!props.embedded" class="page-hero page-hero--orders">
        <h2 class="page-hero-title">{{ pageTitle }}</h2>
        <p class="page-hero-desc">{{ pageDescription }}</p>
      </section>

      <QueryTableSection :title="tableTitle">
        <template #query>
          <a-form-item label="项目">
            <a-select
              v-model:value="filter.projectId"
              allow-clear
              placeholder="按项目筛选"
              style="width: 280px"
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
          <a-form-item label="商户单号">
            <a-input
              v-model:value="filter.merchantOrderNo"
              allow-clear
              placeholder="按商户单号筛选"
              style="width: 220px"
            />
          </a-form-item>
          <a-form-item label="时间范围">
            <a-range-picker v-model:value="filter.dateRange" style="width: 280px" />
          </a-form-item>
        </template>
        <template #queryActions>
          <a-button type="primary" @click="openCreateModal">{{ createButtonText }}</a-button>
          <a-button type="primary" @click="loadOrders({ page: 1 })">查询</a-button>
          <a-button @click="resetFilters">重置</a-button>
        </template>

        <a-table
          :columns="columns"
          :data-source="orders"
          :loading="loading"
          row-key="orderId"
          :scroll="{ x: 1680 }"
          :pagination="orderPagination"
          @change="handleTableChange"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'orderId' || column.key === 'projectId' || column.key === 'merchantOrderNo'">
              <CopyTextValue :value="record[column.key]" :short="column.key !== 'merchantOrderNo'" />
            </template>
            <template v-else-if="column.key === 'chain'">
              <a-tag color="blue">{{ String(record.chain || '-').toUpperCase() }}</a-tag>
            </template>
            <template v-else-if="column.key === 'network'">
              <a-tag color="purple">{{ String(record.network || '-').toUpperCase() }}</a-tag>
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="record.status === 'confirmed' ? 'green' : 'orange'">{{ record.status }}</a-tag>
            </template>
            <template v-else-if="column.key === 'createdAt'">
              {{ fmtDate(record.createdAt) }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-dropdown trigger="click">
                <a-button size="small">操作</a-button>
                <template #overlay>
                  <a-menu>
                    <a-menu-item key="detail" @click="openOrderDetail(record)">详情</a-menu-item>
                    <a-menu-item key="refresh" @click="refreshStatus(record.orderId)">刷新状态</a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </template>
          </template>
        </a-table>
      </QueryTableSection>
    </a-space>

    <FormActionModal
      v-model:open="createOpen"
      :title="createModalTitle"
      :loading="creating"
      ok-text="创建"
      @submit="createOrder"
    >
      <a-form layout="vertical" class="form-grid">
        <a-row :gutter="[16, 0]">
          <a-col :xs="24" :md="12">
            <a-form-item label="项目" required>
              <a-select
                v-model:value="createForm.projectId"
                :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="链路上下文">
              <a-input :value="selectedProject ? `${selectedProject.chain || '-'} / ${selectedProject.network || '-'}` : '-'" disabled />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="商户单号" required>
              <a-input v-model:value="createForm.merchantOrderNo" />
            </a-form-item>
          </a-col>
          <a-col :xs="12" :md="6">
            <a-form-item label="金额" required>
              <a-input v-model:value="createForm.amount" />
            </a-form-item>
          </a-col>
          <a-col :xs="12" :md="6">
            <a-form-item label="币种">
              <a-select
                v-model:value="createForm.token"
                :options="tokenSelectOptions"
                placeholder="选择代币"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="支付成功回调地址（可选）">
              <a-input v-model:value="createForm.redirect" placeholder="https://merchant.example.com/pay/success" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <a-alert
        v-if="createdOrder?.paymentUrl"
        type="success"
        show-icon
        style="margin-top: 6px"
        message="订单创建成功，已生成一次性支付链接"
        :description="createdOrder.paymentUrl"
      />
      <a-space v-if="createdOrder" style="margin-top: 10px">
        <a-button @click="continueCreate">继续创建</a-button>
        <a-button type="primary" @click="viewCreatedOrder">查看订单详情</a-button>
        <a-button @click="openPaymentPage(createdOrder.paymentUrl)">打开支付页</a-button>
      </a-space>
    </FormActionModal>

    <JsonDetailModal v-model:open="detailOpen" title="订单详情" :value="selectedOrder" />
  </div>
</template>
