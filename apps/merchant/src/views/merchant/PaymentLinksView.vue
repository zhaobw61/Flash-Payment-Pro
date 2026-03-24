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
  name: "",
  amount: "10",
  token: "",
  redirect: "",
});
const editForm = reactive({
  paymentLinkId: "",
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

async function loadProjects() {
  const resp = await merchantApi.listProjects({ page: 1, pageSize: 200 });
  projects.value = (resp?.items || []).filter((x) => x.status === "active");
  if (!form.projectId && projects.value[0]?.projectId) form.projectId = projects.value[0].projectId;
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
  if (!form.projectId || !form.name.trim()) {
    message.warning("请填写完整固定收款信息");
    return;
  }
  submitting.value = true;
  try {
    const resp = await merchantApi.createPaymentLink({
      projectId: form.projectId,
      name: form.name.trim(),
      amount: form.amount,
      token: form.token,
      tokenAddress: selectedTokenOption.value?.contractAddress || undefined,
      redirect: String(form.redirect || "").trim(),
    });
    createdLink.value = resp;
    message.success("固定收款码创建成功");
    form.name = "";
    form.redirect = "";
    await loadLinks({ page: 1 });
  } catch (error) {
    message.error(error?.message || "创建固定收款码失败");
  } finally {
    submitting.value = false;
  }
}

async function updateLink() {
  if (!editForm.paymentLinkId || !editForm.name.trim()) {
    message.warning("请填写完整固定收款信息");
    return;
  }
  submitting.value = true;
  try {
    await merchantApi.updatePaymentLink(editForm.paymentLinkId, {
      name: editForm.name.trim(),
      amount: editForm.amount,
      token: editForm.token,
      tokenAddress: editSelectedTokenOption.value?.contractAddress || undefined,
      redirect: String(editForm.redirect || "").trim(),
    });
    message.success("固定收款码已更新");
    editOpen.value = false;
    await loadLinks();
  } catch (error) {
    message.error(error?.message || "更新固定收款码失败");
  } finally {
    submitting.value = false;
  }
}

async function disableLink(paymentLinkId) {
  Modal.confirm({
    title: "确认禁用固定收款码",
    content: "禁用后买家无法再继续下单支付。",
    onOk: async () => {
      await merchantApi.disablePaymentLink(paymentLinkId);
      message.success("固定收款码已禁用");
      await loadLinks();
    },
  });
}

async function enableLink(paymentLinkId) {
  Modal.confirm({
    title: "确认启用固定收款码",
    content: "启用后买家可以继续使用该收款码支付。",
    onOk: async () => {
      await merchantApi.enablePaymentLink(paymentLinkId);
      message.success("固定收款码已启用");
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
  createOpen.value = true;
}

function openEditModal(record) {
  editForm.paymentLinkId = String(record?.paymentLinkId || "");
  editForm.name = String(record?.name || "");
  editForm.amount = String(record?.amount || "");
  editForm.token = String(record?.token || tokenOptions.value[0]?.code || "");
  editForm.redirect = String(record?.redirect || "");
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
  return {
    paymentLinkId: record.paymentLinkId || "-",
    projectId: record.projectId || "-",
    name: record.name || "-",
    chain: record.chain || project?.chain || "-",
    network: record.network || project?.network || "-",
    status: record.status || "-",
    amount: record.amount || "-",
    token: record.token || "-",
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
const editSelectedTokenOption = computed(() =>
  tokenOptions.value.find((item) => item.code === editForm.token),
);

const columns = [
  { title: "收款码ID", dataIndex: "paymentLinkId", key: "paymentLinkId", width: 240 },
  { title: "项目ID", dataIndex: "projectId", key: "projectId", width: 200 },
  { title: "名称", dataIndex: "name", key: "name", width: 220 },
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
  await loadProjects();
  await loadTokenOptions({
    chain: selectedProject.value?.chain,
    network: selectedProject.value?.network,
  });
  await loadLinks();
});

watch(
  () => form.projectId,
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
      <section class="page-hero page-hero--links">
        <h2 class="page-hero-title">固定收款管理</h2>
        <p class="page-hero-desc">配置长期有效的收款入口，支持扫码复用与自动生成新订单。</p>
      </section>

      <QueryTableSection title="固定收款码列表">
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
          <a-button type="primary" @click="openCreateModal">新建收款码</a-button>
          <a-button type="primary" @click="loadLinks({ page: 1 })">查询</a-button>
          <a-button @click="resetFilters">重置</a-button>
        </template>

        <a-table
          :columns="columns"
          :data-source="links"
          :loading="loading"
          row-key="paymentLinkId"
          :scroll="{ x: 1930 }"
          :pagination="linkPagination"
          @change="handleTableChange"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="['paymentLinkId', 'projectId'].includes(column.key)">
              <CopyTextValue :value="record[column.key]" />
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
            <template v-else-if="column.key === 'checkoutUrl'">
              <CopyTextValue :value="record.checkoutUrl" />
            </template>
            <template v-else-if="column.key === 'createdAt'">
              {{ fmtDate(record.createdAt) }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-space>
                <a-button size="small" @click="openDetail(record)">详情</a-button>
                <a-button size="small" @click="openEditModal(record)">编辑</a-button>
                <a-button size="small" @click="copyText(record.checkoutUrl)">复制链接</a-button>
                <a-button
                  size="small"
                  :type="record.status === 'active' ? 'default' : 'primary'"
                  :danger="record.status === 'active'"
                  @click="record.status === 'active' ? disableLink(record.paymentLinkId) : enableLink(record.paymentLinkId)"
                >
                  {{ record.status === "active" ? "禁用" : "启用" }}
                </a-button>
              </a-space>
            </template>
          </template>
        </a-table>
      </QueryTableSection>
    </a-space>

    <FormActionModal
      v-model:open="createOpen"
      title="新建固定收款码"
      :loading="submitting"
      ok-text="创建"
      @submit="createLink"
    >
      <a-form layout="vertical" class="form-grid">
        <a-row :gutter="[16, 0]">
          <a-col :xs="24" :md="12">
            <a-form-item label="项目" required>
              <a-select
                v-model:value="form.projectId"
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
            <a-form-item label="名称" required>
              <a-input v-model:value="form.name" placeholder="例如：苹果 10 元/斤" />
            </a-form-item>
          </a-col>
          <a-col :xs="12" :md="6">
            <a-form-item label="金额" required>
              <a-input v-model:value="form.amount" />
            </a-form-item>
          </a-col>
          <a-col :xs="12" :md="6">
            <a-form-item label="币种">
              <a-select
                v-model:value="form.token"
                :options="tokenSelectOptions"
                placeholder="选择代币"
              />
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
        message="固定收款码创建成功"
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
      title="编辑固定收款码"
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
            <a-form-item label="名称" required>
              <a-input v-model:value="editForm.name" />
            </a-form-item>
          </a-col>
          <a-col :xs="12" :md="6">
            <a-form-item label="金额" required>
              <a-input v-model:value="editForm.amount" />
            </a-form-item>
          </a-col>
          <a-col :xs="12" :md="6">
            <a-form-item label="币种">
              <a-select
                v-model:value="editForm.token"
                :options="tokenSelectOptions"
                placeholder="选择代币"
              />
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

    <JsonDetailModal v-model:open="detailOpen" title="固定收款码详情" :value="selectedLink" />
  </div>
</template>
