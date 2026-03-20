<script setup>
import { message } from "ant-design-vue";
import { onMounted, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import StatCard from "#/views/merchant/components/StatCard.vue";
import { fmtDate } from "#/utils/format";
import { SHARED_PAYMENT_ABI } from "#/constants/sharedPaymentAbi";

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
const activeProjects = ref([]);
const contractProjectId = ref("");
const contractInsight = ref({
  projectId: "",
  projectName: "",
  contractAddress: "",
  merchantWallet: "",
  items: [],
});
const contractConfigLoading = ref(false);
const contractConfig = ref({
  paused: null,
  paymentFeeRate: "",
  withdrawFeeRate: "",
  merchantPaymentRate: "",
  merchantWithdrawRate: "",
  merchantPaymentCustomEnabled: false,
  merchantWithdrawCustomEnabled: false,
  bpsDenominator: "10000",
  nativeToken: "",
});

function asTupleValue(tuple, index, key) {
  if (Array.isArray(tuple)) return tuple[index];
  if (tuple && typeof tuple === "object") return tuple[key];
  return "";
}

function bpsToPercentText(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "-";
  return `${(num / 100).toFixed(2)}%`;
}

function toDisplayAddress(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const hex = /^41[0-9a-fA-F]{40}$/.test(raw)
    ? raw
    : /^0x[0-9a-fA-F]{40}$/.test(raw)
      ? `41${raw.slice(2)}`
      : "";
  if (!hex) return raw;
  try {
    const tronWeb = window?.tronWeb || window?.tronLink?.tronWeb;
    const base58 = String(tronWeb?.address?.fromHex?.(hex) || "").trim();
    return base58 || raw;
  } catch {
    return raw;
  }
}

async function getReadTronWeb() {
  const tronWeb = window?.tronWeb || window?.tronLink?.tronWeb;
  if (!tronWeb) throw new Error("未检测到 Tron 钱包环境（TronLink）");
  return tronWeb;
}

async function load() {
  loading.value = true;
  try {
    const [projectsResp, activeProjectsResp, pendingOrdersResp, confirmedOrdersResp, paymentsResp, linksResp, listenerResp] = await Promise.all([
      merchantApi.listProjects({ page: 1, pageSize: 1 }),
      merchantApi.listProjects({ status: "active", page: 1, pageSize: 20 }),
      merchantApi.listOrders({ status: "pending", page: 1, pageSize: 1 }),
      merchantApi.listOrders({ status: "confirmed", page: 1, pageSize: 1 }),
      merchantApi.listPayments({ page: 1, pageSize: 1 }),
      merchantApi.listPaymentLinks({ page: 1, pageSize: 1 }),
      merchantApi.getListenerStatus().catch(() => null),
    ]);

    stats.value = {
      projects: Number(projectsResp?.total || 0),
      activeProjects: Number(activeProjectsResp?.total || 0),
      pendingOrders: Number(pendingOrdersResp?.total || 0),
      confirmedOrders: Number(confirmedOrdersResp?.total || 0),
      payments: Number(paymentsResp?.total || 0),
      paymentLinks: Number(linksResp?.total || 0),
    };
    listener.value = listenerResp;

    const firstActiveProject = activeProjectsResp?.items?.[0] || null;
    activeProjects.value = activeProjectsResp?.items || [];
    if (!contractProjectId.value && firstActiveProject?.projectId) {
      contractProjectId.value = firstActiveProject.projectId;
    }
    await loadContractInsight();
  } catch (error) {
    message.error(error?.message || "加载仪表盘失败");
  } finally {
    loading.value = false;
  }
}

onMounted(load);

async function loadContractInsight() {
  const currentProject = (activeProjects.value || []).find((item) => item.projectId === contractProjectId.value) || null;
  if (!currentProject?.projectId) {
    contractInsight.value = {
      projectId: "",
      projectName: "",
      contractAddress: "",
      merchantWallet: "",
      items: [],
    };
    return;
  }

  try {
    const balanceResp = await merchantApi.getSettlementBalances({
      projectId: currentProject.projectId,
    });
    contractInsight.value = {
      projectId: currentProject.projectId,
      projectName: currentProject.name || "",
      contractAddress: String(balanceResp?.contractAddress || currentProject.contractAddress || ""),
      merchantWallet: String(balanceResp?.merchantWallet || currentProject.recipientAddress || ""),
      items: balanceResp?.items || [],
    };
    await loadContractConfig();
  } catch (error) {
    contractInsight.value = {
      projectId: currentProject.projectId,
      projectName: currentProject.name || "",
      contractAddress: currentProject.contractAddress || "",
      merchantWallet: currentProject.recipientAddress || "",
      items: [],
    };
    message.error(error?.message || "加载合约资金概览失败");
  }
}

async function loadContractConfig() {
  const contractAddress = String(contractInsight.value.contractAddress || "").trim();
  const merchantWallet = String(contractInsight.value.merchantWallet || "").trim();
  if (!contractAddress || !merchantWallet) {
    contractConfig.value = {
      paused: null,
      paymentFeeRate: "",
      withdrawFeeRate: "",
      merchantPaymentRate: "",
      merchantWithdrawRate: "",
      merchantPaymentCustomEnabled: false,
      merchantWithdrawCustomEnabled: false,
      bpsDenominator: "10000",
      nativeToken: "",
    };
    return;
  }

  contractConfigLoading.value = true;
  try {
    const tronWeb = await getReadTronWeb();
    const contract = await tronWeb.contract(SHARED_PAYMENT_ABI, contractAddress);
    const [
      paused,
      paymentFeeRate,
      withdrawFeeRate,
      bpsDenominator,
      nativeToken,
      merchantPaymentRateTuple,
      merchantWithdrawRateTuple,
    ] = await Promise.all([
      contract.paused().call(),
      contract.paymentFeeRate().call(),
      contract.withdrawFeeRate().call(),
      contract.BPS_DENOMINATOR().call(),
      contract.NATIVE_TOKEN().call(),
      contract.getMerchantPaymentFeeRate(merchantWallet).call(),
      contract.getMerchantWithdrawFeeRate(merchantWallet).call(),
    ]);

    contractConfig.value = {
      paused: Boolean(paused),
      paymentFeeRate: String(paymentFeeRate || "0"),
      withdrawFeeRate: String(withdrawFeeRate || "0"),
      merchantPaymentRate: String(asTupleValue(merchantPaymentRateTuple, 2, "effectiveRate") || "0"),
      merchantWithdrawRate: String(asTupleValue(merchantWithdrawRateTuple, 2, "effectiveRate") || "0"),
      merchantPaymentCustomEnabled: Boolean(asTupleValue(merchantPaymentRateTuple, 0, "enabled")),
      merchantWithdrawCustomEnabled: Boolean(asTupleValue(merchantWithdrawRateTuple, 0, "enabled")),
      bpsDenominator: String(bpsDenominator || "10000"),
      nativeToken: String(nativeToken || ""),
    };
  } catch (error) {
    message.error(error?.message || "读取合约配置失败");
  } finally {
    contractConfigLoading.value = false;
  }
}

const contractColumns = [
  { title: "币种", dataIndex: "code", key: "code", width: 100 },
  { title: "商户可提现", dataIndex: "merchantBalance", key: "merchantBalance", width: 150 },
  { title: "合约总余额", dataIndex: "totalContractBalance", key: "totalContractBalance", width: 150 },
  { title: "手续费池", dataIndex: "ownerFeeBalance", key: "ownerFeeBalance", width: 150 },
];
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <section class="page-hero page-hero--dashboard">
        <h2 class="page-hero-title">商户运营仪表盘</h2>
        <p class="page-hero-desc">聚合查看项目、订单、支付与监听状态，快速掌握收款链路健康度。</p>
      </section>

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
            <a-tag :color="listener?.running ? 'green' : 'red'">
              {{ listener?.running ? "运行中" : "已停止" }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="网络">
            {{ listener?.network || "nile" }}
          </a-descriptions-item>
          <a-descriptions-item label="合约地址">
            <span class="mono">{{ toDisplayAddress(listener?.contractAddress) || "-" }}</span>
          </a-descriptions-item>
          <a-descriptions-item label="最近区块">
            {{ listener?.lastScannedBlock || "-" }}
          </a-descriptions-item>
          <a-descriptions-item label="最近链上时间">
            {{ fmtDate(listener?.lastTimestamp) }}
          </a-descriptions-item>
        </a-descriptions>
      </a-card>

      <a-card title="合约资金概览（链上实时查询）" :loading="loading">
        <template #extra>
          <a-space>
            <a-select
              v-model:value="contractProjectId"
              style="width: 280px"
              placeholder="选择项目查看合约资金"
              :options="activeProjects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
              @change="loadContractInsight"
            />
            <a-button @click="loadContractInsight">刷新</a-button>
          </a-space>
        </template>
        <a-descriptions bordered :column="2" size="small" style="margin-bottom: 12px">
          <a-descriptions-item label="当前项目">
            {{ contractInsight.projectName || contractInsight.projectId || "-" }}
          </a-descriptions-item>
          <a-descriptions-item label="项目ID">
            <span class="mono">{{ contractInsight.projectId || "-" }}</span>
          </a-descriptions-item>
          <a-descriptions-item label="合约地址">
            <span class="mono">{{ toDisplayAddress(contractInsight.contractAddress) || "-" }}</span>
          </a-descriptions-item>
          <a-descriptions-item label="商户钱包">
            <span class="mono">{{ toDisplayAddress(contractInsight.merchantWallet) || "-" }}</span>
          </a-descriptions-item>
        </a-descriptions>

        <a-empty v-if="!contractInsight.items.length" description="暂无可展示的链上合约资金信息" />
        <a-table
          v-else
          size="small"
          :columns="contractColumns"
          :data-source="contractInsight.items"
          row-key="code"
          :pagination="false"
          :scroll="{ x: 620 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'code'">
              <a-tag :color="record.isNative ? 'blue' : 'green'">{{ record.code }}</a-tag>
            </template>
          </template>
        </a-table>
      </a-card>

      <a-card title="合约配置读取（商户可见）" :loading="contractConfigLoading">
        <template #extra>
          <a-button @click="loadContractConfig">刷新配置</a-button>
        </template>
        <a-descriptions bordered :column="2" size="small">
          <a-descriptions-item label="合约状态">
            <a-tag :color="contractConfig.paused ? 'red' : 'green'">
              {{ contractConfig.paused ? "已暂停" : "运行中" }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="当前商户地址">
            <span class="mono">{{ contractInsight.merchantWallet || "-" }}</span>
          </a-descriptions-item>
          <a-descriptions-item label="费率分母">
            {{ contractConfig.bpsDenominator || "10000" }}
          </a-descriptions-item>
          <a-descriptions-item label="全局支付费率">
            {{ contractConfig.paymentFeeRate || "0" }} bps（{{ bpsToPercentText(contractConfig.paymentFeeRate) }}）
          </a-descriptions-item>
          <a-descriptions-item label="全局提现费率">
            {{ contractConfig.withdrawFeeRate || "0" }} bps（{{ bpsToPercentText(contractConfig.withdrawFeeRate) }}）
          </a-descriptions-item>
          <a-descriptions-item label="商户生效支付费率">
            {{ contractConfig.merchantPaymentRate || "0" }} bps（{{ bpsToPercentText(contractConfig.merchantPaymentRate) }})
            <a-tag style="margin-left: 8px" :color="contractConfig.merchantPaymentCustomEnabled ? 'blue' : 'default'">
              {{ contractConfig.merchantPaymentCustomEnabled ? "商户覆盖" : "继承全局" }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="商户生效提现费率">
            {{ contractConfig.merchantWithdrawRate || "0" }} bps（{{ bpsToPercentText(contractConfig.merchantWithdrawRate) }})
            <a-tag style="margin-left: 8px" :color="contractConfig.merchantWithdrawCustomEnabled ? 'blue' : 'default'">
              {{ contractConfig.merchantWithdrawCustomEnabled ? "商户覆盖" : "继承全局" }}
            </a-tag>
          </a-descriptions-item>
        </a-descriptions>
      </a-card>
    </a-space>
  </div>
</template>
