<script setup>
import { message, Modal } from "ant-design-vue";
import { computed, onMounted, reactive, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { fmtDate } from "#/utils/format";
import AddressToggleValue from "#/views/merchant/components/AddressToggleValue.vue";
import CopyTextValue from "#/views/merchant/components/CopyTextValue.vue";
import QueryTableSection from "#/views/merchant/components/QueryTableSection.vue";
import FormActionModal from "#/views/merchant/components/FormActionModal.vue";
import { SHARED_PAYMENT_ABI } from "#/constants/sharedPaymentAbi";

const loading = ref(false);
const withdrawing = ref(false);
const projects = ref([]);
const tokenOptions = ref([]);
const balances = ref([]);
const withdrawals = ref([]);
const settlementContext = ref({
  contractAddress: "",
  merchantWallet: "",
  projectId: "",
});

const filter = reactive({
  projectId: "",
  status: "",
  token: "",
  source: "",
  txid: "",
  toAddress: "",
  dateRange: [],
});

const withdrawalPagination = reactive({
  current: 1,
  pageSize: 10,
  total: 0,
  showSizeChanger: true,
  showTotal: (total) => `共 ${total} 条`,
});

const withdrawOpen = ref(false);
const withdrawForm = reactive({
  projectId: "",
  token: "TRX",
  amount: "",
  toAddress: "",
});

function dateStr(input) {
  if (!input) return "";
  if (typeof input === "string") return input;
  if (typeof input?.format === "function") return input.format("YYYY-MM-DD");
  return "";
}

const tokenSelectOptions = computed(() =>
  tokenOptions.value.map((item) => ({
    label: item.isNative ? `${item.code}（原生）` : `${item.code}（${item.name || item.symbol || "Token"}）`,
    value: item.code,
  })),
);

const selectedTokenOption = computed(() =>
  tokenOptions.value.find((item) => item.code === withdrawForm.token),
);
const selectedProject = computed(() =>
  projects.value.find((item) => item.projectId === withdrawForm.projectId),
);
const selectedTokenBalance = computed(() => {
  const code = String(withdrawForm.token || "").toUpperCase();
  return balances.value.find((item) => String(item.code || "").toUpperCase() === code) || null;
});
const selectedTokenMaxAmount = computed(() => String(selectedTokenBalance.value?.merchantBalance || "0"));

function toUnits(value, decimals) {
  const text = String(value || "").trim();
  if (!text || Number(text) <= 0) return "";
  const [wholeRaw, fractionRaw = ""] = text.split(".");
  const whole = wholeRaw.replace(/^0+(?=\d)/, "") || "0";
  const frac = `${fractionRaw}${"0".repeat(decimals)}`.slice(0, decimals);
  const units = `${whole}${frac}`.replace(/^0+(?=\d)/, "");
  return units || "0";
}

async function getInjectedTronWeb() {
  if (window?.tronLink && !window.tronLink.ready && typeof window.tronLink.request === "function") {
    await window.tronLink.request({ method: "tron_requestAccounts" });
  }
  const tronWeb = window?.tronWeb;
  const walletAddress = tronWeb?.defaultAddress?.base58;
  if (!tronWeb || !walletAddress) {
    throw new Error("请先安装并连接 TronLink 钱包");
  }
  return tronWeb;
}

async function loadProjects() {
  const resp = await merchantApi.listProjects({ page: 1, pageSize: 200 });
  projects.value = (resp?.items || []).filter((x) => x.status === "active");
  if (!filter.projectId && projects.value[0]?.projectId) filter.projectId = projects.value[0].projectId;
  if (!withdrawForm.projectId && projects.value[0]?.projectId) withdrawForm.projectId = projects.value[0].projectId;
}

async function loadTokens() {
  const resp = await merchantApi.getSystemTokens();
  tokenOptions.value = resp?.items || [];
}

async function loadBalances() {
  loading.value = true;
  try {
    const resp = await merchantApi.getSettlementBalances({
      projectId: filter.projectId || undefined,
    });
    settlementContext.value = {
      contractAddress: String(resp?.contractAddress || ""),
      merchantWallet: String(resp?.merchantWallet || ""),
      projectId: String(resp?.projectId || ""),
    };
    balances.value = resp?.items || [];
  } catch (error) {
    message.error(error?.message || "加载可提现余额失败");
  } finally {
    loading.value = false;
  }
}

async function loadWithdrawals(params = {}) {
  loading.value = true;
  try {
    const [dateFromRaw, dateToRaw] = filter.dateRange || [];
    const resp = await merchantApi.listSettlementWithdrawals({
      projectId: filter.projectId || undefined,
      status: filter.status || undefined,
      token: filter.token || undefined,
      source: filter.source || undefined,
      txid: filter.txid || undefined,
      toAddress: filter.toAddress || undefined,
      dateFrom: dateStr(dateFromRaw) || undefined,
      dateTo: dateStr(dateToRaw) || undefined,
      page: params.page ?? withdrawalPagination.current,
      pageSize: params.pageSize ?? withdrawalPagination.pageSize,
    });
    withdrawals.value = (resp?.items || []).filter((item) => item && typeof item === "object");
    withdrawalPagination.current = Number(resp?.page || 1);
    withdrawalPagination.pageSize = Number(resp?.pageSize || withdrawalPagination.pageSize);
    withdrawalPagination.total = Number(resp?.total || 0);
  } catch (error) {
    message.error(error?.message || "加载提现记录失败");
  } finally {
    loading.value = false;
  }
}

async function refreshAll() {
  await Promise.all([loadBalances(), loadWithdrawals({ page: 1 })]);
}

function openWithdrawModal() {
  withdrawForm.projectId = filter.projectId || projects.value[0]?.projectId || "";
  withdrawForm.token = tokenOptions.value[0]?.code || "TRX";
  withdrawForm.amount = "";
  withdrawForm.toAddress = "";
  withdrawOpen.value = true;
}

function openWithdrawByToken(tokenCode) {
  withdrawForm.projectId = filter.projectId || projects.value[0]?.projectId || "";
  withdrawForm.token = tokenCode;
  withdrawForm.amount = String(
    balances.value.find((item) => String(item.code || "").toUpperCase() === String(tokenCode || "").toUpperCase())
      ?.merchantBalance || "",
  );
  withdrawForm.toAddress = "";
  withdrawOpen.value = true;
}

function fillMaxAmount() {
  const maxAmount = String(selectedTokenBalance.value?.merchantBalance || "").trim();
  if (!maxAmount || maxAmount === "0") {
    message.warning("当前币种暂无可提现余额");
    return;
  }
  withdrawForm.amount = maxAmount;
}

async function submitWithdraw() {
  if (!withdrawForm.amount) {
    message.warning("请输入提现金额");
    return;
  }
  const maxAmount = Number(selectedTokenMaxAmount.value || 0);
  const requestAmount = Number(withdrawForm.amount || 0);
  if (!Number.isFinite(requestAmount) || requestAmount <= 0) {
    message.warning("提现金额无效");
    return;
  }
  if (requestAmount > maxAmount) {
    message.warning("提现金额超过当前可提现余额");
    return;
  }
  withdrawing.value = true;
  try {
    const tronWeb = await getInjectedTronWeb();
    const token = selectedTokenOption.value;
    const decimals = Number(token?.decimals || 6);
    const amountSun = toUnits(withdrawForm.amount, decimals);
    if (!amountSun || amountSun === "0") {
      throw new Error("提现金额无效");
    }

    const isNative = Boolean(token?.isNative || withdrawForm.token === "TRX");
    const tokenAddress = String(token?.contractAddress || "").trim();
    if (!isNative && !tokenAddress) {
      throw new Error("代币地址缺失，无法发起提现");
    }

    const projectContractAddress =
      String(selectedProject.value?.contractAddress || "").trim() ||
      String(settlementContext.value.contractAddress || "").trim();
    if (!projectContractAddress) {
      throw new Error("项目合约地址缺失，无法发起提现");
    }

    const contract = await tronWeb.contract(SHARED_PAYMENT_ABI, projectContractAddress);
    const txid = isNative
      ? await contract.withdrawTRX(amountSun).send({ feeLimit: 100_000_000 })
      : await contract.withdrawToken(tokenAddress, amountSun).send({ feeLimit: 100_000_000 });

    const resp = await merchantApi.createSettlementWithdraw({
      txid,
      projectId: withdrawForm.projectId || undefined,
      token: withdrawForm.token || undefined,
      tokenAddress: tokenAddress || undefined,
      amount: withdrawForm.amount,
      amountSun,
      toAddress: withdrawForm.toAddress || undefined,
      status: "submitted",
    });
    withdrawOpen.value = false;
    Modal.success({
      title: "提现请求已提交",
      content: `提现单号：${resp?.withdrawalId || "-"}\n交易哈希：${resp?.txid || "-"}`,
    });
    await refreshAll();
  } catch (error) {
    message.error(error?.message || "提现失败");
  } finally {
    withdrawing.value = false;
  }
}

function resetFilters() {
  filter.status = "";
  filter.token = "";
  filter.source = "";
  filter.txid = "";
  filter.toAddress = "";
  filter.dateRange = [];
  loadWithdrawals({ page: 1 });
}

function handleTableChange(pagination) {
  loadWithdrawals({
    page: pagination.current,
    pageSize: pagination.pageSize,
  });
}

const balanceColumns = [
  { title: "币种", dataIndex: "code", key: "code", width: 120 },
  { title: "可提现余额", dataIndex: "merchantBalance", key: "merchantBalance", width: 180 },
  { title: "手续费池余额", dataIndex: "ownerFeeBalance", key: "ownerFeeBalance", width: 180 },
  { title: "合约总余额", dataIndex: "totalContractBalance", key: "totalContractBalance", width: 180 },
  { title: "代币地址", dataIndex: "contractAddress", key: "contractAddress", width: 320 },
  { title: "操作", key: "actions", width: 140 },
];

const withdrawalColumns = [
  { title: "提现单号", dataIndex: "withdrawalId", key: "withdrawalId", width: 220 },
  { title: "项目ID", dataIndex: "projectId", key: "projectId", width: 180 },
  { title: "币种", dataIndex: "token", key: "token", width: 100 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 120 },
  { title: "状态", dataIndex: "status", key: "status", width: 120 },
  { title: "交易哈希", dataIndex: "txid", key: "txid", width: 320 },
  { title: "创建时间", dataIndex: "createdAt", key: "createdAt", width: 180 },
];

onMounted(async () => {
  await loadProjects();
  await loadTokens();
  await refreshAll();
});
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <section class="page-hero page-hero--payments">
        <h2 class="page-hero-title">提现中心</h2>
        <p class="page-hero-desc">查看可提余额、发起提现并跟踪提现记录，完成商户收款闭环。</p>
      </section>

      <QueryTableSection title="可提现余额">
        <template #query>
          <a-form-item label="项目">
            <a-select
              v-model:value="filter.projectId"
              allow-clear
              placeholder="按项目查看"
              style="width: 280px"
              :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
            />
          </a-form-item>
        </template>
        <template #queryActions>
          <a-button type="primary" @click="loadBalances">查询余额</a-button>
          <a-button type="primary" @click="openWithdrawModal">发起提现</a-button>
        </template>

        <a-table :columns="balanceColumns" :data-source="balances" :loading="loading" row-key="code" :scroll="{ x: 980 }">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'code'">
              <a-tag :color="record.isNative ? 'blue' : 'green'">{{ record.code }}</a-tag>
            </template>
            <template v-else-if="column.key === 'contractAddress'">
              <AddressToggleValue v-if="!record.isNative" :value="record.contractAddress || ''" short />
              <span v-else class="mono">-</span>
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-button
                size="small"
                type="primary"
                ghost
                :disabled="Number(record.merchantBalance || 0) <= 0"
                @click="openWithdrawByToken(record.code)"
              >
                全部提现
              </a-button>
            </template>
          </template>
        </a-table>
      </QueryTableSection>

      <QueryTableSection title="提现记录">
        <template #query>
          <a-form-item label="状态">
            <a-select
              v-model:value="filter.status"
              allow-clear
              style="width: 140px"
              :options="[
                { label: 'confirmed', value: 'confirmed' },
                { label: 'submitted', value: 'submitted' },
                { label: 'processing', value: 'processing' },
                { label: 'failed', value: 'failed' },
              ]"
            />
          </a-form-item>
          <a-form-item label="币种">
            <a-select v-model:value="filter.token" allow-clear style="width: 140px" :options="tokenSelectOptions" />
          </a-form-item>
          <a-form-item label="时间范围">
            <a-range-picker v-model:value="filter.dateRange" style="width: 280px" />
          </a-form-item>
          <a-form-item label="来源">
            <a-select
              v-model:value="filter.source"
              allow-clear
              placeholder="来源"
              style="width: 150px"
              :options="[
                { label: 'api', value: 'api' },
                { label: 'scanner', value: 'scanner' },
                { label: 'admin_console', value: 'admin_console' },
              ]"
            />
          </a-form-item>
          <a-form-item label="交易哈希">
            <a-input v-model:value="filter.txid" allow-clear placeholder="按 txid 筛选" style="width: 240px" />
          </a-form-item>
          <a-form-item label="到账地址">
            <a-input v-model:value="filter.toAddress" allow-clear placeholder="按到账地址筛选" style="width: 240px" />
          </a-form-item>
        </template>
        <template #queryActions>
          <a-button type="primary" @click="loadWithdrawals({ page: 1 })">查询</a-button>
          <a-button @click="resetFilters">重置</a-button>
        </template>

        <a-table
          :columns="withdrawalColumns"
          :data-source="withdrawals"
          :loading="loading"
          :row-key="(record) => record.withdrawalId || record.eventKey || record.txid || record._id"
          :scroll="{ x: 1500 }"
          :pagination="withdrawalPagination"
          @change="handleTableChange"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="['withdrawalId', 'projectId', 'txid'].includes(column.key)">
              <CopyTextValue :value="record[column.key] || '-'" />
            </template>
            <template v-else-if="column.key === 'toAddress'">
              <AddressToggleValue :value="record.toAddress || ''" short />
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="record.status === 'submitted' ? 'green' : record.status === 'failed' ? 'red' : 'orange'">
                {{ record.status }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'createdAt'">
              {{ fmtDate(record.createdAt) }}
            </template>
          </template>
        </a-table>
      </QueryTableSection>
    </a-space>

    <FormActionModal
      v-model:open="withdrawOpen"
      title="发起提现"
      :loading="withdrawing"
      ok-text="提交提现"
      @submit="submitWithdraw"
    >
      <a-form layout="vertical">
        <a-row :gutter="[16, 0]">
          <a-col :xs="24" :md="12">
            <a-form-item label="项目">
              <a-select
                v-model:value="withdrawForm.projectId"
                allow-clear
                :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="币种" required>
              <a-select v-model:value="withdrawForm.token" :options="tokenSelectOptions" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="提现金额" required>
              <a-input
                v-model:value="withdrawForm.amount"
                placeholder="例如：12.5"
                :addon-after="selectedTokenOption?.code || ''"
              />
              <a-space style="margin-top: 8px">
                <a-button size="small" @click="fillMaxAmount">MAX</a-button>
                <span class="text-xs text-gray-500">
                  当前可提：
                  <span class="mono">{{ selectedTokenMaxAmount }}</span>
                  {{ selectedTokenOption?.code || "" }}
                </span>
              </a-space>
            </a-form-item>
          </a-col>
          <a-col :xs="24" :md="12">
            <a-form-item label="到账地址（可选）">
              <a-input v-model:value="withdrawForm.toAddress" placeholder="不填默认当前商户钱包地址" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
      <a-alert
        type="info"
        show-icon
        message="注意"
        description="提现会通过当前商户钱包（TronLink）直接发起链上交易，服务端仅保存提现记录。"
      />
    </FormActionModal>
  </div>
</template>
