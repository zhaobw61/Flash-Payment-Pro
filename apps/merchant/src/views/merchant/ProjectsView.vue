<script setup>
import { message, Modal } from "ant-design-vue";
import { computed, onMounted, reactive, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { fmtDate, fmtJson } from "#/utils/format";
import AddressToggleValue from "#/views/merchant/components/AddressToggleValue.vue";
import CopyTextValue from "#/views/merchant/components/CopyTextValue.vue";
import FormActionModal from "#/views/merchant/components/FormActionModal.vue";
import JsonDetailModal from "#/views/merchant/components/JsonDetailModal.vue";
import QueryTableSection from "#/views/merchant/components/QueryTableSection.vue";

const defaultChain = import.meta.env.VITE_DEFAULT_CHAIN || "tron";
const defaultNetwork = import.meta.env.VITE_DEFAULT_NETWORK || "nile";
const loading = ref(false);
const submitting = ref(false);
const projects = ref([]);
const chainOptions = ref([]);
const credentialText = ref("");
const credentialOpen = ref(false);
const detailOpen = ref(false);
const detailProject = ref(null);
const projectPagination = reactive({
  current: 1,
  pageSize: 10,
  total: 0,
  showSizeChanger: true,
  showTotal: (total) => `共 ${total} 条`,
});
const projectFilters = reactive({
  keyword: "",
  status: "",
  chain: "",
  network: "",
});

const createOpen = ref(false);
const editOpen = ref(false);
const editingProject = ref(null);
const projectForm = reactive({
  name: "",
  mode: "shared",
  chain: defaultChain,
  network: defaultNetwork,
  brandName: "",
  recipientAddress: "",
  supportEmail: "",
  supportTelegram: "",
});

const chainList = computed(() => [...new Set((chainOptions.value || []).map((item) => String(item.chain || "").trim()).filter(Boolean))]);
const filterNetworkList = computed(() => {
  const chain = String(projectFilters.chain || "").trim();
  const items = chainOptions.value || [];
  const filtered = chain ? items.filter((item) => String(item.chain || "").trim() === chain) : items;
  return [...new Set(filtered.map((item) => String(item.network || "").trim()).filter(Boolean))];
});
const formNetworkList = computed(() => {
  const chain = String(projectForm.chain || "").trim();
  const items = chainOptions.value || [];
  const filtered = chain ? items.filter((item) => String(item.chain || "").trim() === chain) : items;
  return [...new Set(filtered.map((item) => String(item.network || "").trim()).filter(Boolean))];
});

const webhookOpen = ref(false);
const webhookLoading = ref(false);
const webhookSaving = ref(false);
const webhookTesting = ref(false);
const selectedWebhookProject = ref(null);
const webhookConfig = ref(null);
const webhookDeliveries = ref([]);
const webhookPagination = reactive({
  current: 1,
  pageSize: 8,
  total: 0,
  showSizeChanger: true,
  showTotal: (total) => `共 ${total} 条`,
});
const webhookForm = reactive({
  url: "",
  secret: "",
  enabled: true,
});

const webhookConfigView = computed(() => {
  const project = selectedWebhookProject.value || null;
  const config = webhookConfig.value || null;
  return {
    projectName: project?.name || "-",
    projectId: project?.projectId || "-",
    chain: project?.chain || "-",
    network: project?.network || "-",
    status: !config ? "未配置" : config.enabled === false ? "已禁用" : "已启用",
    url: config?.url || "-",
    secret: config?.secret ? "已配置" : "未配置",
    updatedAt: fmtDate(config?.updatedAt),
  };
});

function resetProjectForm() {
  projectForm.name = "";
  projectForm.mode = "shared";
  projectForm.chain = defaultChain;
  projectForm.network = defaultNetwork;
  projectForm.brandName = "";
  projectForm.recipientAddress = "";
  projectForm.supportEmail = "";
  projectForm.supportTelegram = "";
}

async function loadProjects(params = {}) {
  loading.value = true;
  try {
    const resp = await merchantApi.listProjects({
      page: params.page ?? projectPagination.current,
      pageSize: params.pageSize ?? projectPagination.pageSize,
      keyword: projectFilters.keyword || undefined,
      status: projectFilters.status || undefined,
      chain: projectFilters.chain || undefined,
      network: projectFilters.network || undefined,
    });
    projects.value = resp?.items || [];
    projectPagination.current = Number(resp?.page || 1);
    projectPagination.pageSize = Number(resp?.pageSize || projectPagination.pageSize);
    projectPagination.total = Number(resp?.total || 0);
  } finally {
    loading.value = false;
  }
}

function openCreateModal() {
  editingProject.value = null;
  resetProjectForm();
  createOpen.value = true;
}

function openEditModal(project) {
  editingProject.value = project;
  projectForm.name = project?.name || "";
  projectForm.mode = project?.mode || "shared";
  projectForm.chain = project?.chain || defaultChain;
  projectForm.network = project?.network || defaultNetwork;
  projectForm.brandName = project?.brandName || "";
  projectForm.recipientAddress = project?.recipientAddress || "";
  projectForm.supportEmail = project?.supportEmail || "";
  projectForm.supportTelegram = project?.supportTelegram || "";
  editOpen.value = true;
}

async function loadChainOptions() {
  const resp = await merchantApi.listChainNetworks({ includeInactive: false });
  const items = resp?.items || [];
  chainOptions.value = items;

  const availableChains = [...new Set(items.map((item) => String(item.chain || "").trim()).filter(Boolean))];
  if (availableChains.length && !availableChains.includes(projectForm.chain)) {
    projectForm.chain = availableChains[0];
  }

  const nextFormNetworks = items
    .filter((item) => String(item.chain || "").trim() === String(projectForm.chain || "").trim())
    .map((item) => String(item.network || "").trim())
    .filter(Boolean);
  if (nextFormNetworks.length && !nextFormNetworks.includes(projectForm.network)) {
    projectForm.network = nextFormNetworks[0];
  }
}

async function submitCreateProject() {
  if (!projectForm.name.trim()) {
    message.warning("请填写项目名称");
    return;
  }
  submitting.value = true;
  try {
    await merchantApi.createProject({
      name: projectForm.name.trim(),
      mode: projectForm.mode,
      chain: projectForm.chain,
      network: projectForm.network,
      brandName: projectForm.brandName || undefined,
      recipientAddress: projectForm.recipientAddress || undefined,
      supportEmail: projectForm.supportEmail || undefined,
      supportTelegram: projectForm.supportTelegram || undefined,
    });
    message.success("项目创建成功");
    createOpen.value = false;
    await loadProjects({ page: 1 });
  } catch (error) {
    message.error(error?.message || "创建项目失败");
  } finally {
    submitting.value = false;
  }
}

async function submitEditProject() {
  if (!editingProject.value) return;
  if (!projectForm.name.trim()) {
    message.warning("请填写项目名称");
    return;
  }
  submitting.value = true;
  try {
    await merchantApi.updateProject(editingProject.value.projectId, {
      name: projectForm.name.trim(),
      brandName: projectForm.brandName || "",
      recipientAddress: projectForm.recipientAddress || "",
      supportEmail: projectForm.supportEmail || "",
      supportTelegram: projectForm.supportTelegram || "",
    });
    message.success("项目已更新");
    editOpen.value = false;
    await loadProjects({ page: 1 });
  } catch (error) {
    message.error(error?.message || "更新项目失败");
  } finally {
    submitting.value = false;
  }
}

async function disableProject(projectId) {
  Modal.confirm({
    title: "确认禁用项目",
    content: "禁用后该项目不可继续下单。",
    onOk: async () => {
      await merchantApi.disableProject(projectId);
      message.success("项目已禁用");
      await loadProjects();
    },
  });
}

async function enableProject(projectId) {
  Modal.confirm({
    title: "确认启用项目",
    content: "启用后该项目可以继续下单。",
    onOk: async () => {
      await merchantApi.enableProject(projectId);
      message.success("项目已启用");
      await loadProjects();
    },
  });
}

function openProjectDetail(project) {
  detailProject.value = buildProjectDetail(project);
  detailOpen.value = true;
}

function resetProjectFilters() {
  projectFilters.keyword = "";
  projectFilters.status = "";
  projectFilters.chain = "";
  projectFilters.network = "";
  loadProjects({ page: 1 });
}

function handleProjectTableChange(pagination) {
  loadProjects({
    page: pagination.current,
    pageSize: pagination.pageSize,
  });
}

function handleWebhookTableChange(pagination) {
  loadWebhookData(selectedWebhookProject.value?.projectId, {
    page: pagination.current,
    pageSize: pagination.pageSize,
  });
}

async function showCredentialStatus(projectId) {
  try {
    const resp = await merchantApi.credentialStatus(projectId);
    credentialText.value = fmtJson(resp);
    credentialOpen.value = true;
  } catch (error) {
    message.error(error?.message || "查询凭证失败");
  }
}

async function createCredential(projectId) {
  try {
    const resp = await merchantApi.createCredential(projectId);
    credentialText.value = fmtJson(resp);
    credentialOpen.value = true;
    message.success("凭证已生成");
  } catch (error) {
    message.error(error?.message || "生成凭证失败");
  }
}

async function rotateCredential(projectId) {
  try {
    const resp = await merchantApi.rotateCredential(projectId);
    credentialText.value = fmtJson(resp);
    credentialOpen.value = true;
    message.success("凭证已轮换");
  } catch (error) {
    message.error(error?.message || "轮换凭证失败");
  }
}

async function openWebhookModal(project) {
  selectedWebhookProject.value = project;
  webhookOpen.value = true;
  webhookPagination.current = 1;
  await loadWebhookData(project.projectId, { page: 1 });
}

async function loadWebhookData(projectId, params = {}) {
  if (!projectId) return;
  webhookLoading.value = true;
  try {
    const [configResp, deliveriesResp] = await Promise.all([
      merchantApi.getWebhook(projectId).catch(() => null),
      merchantApi
        .listDeliveries(projectId, {
          page: params.page ?? webhookPagination.current,
          pageSize: params.pageSize ?? webhookPagination.pageSize,
        })
        .catch(() => ({ items: [] })),
    ]);
    webhookConfig.value = configResp;
    webhookDeliveries.value = deliveriesResp?.items || [];
    webhookPagination.current = Number(deliveriesResp?.page || 1);
    webhookPagination.pageSize = Number(deliveriesResp?.pageSize || webhookPagination.pageSize);
    webhookPagination.total = Number(deliveriesResp?.total || 0);
    webhookForm.url = configResp?.url || "";
    webhookForm.secret = "";
    webhookForm.enabled = configResp?.enabled !== false;
  } finally {
    webhookLoading.value = false;
  }
}

async function saveWebhookConfig() {
  const project = selectedWebhookProject.value;
  if (!project) return;
  if (!webhookForm.url.trim()) {
    message.warning("Webhook URL 必填");
    return;
  }
  webhookSaving.value = true;
  try {
    await merchantApi.upsertWebhook(project.projectId, {
      url: webhookForm.url.trim(),
      secret: webhookForm.secret || undefined,
      enabled: webhookForm.enabled,
    });
    message.success("Webhook 配置已保存");
    await loadWebhookData(project.projectId, { page: 1 });
  } catch (error) {
    message.error(error?.message || "Webhook 配置保存失败");
  } finally {
    webhookSaving.value = false;
  }
}

async function retryDelivery(deliveryId) {
  const project = selectedWebhookProject.value;
  if (!project) return;
  try {
    await merchantApi.retryDelivery(project.projectId, deliveryId);
    message.success("重试投递已触发");
    await loadWebhookData(project.projectId);
  } catch (error) {
    message.error(error?.message || "重试失败");
  }
}

async function sendWebhookTest() {
  const project = selectedWebhookProject.value;
  if (!project) return;
  webhookTesting.value = true;
  try {
    await merchantApi.testWebhook(project.projectId);
    message.success("Webhook 测试发送成功");
    await loadWebhookData(project.projectId, { page: 1 });
  } catch (error) {
    message.error(error?.message || "Webhook 测试发送失败");
  } finally {
    webhookTesting.value = false;
  }
}

function buildProjectDetail(project = {}) {
  return {
    projectId: project.projectId || "-",
    name: project.name || "-",
    mode: project.mode || "-",
    chain: project.chain || "-",
    network: project.network || "-",
    status: project.status || "-",
    brandName: project.brandName || "-",
    recipientAddress: project.recipientAddress || "-",
    signerAddress: project.signerAddress || "-",
    contractAddress: project.contractAddress || "-",
    supportEmail: project.supportEmail || "-",
    supportTelegram: project.supportTelegram || "-",
    createdAt: fmtDate(project.createdAt),
    updatedAt: fmtDate(project.updatedAt),
  };
}

const columns = [
  { title: "项目ID", dataIndex: "projectId", key: "projectId" },
  { title: "名称", dataIndex: "name", key: "name" },
  { title: "模式", dataIndex: "mode", key: "mode" },
  { title: "状态", dataIndex: "status", key: "status" },
  { title: "链", dataIndex: "chain", key: "chain", width: 100 },
  { title: "网络", dataIndex: "network", key: "network", width: 100 },
  { title: "合约地址", dataIndex: "contractAddress", key: "contractAddress" },
  { title: "商户支持邮箱", dataIndex: "supportEmail", key: "supportEmail", width: 220 },
  { title: "商户支持TG", dataIndex: "supportTelegram", key: "supportTelegram", width: 180 },
  { title: "创建时间", dataIndex: "createdAt", key: "createdAt" },
  { title: "操作", key: "actions", width: 180 },
];

const webhookColumns = [
  { title: "投递ID", dataIndex: "deliveryId", key: "deliveryId", width: 220 },
  { title: "事件类型", dataIndex: "eventType", key: "eventType", width: 170 },
  { title: "状态", dataIndex: "status", key: "status", width: 110 },
  { title: "尝试次数", dataIndex: "attempt", key: "attempt", width: 100 },
  { title: "响应码", dataIndex: "responseCode", key: "responseCode", width: 110 },
  { title: "错误信息", dataIndex: "errorMessage", key: "errorMessage", width: 280 },
  { title: "创建时间", dataIndex: "createdAt", key: "createdAt", width: 180 },
  { title: "送达时间", dataIndex: "deliveredAt", key: "deliveredAt", width: 180 },
  { title: "操作", key: "actions", width: 120 },
];

onMounted(async () => {
  await loadChainOptions();
  await loadProjects();
});
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <section class="page-hero page-hero--projects">
        <h2 class="page-hero-title">项目治理中心</h2>
        <p class="page-hero-desc">统一管理商户项目、凭证与状态，确保业务隔离、权限可控、配置可追踪。</p>
      </section>

      <QueryTableSection title="项目列表">
        <template #query>
          <a-form-item label="关键词">
            <a-input
              v-model:value="projectFilters.keyword"
              placeholder="项目名 / 项目ID / 合约地址"
              style="width: 280px"
              allow-clear
            />
          </a-form-item>
          <a-form-item label="状态">
            <a-select
              v-model:value="projectFilters.status"
              style="width: 140px"
              allow-clear
              :options="[
                { label: 'active', value: 'active' },
                { label: 'disabled', value: 'disabled' },
              ]"
            />
          </a-form-item>
          <a-form-item label="链">
            <a-select
              v-model:value="projectFilters.chain"
              style="width: 120px"
              allow-clear
              :options="chainList.map((item) => ({ label: item, value: item }))"
              @change="() => { projectFilters.network = ''; }"
            />
          </a-form-item>
          <a-form-item label="网络">
            <a-select
              v-model:value="projectFilters.network"
              style="width: 140px"
              allow-clear
              :options="filterNetworkList.map((item) => ({ label: item, value: item }))"
            />
          </a-form-item>
        </template>
        <template #queryActions>
          <a-button type="primary" @click="openCreateModal">新建项目</a-button>
          <a-button type="primary" @click="loadProjects({ page: 1 })">查询</a-button>
          <a-button @click="resetProjectFilters">重置</a-button>
        </template>

        <a-table
          :columns="columns"
          :data-source="projects"
          :loading="loading"
          row-key="projectId"
          :scroll="{ x: 1880 }"
          :pagination="projectPagination"
          @change="handleProjectTableChange"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'status'">
              <a-tag :color="record.status === 'active' ? 'green' : 'default'">{{ record.status }}</a-tag>
            </template>
            <template v-else-if="column.key === 'projectId'">
              <span class="mono">{{ record.projectId }}</span>
            </template>
            <template v-else-if="column.key === 'contractAddress'">
              <AddressToggleValue :value="record.contractAddress || ''" short />
            </template>
            <template v-else-if="column.key === 'createdAt'">
              {{ fmtDate(record.createdAt) }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-space>
                <a-button size="small" @click="openProjectDetail(record)">详情</a-button>
                <a-dropdown trigger="click">
                  <a-button size="small">更多</a-button>
                  <template #overlay>
                    <a-menu>
                      <a-menu-item key="edit" @click="openEditModal(record)">编辑</a-menu-item>
                      <a-menu-item key="webhook" @click="openWebhookModal(record)">Webhook</a-menu-item>
                      <a-menu-item key="credentialStatus" @click="showCredentialStatus(record.projectId)">凭证状态</a-menu-item>
                      <a-menu-item key="createCredential" @click="createCredential(record.projectId)">创建凭证</a-menu-item>
                      <a-menu-item key="rotateCredential" @click="rotateCredential(record.projectId)">轮换凭证</a-menu-item>
                      <a-menu-item
                        :key="`toggle-${record.projectId}`"
                        @click="record.status === 'active' ? disableProject(record.projectId) : enableProject(record.projectId)"
                      >
                        {{ record.status === "active" ? "禁用项目" : "启用项目" }}
                      </a-menu-item>
                    </a-menu>
                  </template>
                </a-dropdown>
              </a-space>
            </template>
          </template>
        </a-table>
      </QueryTableSection>
    </a-space>

    <FormActionModal
      v-model:open="createOpen"
      :loading="submitting"
      title="新建项目"
      ok-text="创建"
      @submit="submitCreateProject"
    >
      <a-form layout="vertical" class="form-grid">
        <a-row :gutter="[16, 0]">
          <a-col :xs="24" :md="12">
            <a-form-item label="项目名" required>
              <a-input v-model:value="projectForm.name" placeholder="例如：Demo 项目" />
            </a-form-item>
          </a-col>
          <a-col :xs="12" :md="4">
            <a-form-item label="模式">
              <a-input v-model:value="projectForm.mode" disabled />
            </a-form-item>
          </a-col>
          <a-col :xs="12" :md="4">
            <a-form-item label="链">
              <a-select
                v-model:value="projectForm.chain"
                :options="chainList.map((item) => ({ label: item, value: item }))"
                @change="() => { projectForm.network = formNetworkList[0] || ''; }"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="12" :md="4">
            <a-form-item label="网络">
              <a-select
                v-model:value="projectForm.network"
                :options="formNetworkList.map((item) => ({ label: item, value: item }))"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="品牌名称">
              <a-input v-model:value="projectForm.brandName" placeholder="可选" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="收款地址">
              <a-input v-model:value="projectForm.recipientAddress" placeholder="可选，不填默认商户钱包地址" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="商户支持邮箱">
              <a-input v-model:value="projectForm.supportEmail" placeholder="可选，例如 support@example.com" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="商户支持 Telegram">
              <a-input v-model:value="projectForm.supportTelegram" placeholder="可选，例如 @flashpay_support" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </FormActionModal>

    <FormActionModal
      v-model:open="editOpen"
      :loading="submitting"
      title="编辑项目"
      ok-text="保存"
      @submit="submitEditProject"
    >
      <a-form layout="vertical" class="form-grid">
        <a-row :gutter="[16, 0]">
          <a-col :xs="24" :md="12">
            <a-form-item label="项目名" required>
              <a-input v-model:value="projectForm.name" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="品牌名称">
              <a-input v-model:value="projectForm.brandName" placeholder="可选" />
            </a-form-item>
          </a-col>
          <a-col :xs="24">
            <a-form-item label="收款地址">
              <a-input v-model:value="projectForm.recipientAddress" placeholder="可选" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="商户支持邮箱">
              <a-input v-model:value="projectForm.supportEmail" placeholder="可选" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="商户支持 Telegram">
              <a-input v-model:value="projectForm.supportTelegram" placeholder="可选" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </FormActionModal>

    <JsonDetailModal v-model:open="credentialOpen" title="项目凭证" :value="credentialText" />
    <JsonDetailModal v-model:open="detailOpen" title="项目详情" :value="detailProject" />

    <a-modal
      v-model:open="webhookOpen"
      :title="`Webhook - ${selectedWebhookProject?.name || selectedWebhookProject?.projectId || ''}`"
      width="1080px"
      :footer="null"
      destroy-on-close
    >
      <a-space direction="vertical" size="middle" style="width: 100%">
        <a-card title="Webhook 配置" :loading="webhookLoading" :bordered="false">
          <a-form layout="vertical">
            <a-row :gutter="[16, 0]">
              <a-col :xs="24" :lg="14">
                <a-form-item label="回调 URL" required>
                  <a-input v-model:value="webhookForm.url" placeholder="https://your-domain.com/webhook" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :lg="6">
                <a-form-item label="签名密钥（留空不修改）">
                  <a-input-password v-model:value="webhookForm.secret" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :lg="4">
                <a-form-item label="启用状态">
                  <a-switch v-model:checked="webhookForm.enabled" checked-children="启用" un-checked-children="禁用" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-space>
              <a-button type="primary" :loading="webhookSaving" @click="saveWebhookConfig">保存配置</a-button>
              <a-button :loading="webhookTesting" @click="sendWebhookTest">测试发送</a-button>
              <a-button @click="loadWebhookData(selectedWebhookProject?.projectId, { page: 1 })">刷新</a-button>
            </a-space>
          </a-form>
          <a-divider />
          <a-typography-title :level="5">当前配置</a-typography-title>
          <a-descriptions bordered size="small" :column="2">
            <a-descriptions-item label="项目">{{ webhookConfigView.projectName }}</a-descriptions-item>
            <a-descriptions-item label="项目ID">
              <CopyTextValue :value="webhookConfigView.projectId" />
            </a-descriptions-item>
            <a-descriptions-item label="链路">
              {{ webhookConfigView.chain }} / {{ webhookConfigView.network }}
            </a-descriptions-item>
            <a-descriptions-item label="启用状态">
              <a-tag :color="webhookConfigView.status === '已启用' ? 'green' : webhookConfigView.status === '已禁用' ? 'orange' : 'default'">
                {{ webhookConfigView.status }}
              </a-tag>
            </a-descriptions-item>
            <a-descriptions-item label="回调地址" :span="2">
              <CopyTextValue :value="webhookConfigView.url" :short="false" />
            </a-descriptions-item>
            <a-descriptions-item label="签名密钥">{{ webhookConfigView.secret }}</a-descriptions-item>
            <a-descriptions-item label="最近更新时间">{{ webhookConfigView.updatedAt }}</a-descriptions-item>
          </a-descriptions>
        </a-card>

        <QueryTableSection title="Webhook 投递记录">
          <a-table
            :columns="webhookColumns"
            :data-source="webhookDeliveries"
            row-key="deliveryId"
            :scroll="{ x: 1460 }"
            :pagination="webhookPagination"
            @change="handleWebhookTableChange"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'deliveryId'">
                <CopyTextValue :value="record.deliveryId" />
              </template>
              <template v-else-if="column.key === 'status'">
                <a-tag
                  :color="
                    record.status === 'success'
                      ? 'green'
                      : record.status === 'failed'
                        ? 'red'
                        : 'orange'
                  "
                >
                  {{ record.status }}
                </a-tag>
              </template>
              <template v-else-if="column.key === 'responseCode'">
                {{ record.responseCode ?? "-" }}
              </template>
              <template v-else-if="column.key === 'createdAt'">
                {{ fmtDate(record.createdAt) }}
              </template>
              <template v-else-if="column.key === 'deliveredAt'">
                {{ fmtDate(record.deliveredAt) }}
              </template>
              <template v-else-if="column.key === 'actions'">
                <a-button
                  size="small"
                  :disabled="!(record.status === 'failed' || record.status === 'retrying')"
                  @click="retryDelivery(record.deliveryId)"
                >
                  重试
                </a-button>
              </template>
            </template>
          </a-table>
        </QueryTableSection>
      </a-space>
    </a-modal>
  </div>
</template>
