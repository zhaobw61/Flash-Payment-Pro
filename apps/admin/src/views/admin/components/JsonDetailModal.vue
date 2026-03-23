<script setup lang="ts">
import { computed } from 'vue';

import { fmtJson } from '#/utils/format';
import { isTronAddressLike } from '#/utils/tron-address';

import AddressToggleValue from './AddressToggleValue.vue';
import CopyTextValue from './CopyTextValue.vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    value?: unknown;
    width?: number | string;
    showRaw?: boolean;
  }>(),
  {
    width: 760,
    showRaw: false,
  },
);

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const text = computed(() => fmtJson(props.value));

const hiddenKeys = new Set([
  '_id',
  '__v',
  'merchant',
  'project',
  'admin',
  'rawEvent',
  'payload',
  'requestBody',
  'responseBody',
  'headers',
  'payerKey',
]);

const labelMap: Record<string, string> = {
  orderId: '订单ID',
  paymentId: '支付ID',
  paymentLinkId: '收款码ID',
  projectId: '项目ID',
  merchantId: '商户ID',
  merchantOrderNo: '商户单号',
  withdrawalId: '提现ID',
  walletAddress: '钱包地址',
  toAddress: '到账地址',
  signerAddress: '签名地址',
  ownerAddress: '管理员地址',
  status: '状态',
  token: '币种',
  tokenAddress: '代币地址',
  amount: '金额',
  amountSun: '金额(最小单位)',
  fee: '手续费',
  txHash: '交易哈希',
  txid: '交易哈希',
  contractAddress: '合约地址',
  recipient: '收款地址',
  payer: '付款地址',
  payerKey: '付款地址索引',
  chain: '链',
  network: '网络',
  mode: '模式',
  name: '名称',
  checkoutUrl: '收款链接',
  paymentUrl: '支付链接',
  createdAt: '创建时间',
  updatedAt: '更新时间',
  confirmedAt: '确认时间',
  deliveredAt: '投递时间',
};

function humanizeKey(key: string) {
  if (labelMap[key]) return labelMap[key];
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]/g, ' ')
    .replace(/^\w/, (s) => s.toUpperCase());
}

function normalizeObject(input: unknown): Record<string, unknown> {
  if (!input) return {};
  if (typeof input === 'string') {
    try {
      const parsed = JSON.parse(input);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : { value: input };
    } catch {
      return { value: input };
    }
  }
  if (typeof input === 'object' && !Array.isArray(input)) return input as Record<string, unknown>;
  return { value: input };
}

function isPrimitive(value: unknown) {
  return value === null || ['string', 'number', 'boolean', 'bigint'].includes(typeof value);
}

function flattenEntries(
  input: Record<string, unknown>,
  prefix = '',
  result: Array<[string, unknown]> = [],
) {
  for (const [key, value] of Object.entries(input || {})) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (value === undefined) continue;

    if (Array.isArray(value)) {
      if (value.every((item) => isPrimitive(item))) {
        result.push([nextKey, value.join(', ')]);
      } else {
        result.push([nextKey, JSON.stringify(value)]);
      }
      continue;
    }

    if (value && typeof value === 'object' && !(value instanceof Date)) {
      flattenEntries(value as Record<string, unknown>, nextKey, result);
      continue;
    }

    result.push([nextKey, value instanceof Date ? value.toISOString() : value]);
  }
  return result;
}

const fields = computed(() => {
  const obj = normalizeObject(props.value);
  const flattened = flattenEntries(obj);
  if (flattened.length === 0 && Object.keys(obj).length > 0) {
    flattened.push(['value', JSON.stringify(obj)]);
  }
  return flattened
    .filter(([key, value]) => {
      if (value === undefined) return false;
      const rootKey = String(key || '').split('.')[0] || '';
      return !hiddenKeys.has(rootKey);
    })
    .map(([key, value]) => ({
      key,
      label: humanizeKey(key),
      value: value === null ? '-' : String(value),
      isAddress: value !== null && isTronAddressLike(String(value)),
    }));
});

function updateOpen(value: boolean) {
  emit('update:open', value);
}
</script>

<template>
  <a-modal :open="open" :title="title" :width="width" :footer="null" @update:open="updateOpen">
    <a-empty v-if="fields.length === 0" description="暂无详情数据" />
    <a-descriptions v-else bordered :column="1" size="small">
      <a-descriptions-item v-for="item in fields" :key="item.key" :label="item.label">
        <AddressToggleValue v-if="item.isAddress" :value="item.value" />
        <CopyTextValue v-else :value="item.value" :short="String(item.value || '').length > 24" />
      </a-descriptions-item>
    </a-descriptions>
    <a-collapse v-if="showRaw" style="margin-top: 12px">
      <a-collapse-panel key="raw" header="查看原始 JSON">
        <pre class="json-block">{{ text }}</pre>
      </a-collapse-panel>
    </a-collapse>
  </a-modal>
</template>
