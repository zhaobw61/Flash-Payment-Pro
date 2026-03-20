<script setup lang="ts">
import { computed } from "vue";
import { fmtJson } from "#/utils/format";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    value?: unknown;
    width?: number | string;
  }>(),
  {
    width: 760,
  },
);

const emit = defineEmits<{
  "update:open": [value: boolean];
}>();

const text = computed(() => fmtJson(props.value));

const labelMap: Record<string, string> = {
  orderId: "订单ID",
  paymentId: "支付ID",
  paymentLinkId: "收款码ID",
  projectId: "项目ID",
  merchantId: "商户ID",
  merchantOrderNo: "商户单号",
  status: "状态",
  token: "币种",
  tokenAddress: "代币地址",
  amount: "金额",
  amountSun: "金额(SUN)",
  displayAmount: "展示金额",
  fee: "手续费",
  txHash: "交易哈希",
  contractAddress: "合约地址",
  recipient: "收款地址",
  chain: "链",
  network: "网络",
  mode: "模式",
  name: "名称",
  checkoutUrl: "收款链接",
  paymentUrl: "支付链接",
  createdAt: "创建时间",
  updatedAt: "更新时间",
  confirmedAt: "确认时间",
  deliveredAt: "投递时间",
};

function humanizeKey(key: string) {
  if (labelMap[key]) return labelMap[key];
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .replace(/^\w/, (s) => s.toUpperCase());
}

function normalizeObject(input: unknown): Record<string, unknown> {
  if (!input) return {};
  if (typeof input === "string") {
    try {
      const parsed = JSON.parse(input);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : { value: input };
    } catch {
      return { value: input };
    }
  }
  if (typeof input === "object" && !Array.isArray(input)) return input as Record<string, unknown>;
  return { value: input };
}

const fields = computed(() => {
  const obj = normalizeObject(props.value);
  return Object.entries(obj)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => ({
      key,
      label: humanizeKey(key),
      value:
        value === null
          ? "-"
          : typeof value === "object"
            ? fmtJson(value)
            : String(value),
    }));
});

function updateOpen(value: boolean) {
  emit("update:open", value);
}
</script>

<template>
  <a-modal
    :open="open"
    :title="title"
    :width="width"
    :footer="null"
    @update:open="updateOpen"
  >
    <a-empty v-if="fields.length === 0" description="暂无详情数据" />
    <a-descriptions v-else bordered :column="1" size="small">
      <a-descriptions-item v-for="item in fields" :key="item.key" :label="item.label">
        <span class="mono">{{ item.value }}</span>
      </a-descriptions-item>
    </a-descriptions>
    <a-collapse style="margin-top: 12px">
      <a-collapse-panel key="raw" header="查看原始 JSON">
        <pre class="json-block">{{ text }}</pre>
      </a-collapse-panel>
    </a-collapse>
  </a-modal>
</template>
