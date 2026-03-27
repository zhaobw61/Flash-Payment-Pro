<script setup>
import { message, Modal } from "ant-design-vue";
import { computed, onMounted, reactive, ref, watch } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { copyTextSafe } from "#/utils/clipboard";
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
  modePreset: {
    type: String,
    default: "",
  },
});

const loading = ref(false);
const submitting = ref(false);
const projects = ref([]);
const tokenOptions = ref([]);
const links = ref([]);
const createdLink = ref(null);
const createOpen = ref(false);
const editOpen = ref(false);
const detailOpen = ref(false);
const selectedLink = ref(null);

const linkModeOptions = [
  { label: "固定金额", value: "fixed" },
  { label: "灵活金额/链币", value: "flexible" },
];

const linkPagination = reactive({
  current: 1,
  pageSize: 10,
  total: 0,
  showSizeChanger: true,
  showTotal: (total) => `共 ${total} 条`,
});

const filter = reactive({
  projectId: "",
  status: "",
  keyword: "",
  dateRange: [],
});

const form = reactive({
  projectId: "",
  mode: "fixed",
  projectIds: [],
  name: "",
  amount: "10",
  token: "",
  redirect: "",
});

const editForm = reactive({
  paymentLinkId: "",
  projectId: "",
  mode: "fixed",
  projectIds: [],
  name: "",
  amount: "",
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

function modeLabel(mode) {
  return String(mode || "").trim().toLowerCase() === "flexible" ? "灵活金额/链币" : "固定金额";
}

function normalizeMode(mode) {
  return String(mode || "").trim().toLowerCase() === "flexible" ? "flexible" : "fixed";
}

function normalizeProjectIdList(primaryProjectId, projectIds = []) {
  const set = new Set();
  const primary = String(primaryProjectId || "").trim();
  if (primary) set.add(primary);
  for (const item of Array.isArray(projectIds) ? projectIds : []) {
    const value = String(item || "").trim();
    if (value) set.add(value);
  }
  return [...set];
}

async function loadProjects() {
  const resp = await merchantApi.listProjects({ page: 1, pageSize: 200 });
  projects.value = (resp?.items || []).filter((x) => x.status === "active");
  if (!form.projectId && projects.value[0]?.projectId) form.projectId = projects.value[0].projectId;
  form.projectIds = normalizeProjectIdList(form.projectId, form.projectIds);
}

async function loadTokenOptions(scope = {}) {
  try {
    const resp = await merchantApi.getSystemTokens({
      chain: scope.chain || undefined,
      network: scope.network || undefined,
    });
    tokenOptions.value = resp?.items || [];
    if (!tokenOptions.value.some((item) => item.code === form.token)) {
      form.token = tokenOptions.value[0]?.code || "";
    }
    if (!tokenOptions.value.some((item) => item.code === editForm.token)) {
      editForm.token = tokenOptions.value[0]?.code || "";
    }
  } catch (error) {
    message.error(error?.message || "加载代币选项失败");
  }
}

async function loadLinks(params = {}) {
  loading.value = true;
  try {
    const [dateFromRaw, dateToRaw] = filter.dateRange || [];
    const resp = await merchantApi.listPaymentLinks({
      mode: forcedMode.value || undefined,
      projectId: filter.projectId || undefined,
      status: filter.status || undefined,
      keyword: filter.keyword || undefined,
      dateFrom: dateStr(dateFromRaw) || undefined,
      dateTo: dateStr(dateToRaw) || undefined,
      page: params.page ?? linkPagination.current,
      pageSize: params.pageSize ?? linkPagination.pageSize,
    });
    links.value = resp?.items || [];
    linkPagination.current = Number(resp?.page || 1);
    linkPagination.pageSize = Number(resp?.pageSize || linkPagination.pageSize);
    linkPagination.total = Number(resp?.total || 0);
  } finally {
    loading.value = false;
  }
}

async function createLink() {
  if (!form.projectId || !String(form.name || "").trim()) {
    message.warning("请填写完整收款配置");
    return;
  }
  const mode = forcedMode.value || normalizeMode(form.mode);
  const projectIds = normalizeProjectIdList(form.projectId, form.projectIds);
  if (mode === "fixed" && !String(form.amount || "").trim()) {
    message.warning("固定金额模式必须填写金额");
    return;
  }
  if (mode === "flexible" && projectIds.length === 0) {
    message.warning("灵活模式至少选择一个可用项目");
    return;
  }

  submitting.value = true;
  try {
    const payload = {
      projectId: form.projectId,
      name: String(form.name || "").trim(),
      mode,
      redirect: String(form.redirect || "").trim(),
    };
    if (mode === "fixed") {
      payload.amount = form.amount;
      payload.token = form.token;
      payload.tokenAddress = selectedTokenOption.value?.contractAddress || undefined;
    } else {
      payload.projectIds = projectIds;
    }
    const resp = await merchantApi.createPaymentLink(payload);
    createdLink.value = resp;
    message.success("收款链接创建成功");
    form.name = "";
    form.redirect = "";
    form.projectIds = normalizeProjectIdList(form.projectId, form.projectIds);
    await loadLinks({ page: 1 });
  } catch (error) {
    message.error(error?.message || "创建收款链接失败");
  } finally {
    submitting.value = false;
  }
}

async function updateLink() {
  if (!editForm.paymentLinkId || !String(editForm.name || "").trim()) {
    message.warning("请填写完整收款配置");
    return;
  }
  const mode = forcedMode.value || normalizeMode(editForm.mode);
  const projectIds = normalizeProjectIdList(editForm.projectId, editForm.projectIds);
  if (mode === "fixed" && !String(editForm.amount || "").trim()) {
    message.warning("固定金额模式必须填写金额");
    return;
  }
  if (mode === "flexible" && projectIds.length === 0) {
    message.warning("灵活模式至少选择一个可用项目");
    return;
  }

  submitting.value = true;
  try {
    const payload = {
      name: String(editForm.name || "").trim(),
      redirect: String(editForm.redirect || "").trim(),
    };
    if (mode === "fixed") {
      payload.amount = editForm.amount;
      payload.token = editForm.token;
      payload.tokenAddress = editSelectedTokenOption.value?.contractAddress || undefined;
    } else {
      payload.projectId = editForm.projectId;
      payload.projectIds = projectIds;
    }
    await merchantApi.updatePaymentLink(editForm.paymentLinkId, payload);
    message.success("收款链接已更新");
    editOpen.value = false;
    await loadLinks();
  } catch (error) {
    message.error(error?.message || "更新收款链接失败");
  } finally {
    submitting.value = false;
  }
}

async function disableLink(paymentLinkId) {
  Modal.confirm({
    title: "确认禁用收款链接",
    content: "禁用后买家无法再继续下单支付。",
    onOk: async () => {
      await merchantApi.disablePaymentLink(paymentLinkId);
      message.success("收款链接已禁用");
      await loadLinks();
    },
  });
}

async function enableLink(paymentLinkId) {
  Modal.confirm({
    title: "确认启用收款链接",
    content: "启用后买家可以继续使用该链接支付。",
    onOk: async () => {
      await merchantApi.enablePaymentLink(paymentLinkId);
      message.success("收款链接已启用");
      await loadLinks();
    },
  });
}

function copyText(text) {
  copyTextSafe(resolveBuyerUrl(text || "")).then((ok) => {
    if (ok) message.success("已复制");
    else message.error("复制失败，请手动复制");
  });
}

function openDetail(record) {
  selectedLink.value = buildPaymentLinkDetail(record);
  detailOpen.value = true;
}

function openCreateModal() {
  createdLink.value = null;
  if (forcedMode.value) {
    form.mode = forcedMode.value;
  }
  createOpen.value = true;
}

async function openEditModal(record) {
  editForm.paymentLinkId = String(record?.paymentLinkId || "");
  editForm.projectId = String(record?.projectId || form.projectId || "");
  editForm.mode = String(record?.mode || "fixed");
  editForm.projectIds = normalizeProjectIdList(editForm.projectId, record?.projectIds || []);
  editForm.name = String(record?.name || "");
  editForm.amount = String(record?.amount || "");
  editForm.token = String(record?.token || tokenOptions.value[0]?.code || "");
  editForm.redirect = String(record?.redirect || "");
  const project = projects.value.find((item) => item.projectId === editForm.projectId) || null;
  await loadTokenOptions({
    chain: project?.chain,
    network: project?.network,
  });
  editOpen.value = true;
}

function resetFilters() {
  filter.projectId = "";
  filter.status = "";
  filter.keyword = "";
  filter.dateRange = [];
  loadLinks({ page: 1 });
}

function handleTableChange(pagination) {
  loadLinks({
    page: pagination.current,
    pageSize: pagination.pageSize,
  });
}

function continueCreate() {
  createdLink.value = null;
  form.name = "";
  if (forcedMode.value) {
    form.mode = forcedMode.value;
  }
}

function openCheckoutUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) {
    message.warning("暂无收款链接");
    return;
  }
  const target = resolveBuyerUrl(raw) || raw;
  window.open(target, "_blank", "noopener,noreferrer");
}

function viewCreatedLinkDetail() {
  selectedLink.value = buildPaymentLinkDetail(createdLink.value);
  detailOpen.value = true;
}

function buildPaymentLinkDetail(record = {}) {
  const project = projectById.value.get(record.projectId) || null;
  const flexible = String(record.mode || "").trim().toLowerCase() === "flexible";
  return {
    paymentLinkId: record.paymentLinkId || "-",
    projectId: record.projectId || "-",
    projectIds: normalizeProjectIdList(record.projectId, record.projectIds || []).join(", ") || "-",
    mode: modeLabel(record.mode),
    name: record.name || "-",
    chain: record.chain || project?.chain || "-",
    network: record.network || project?.network || "-",
    status: record.status || "-",
    amount: flexible ? "自定义" : (record.amount || "-"),
    token: flexible ? "可选" : (record.token || "-"),
    tokenAddress: record.tokenAddress || "-",
    checkoutUrl: resolveBuyerUrl(record.checkoutUrl) || "-",
    redirect: record.redirect || "-",
    createdAt: fmtDate(record.createdAt),
    updatedAt: fmtDate(record.updatedAt),
  };
}

const selectedTokenOption = computed(() =>
  tokenOptions.value.find((item) => item.code === form.token),
);
const selectedProject = computed(() =>
  projects.value.find((item) => item.projectId === form.projectId) || null,
);
const selectedEditProject = computed(() =>
  projects.value.find((item) => item.projectId === editForm.projectId) || null,
);
const projectById = computed(() => {
  const map = new Map();
  projects.value.forEach((item) => {
    map.set(item.projectId, item);
  });
  return map;
});

const projectSelectOptions = computed(() =>
  projects.value.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId })),
);

const forcedMode = computed(() => {
  const normalized = String(props.modePreset || "").trim().toLowerCase();
  if (normalized === "flexible") return "flexible";
  if (normalized === "fixed") return "fixed";
  return "";
});
const pageTitle = computed(() => {
  if (forcedMode.value === "fixed") return "固定费用收款";
  if (forcedMode.value === "flexible") return "动态费用收款";
  return "收款链接管理";
});
const pageDescription = computed(() => {
  if (forcedMode.value === "fixed") return "集中维护固定金额的长期收款入口。";
  if (forcedMode.value === "flexible") return "集中维护可选链路、可选币种与自定义金额的长期收款入口。";
  return "支持固定金额与灵活链币金额两种模式，统一管理长期有效的支付入口。";
});
const tableTitle = computed(() => {
  if (forcedMode.value === "fixed") return "固定费用链接";
  if (forcedMode.value === "flexible") return "动态费用链接";
  return "收款链接列表";
});
const createButtonText = computed(() => {
  if (forcedMode.value === "fixed") return "新建固定费用链接";
  if (forcedMode.value === "flexible") return "新建动态费用链接";
  return "新建收款链接";
});
const createModalTitle = computed(() => createButtonText.value);
const visibleColumns = computed(() =>
  forcedMode.value ? columns.filter((column) => column.key !== "mode") : columns,
);

const tokenSelectOptions = computed(() =>
  tokenOptions.value.map((item) => ({
    label: item.isNative
      ? `${item.code}（原生）`
      : `${item.code}（${item.name || item.symbol || "Token"}）`,
    value: item.code,
  })),
);
const editSelectedTokenOption = computed(() =>
  tokenOptions.value.find((item) => item.code === editForm.token),
);

const columns = [
  { title: "收款码ID", dataIndex: "paymentLinkId", key: "paymentLinkId", width: 240 },
  { title: "项目ID", dataIndex: "projectId", key: "projectId", width: 200 },
  { title: "名称", dataIndex: "name", key: "name", width: 220 },
  { title: "模式", dataIndex: "mode", key: "mode", width: 120 },
  { title: "链", dataIndex: "chain", key: "chain", width: 90 },
  { title: "网络", dataIndex: "network", key: "network", width: 110 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 100 },
  { title: "币种", dataIndex: "token", key: "token", width: 90 },
  { title: "状态", dataIndex: "status", key: "status", width: 110 },
  { title: "checkoutUrl", dataIndex: "checkoutUrl", key: "checkoutUrl", width: 280 },
  { title: "创建时间", dataIndex: "createdAt", key: "createdAt", width: 180 },
  { title: "操作", key: "actions", width: 300 },
];

onMounted(async () => {
  if (forcedMode.value) {
    form.mode = forcedMode.value;
  }
  await loadProjects();
  await loadTokenOptions({
    chain: selectedProject.value?.chain,
    network: selectedProject.value?.network,
  });
  await loadLinks();
});

watch(
  () => forcedMode.value,
  (mode) => {
    if (!mode) return;
    form.mode = mode;
    if (createOpen.value) {
      form.mode = mode;
    }
    loadLinks({ page: 1 });
  },
);

watch(
  () => form.projectId,
  () => {
    form.projectIds = normalizeProjectIdList(form.projectId, form.projectIds);
    loadTokenOptions({
      chain: selectedProject.value?.chain,
      network: selectedProject.value?.network,
    });
  },
);

watch(
  () => form.mode,
  () => {
    if (forcedMode.value && form.mode !== forcedMode.value) {
      form.mode = forcedMode.value;
      return;
    }
    if (String(form.mode || "").trim().toLowerCase() === "flexible") {
      form.projectIds = normalizeProjectIdList(form.projectId, form.projectIds);
    }
  },
);

watch(
  () => editForm.projectId,
  () => {
    editForm.projectIds = normalizeProjectIdList(editForm.projectId, editForm.projectIds);
    if (String(editForm.mode || "").trim().toLowerCase() === "fixed") {
      loadTokenOptions({
        chain: selectedEditProject.value?.chain,
        network: selectedEditProject.value?.network,
      });
    }
  },
);
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <section v-if="!props.embedded" class="page-hero page-hero--links">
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
              :options="projectSelectOptions"
            />
          </a-form-item>
          <a-form-item label="状态">
            <a-select
              v-model:value="filter.status"
              allow-clear
              placeholder="状态"
              style="width: 140px"
              :options="[
                { label: 'active', value: 'active' },
                { label: 'disabled', value: 'disabled' },
              ]"
            />
          </a-form-item>
          <a-form-item label="关键词">
            <a-input
              v-model:value="filter.keyword"
              allow-clear
              placeholder="按名称或收款码ID筛选"
              style="width: 220px"
            />
          </a-form-item>
          <a-form-item label="时间范围">
            <a-range-picker v-model:value="filter.dateRange" style="width: 280px" />
          </a-form-item>
        </template>
        <template #queryActions>
          <a-button type="primary" @click="openCreateModal">{{ createButtonText }}</a-button>
          <a-button type="primary" @click="loadLinks({ page: 1 })">查询</a-button>
          <a-button @click="resetFilters">重置</a-button>
        </template>

        <a-table
          :columns="visibleColumns"
          :data-source="links"
          :loading="loading"
          row-key="paymentLinkId"
          :scroll="{ x: 2050 }"
          :pagination="linkPagination"
          @change="handleTableChange"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="['paymentLinkId', 'projectId'].includes(column.key)">
              <CopyTextValue :value="record[column.key]" />
            </template>
            <template v-else-if="column.key === 'mode'">
              <a-tag :color="String(record.mode || '').toLowerCase() === 'flexible' ? 'gold' : 'blue'">
                {{ modeLabel(record.mode) }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'chain'">
              <a-tag color="blue">{{ String(record.chain || '-').toUpperCase() }}</a-tag>
            </template>
            <template v-else-if="column.key === 'network'">
              <a-tag color="purple">{{ String(record.network || '-').toUpperCase() }}</a-tag>
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="record.status === 'active' ? 'green' : 'default'">{{ record.status }}</a-tag>
            </template>
            <template v-else-if="column.key === 'amount'">
              <span>{{ String(record.mode || '').toLowerCase() === 'flexible' ? '自定义' : (record.amount || '-') }}</span>
            </template>
            <template v-else-if="column.key === 'token'">
              <span>{{ String(record.mode || '').toLowerCase() === 'flexible' ? '可选' : (record.token || '-') }}</span>
            </template>
            <template v-else-if="column.key === 'checkoutUrl'">
              <CopyTextValue :value="record.checkoutUrl" />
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
                    <a-menu-item key="edit" @click="openEditModal(record)">编辑</a-menu-item>
                    <a-menu-item key="copy" @click="copyText(record.checkoutUrl)">复制链接</a-menu-item>
                    <a-menu-item
                      :key="`toggle-${record.paymentLinkId}`"
                      @click="record.status === 'active' ? disableLink(record.paymentLinkId) : enableLink(record.paymentLinkId)"
                    >
                      {{ record.status === "active" ? "禁用" : "启用" }}
                    </a-menu-item>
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
      :loading="submitting"
      ok-text="创建"
      @submit="createLink"
    >
      <a-form layout="vertical" class="form-grid">
        <a-row :gutter="[16, 0]">
          <a-col :xs="24" :md="12">
            <a-form-item label="默认项目" required>
              <a-select v-model:value="form.projectId" :options="projectSelectOptions" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item v-if="!forcedMode" label="收款模式" required>
              <a-select v-model:value="form.mode" :options="linkModeOptions" />
            </a-form-item>
            <a-form-item v-else label="收款模式">
              <a-input :value="modeLabel(forcedMode)" disabled />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="默认链路上下文">
              <a-input :value="selectedProject ? `${selectedProject.chain || '-'} / ${selectedProject.network || '-'}` : '-'" disabled />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="名称" required>
              <a-input v-model:value="form.name" placeholder="例如：门店收款 / 灵活收银台" />
            </a-form-item>
          </a-col>
          <a-col v-if="String(form.mode) === 'flexible'" :xs="24" :md="24">
            <a-form-item label="可选项目（对应可选链路）" required>
              <a-select
                v-model:value="form.projectIds"
                mode="multiple"
                :options="projectSelectOptions"
                placeholder="选择买家可切换的项目链路"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="String(form.mode) !== 'flexible'" :xs="12" :md="6">
            <a-form-item label="金额" required>
              <a-input v-model:value="form.amount" />
            </a-form-item>
          </a-col>
          <a-col v-if="String(form.mode) !== 'flexible'" :xs="12" :md="6">
            <a-form-item label="币种">
              <a-select v-model:value="form.token" :options="tokenSelectOptions" placeholder="选择代币" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="支付成功回调地址（可选）">
              <a-input v-model:value="form.redirect" placeholder="https://merchant.example.com/pay/success" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <a-alert
        v-if="createdLink?.checkoutUrl"
        type="success"
        show-icon
        style="margin-top: 6px"
        message="收款链接创建成功"
        :description="createdLink.checkoutUrl"
      />
      <a-space v-if="createdLink" style="margin-top: 10px">
        <a-button @click="continueCreate">继续创建</a-button>
        <a-button type="primary" @click="copyText(createdLink.checkoutUrl)">立即复制链接</a-button>
        <a-button @click="openCheckoutUrl(createdLink.checkoutUrl)">打开收款页</a-button>
        <a-button @click="viewCreatedLinkDetail">查看详情</a-button>
      </a-space>
    </FormActionModal>

    <FormActionModal
      v-model:open="editOpen"
      title="编辑收款链接"
      :loading="submitting"
      ok-text="保存"
      @submit="updateLink"
    >
      <a-form layout="vertical" class="form-grid">
        <a-row :gutter="[16, 0]">
          <a-col :xs="24" :md="12">
            <a-form-item label="收款码ID">
              <a-input :value="editForm.paymentLinkId" disabled />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="默认项目" required>
              <a-select v-model:value="editForm.projectId" :options="projectSelectOptions" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="收款模式">
              <a-input :value="modeLabel(editForm.mode)" disabled />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="名称" required>
              <a-input v-model:value="editForm.name" />
            </a-form-item>
          </a-col>
          <a-col v-if="String(editForm.mode) === 'flexible'" :xs="24" :md="24">
            <a-form-item label="可选项目（对应可选链路）" required>
              <a-select
                v-model:value="editForm.projectIds"
                mode="multiple"
                :options="projectSelectOptions"
                placeholder="选择买家可切换的项目链路"
              />
            </a-form-item>
          </a-col>
          <a-col v-if="String(editForm.mode) !== 'flexible'" :xs="12" :md="6">
            <a-form-item label="金额" required>
              <a-input v-model:value="editForm.amount" />
            </a-form-item>
          </a-col>
          <a-col v-if="String(editForm.mode) !== 'flexible'" :xs="12" :md="6">
            <a-form-item label="币种">
              <a-select v-model:value="editForm.token" :options="tokenSelectOptions" placeholder="选择代币" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="支付成功回调地址（可选）">
              <a-input v-model:value="editForm.redirect" placeholder="https://merchant.example.com/pay/success" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </FormActionModal>

    <JsonDetailModal v-model:open="detailOpen" title="收款链接详情" :value="selectedLink" />
  </div>
</template>
