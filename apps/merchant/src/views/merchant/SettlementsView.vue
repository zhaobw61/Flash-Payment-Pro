<script setup>
import { message, Modal } from "ant-design-vue";
import { computed, onMounted, reactive, ref, watch } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { fmtDate } from "#/utils/format";
import AddressToggleValue from "#/views/merchant/components/AddressToggleValue.vue";
import CopyTextValue from "#/views/merchant/components/CopyTextValue.vue";
import QueryTableSection from "#/views/merchant/components/QueryTableSection.vue";
import FormActionModal from "#/views/merchant/components/FormActionModal.vue";
import JsonDetailModal from "#/views/merchant/components/JsonDetailModal.vue";
import { SHARED_PAYMENT_ABI } from "#/constants/sharedPaymentAbi";

const loading = ref(false);
const withdrawing = ref(false);
const projects = ref([]);
const chainNetworks = ref([]);
const tokenOptions = ref([]);
const balances = ref([]);
const withdrawals = ref([]);
const withdrawalDetailOpen = ref(false);
const selectedWithdrawal = ref(null);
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
  token: "",
  amount: "",
  toAddress: "",
});

function dateStr(input) {
  if (!input) return "";
  if (typeof input === "string") return input;
  if (typeof input?.format === "function") return input.format("YYYY-MM-DD");
  return "";
}

function normalizeChainFamily(chain) {
  const family = String(chain || "").trim().toLowerCase();
  if (["eth", "ethereum", "bsc", "evm"].includes(family)) return "evm";
  return "tron";
}

function normalizeCompareAddress(value) {
  return String(value || "").trim().toLowerCase();
}

function getProjectNetworkConfig(project) {
  if (!project?.chain || !project?.network) return null;
  return (
    chainNetworks.value.find((item) =>
      String(item?.chain || "").trim().toLowerCase() === String(project.chain || "").trim().toLowerCase()
      && String(item?.network || "").trim().toLowerCase() === String(project.network || "").trim().toLowerCase())
    || null
  );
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
const filterProject = computed(() =>
  projects.value.find((item) => item.projectId === filter.projectId) || null,
);
const selectedProjectFamily = computed(() => normalizeChainFamily(selectedProject.value?.chain));
const isSelectedProjectTron = computed(() =>
  String(selectedProject.value?.chain || "").trim().toLowerCase() === "tron",
);
const selectedTokenBalance = computed(() => {
  const code = String(withdrawForm.token || "").toUpperCase();
  return balances.value.find((item) => String(item.code || "").toUpperCase() === code) || null;
});
const selectedTokenMaxAmount = computed(() => String(selectedTokenBalance.value?.merchantBalance || "0"));
const settlementSummary = computed(() => {
  const gross = balances.value.reduce((sum, item) => sum + Number(item?.merchantBalance || 0), 0);
  const ownerFee = balances.value.reduce((sum, item) => sum + Number(item?.ownerFeeBalance || 0), 0);
  const total = balances.value.reduce((sum, item) => sum + Number(item?.totalContractBalance || 0), 0);
  return {
    tokenCount: balances.value.length,
    gross,
    ownerFee,
    total,
  };
});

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

async function getInjectedEvmContext(project) {
  const ethereum = window?.ethereum;
  if (!ethereum?.request) {
    throw new Error("请先安装并连接 MetaMask、OKX Wallet 或 TokenPocket");
  }
  const { ethers } = await import("ethers");
  const networkConfig = getProjectNetworkConfig(project);
  const provider = new ethers.BrowserProvider(ethereum, "any");
  await ethereum.request({ method: "eth_requestAccounts" });
  const chainIdHex = String(await ethereum.request({ method: "eth_chainId" }) || "").trim().toLowerCase();
  const expectedChainId = String(networkConfig?.chainId || "").trim();
  const expectedChainIdHex = expectedChainId ? `0x${BigInt(expectedChainId).toString(16)}` : "";
  if (expectedChainIdHex && chainIdHex && expectedChainIdHex.toLowerCase() !== chainIdHex) {
    throw new Error(`当前钱包网络不匹配，请切换到 ${project?.chain || ""} / ${project?.network || ""}`);
  }
  const signer = await provider.getSigner();
  const walletAddress = String(await signer.getAddress() || "").trim();
  if (!walletAddress) {
    throw new Error("未检测到 EVM 钱包地址");
  }
  return { ethers, provider, signer, walletAddress };
}

async function loadProjects() {
  const resp = await merchantApi.listProjects({ page: 1, pageSize: 200 });
  projects.value = (resp?.items || []).filter((x) => x.status === "active");
  if (!filter.projectId && projects.value[0]?.projectId) filter.projectId = projects.value[0].projectId;
  if (!withdrawForm.projectId && projects.value[0]?.projectId) withdrawForm.projectId = projects.value[0].projectId;
}

async function loadChainNetworks() {
  const resp = await merchantApi.listChainNetworks({ includeInactive: false });
  chainNetworks.value = resp?.items || [];
}

async function loadTokens(scope = {}) {
  const resp = await merchantApi.getSystemTokens({
    chain: scope.chain || undefined,
    network: scope.network || undefined,
  });
  tokenOptions.value = resp?.items || [];
  if (!tokenOptions.value.some((item) => item.code === withdrawForm.token)) {
    withdrawForm.token = tokenOptions.value[0]?.code || "";
  }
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
  withdrawForm.token = tokenOptions.value[0]?.code || "";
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

    const family = normalizeChainFamily(selectedProject.value?.chain);
    let txid = "";
    let walletAddress = "";

    if (family === "evm") {
      const { ethers, signer, walletAddress: connectedWallet } = await getInjectedEvmContext(selectedProject.value);
      walletAddress = connectedWallet;
      if (
        withdrawForm.toAddress
        && normalizeCompareAddress(withdrawForm.toAddress) !== normalizeCompareAddress(walletAddress)
      ) {
        throw new Error("当前合约提现仅支持提到发起钱包，请留空或填写当前已连接的钱包地址");
      }
      const contract = new ethers.Contract(projectContractAddress, SHARED_PAYMENT_ABI, signer);
      const tx = isNative
        ? await contract.withdrawTRX(amountSun)
        : await contract.withdrawToken(tokenAddress, amountSun);
      const receipt = await tx.wait();
      txid = String(receipt?.hash || tx?.hash || "").trim();
    } else {
      const tronWeb = await getInjectedTronWeb();
      walletAddress = String(tronWeb?.defaultAddress?.base58 || "").trim();
      if (
        withdrawForm.toAddress
        && normalizeCompareAddress(withdrawForm.toAddress) !== normalizeCompareAddress(walletAddress)
      ) {
        throw new Error("当前合约提现仅支持提到发起钱包，请留空或填写当前已连接的钱包地址");
      }
      const contract = await tronWeb.contract(SHARED_PAYMENT_ABI, projectContractAddress);
      txid = isNative
        ? await contract.withdrawTRX(amountSun).send({ feeLimit: 100_000_000 })
        : await contract.withdrawToken(tokenAddress, amountSun).send({ feeLimit: 100_000_000 });
    }

    if (!txid) {
      throw new Error("未获取到链上交易哈希");
    }

    const resp = await merchantApi.createSettlementWithdraw({
      txid,
      projectId: withdrawForm.projectId || undefined,
      token: withdrawForm.token || undefined,
      tokenAddress: tokenAddress || undefined,
      amount: withdrawForm.amount,
      amountSun,
      toAddress: walletAddress || undefined,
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

function openWithdrawalDetail(record) {
  selectedWithdrawal.value = {
    withdrawalId: record.withdrawalId || "-",
    projectId: record.projectId || "-",
    chain: record.chain || filterProject.value?.chain || "-",
    network: record.network || filterProject.value?.network || "-",
    token: record.token || "-",
    tokenAddress: record.tokenAddress || "-",
    amount: record.amount || "-",
    amountSun: record.amountSun || "-",
    status: record.status || "-",
    source: record.source || "-",
    walletAddress: record.walletAddress || "-",
    toAddress: record.toAddress || "-",
    txid: record.txid || "-",
    createdAt: fmtDate(record.createdAt),
    updatedAt: fmtDate(record.updatedAt),
    confirmedAt: fmtDate(record.confirmedAt),
  };
  withdrawalDetailOpen.value = true;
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
  { title: "链", dataIndex: "chain", key: "chain", width: 90 },
  { title: "网络", dataIndex: "network", key: "network", width: 110 },
  { title: "币种", dataIndex: "token", key: "token", width: 100 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 120 },
  { title: "状态", dataIndex: "status", key: "status", width: 120 },
  { title: "来源", dataIndex: "source", key: "source", width: 120 },
  { title: "到账地址", dataIndex: "toAddress", key: "toAddress", width: 240 },
  { title: "交易哈希", dataIndex: "txid", key: "txid", width: 320 },
  { title: "创建时间", dataIndex: "createdAt", key: "createdAt", width: 180 },
  { title: "操作", key: "actions", width: 120 },
];

onMounted(async () => {
  await loadChainNetworks();
  await loadProjects();
  await loadTokens({
    chain: selectedProject.value?.chain,
    network: selectedProject.value?.network,
  });
  await refreshAll();
});

watch(
  () => withdrawForm.projectId,
  () => {
    loadTokens({
      chain: selectedProject.value?.chain,
      network: selectedProject.value?.network,
    });
  },
);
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

        <a-row :gutter="[16, 16]" style="margin-bottom: 16px">
          <a-col :xs="24" :md="8">
            <a-card size="small">
              <div class="text-xs text-gray-500">币种数</div>
              <div class="text-2xl font-semibold">{{ settlementSummary.tokenCount }}</div>
            </a-card>
          </a-col>
          <a-col :xs="24" :md="8">
            <a-card size="small">
              <div class="text-xs text-gray-500">可提现合计</div>
              <div class="text-2xl font-semibold">{{ settlementSummary.gross }}</div>
            </a-card>
          </a-col>
          <a-col :xs="24" :md="8">
            <a-card size="small">
              <div class="text-xs text-gray-500">合约总余额合计</div>
              <div class="text-2xl font-semibold">{{ settlementSummary.total }}</div>
            </a-card>
          </a-col>
        </a-row>

        <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
          <a-descriptions-item label="当前项目">
            {{ filterProject?.name || filter.projectId || settlementContext.projectId || "全部项目" }}
          </a-descriptions-item>
          <a-descriptions-item label="链路">
            {{ filterProject?.chain || "-" }} / {{ filterProject?.network || "-" }}
          </a-descriptions-item>
          <a-descriptions-item label="项目合约">
            <AddressToggleValue :value="settlementContext.contractAddress || ''" short />
          </a-descriptions-item>
          <a-descriptions-item label="商户钱包">
            <AddressToggleValue :value="settlementContext.merchantWallet || ''" short />
          </a-descriptions-item>
        </a-descriptions>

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
          :scroll="{ x: 1840 }"
          :pagination="withdrawalPagination"
          @change="handleTableChange"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="['withdrawalId', 'projectId', 'txid'].includes(column.key)">
              <CopyTextValue :value="record[column.key] || '-'" />
            </template>
            <template v-else-if="column.key === 'chain'">
              <a-tag color="blue">{{ String(record.chain || '-').toUpperCase() }}</a-tag>
            </template>
            <template v-else-if="column.key === 'network'">
              <a-tag color="purple">{{ String(record.network || '-').toUpperCase() }}</a-tag>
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
            <template v-else-if="column.key === 'actions'">
              <a-button size="small" @click="openWithdrawalDetail(record)">详情</a-button>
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
            <a-form-item label="链路上下文">
              <a-input :value="selectedProject ? `${selectedProject.chain || '-'} / ${selectedProject.network || '-'}` : '-'" disabled />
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
        :message="selectedProjectFamily === 'evm' ? 'EVM 钱包提醒' : 'Tron 钱包提醒'"
        :description="selectedProjectFamily === 'evm'
          ? '提现会通过当前商户钱包（MetaMask / OKX Wallet / TokenPocket）直接发起链上交易，实际到账地址始终为发起钱包。'
          : '提现会通过当前商户钱包（TronLink / TokenPocket）直接发起链上交易，实际到账地址始终为发起钱包。'"
      />
    </FormActionModal>

    <JsonDetailModal v-model:open="withdrawalDetailOpen" title="提现详情" :value="selectedWithdrawal" />
  </div>
</template>
