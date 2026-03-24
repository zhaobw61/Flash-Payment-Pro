<script setup>
import { computed, ref, watch } from "vue";
import { copyTextSafe } from "../utils/clipboard";
import {
  isBase58TronAddress,
  isHexLikeTronAddress,
  isTronAddressLike,
  shortenValue,
  toBase58Address,
  toHexAddress,
} from "../utils/tron-address";

const props = defineProps({
  value: { type: String, default: "" },
  emptyText: { type: String, default: "-" },
  short: { type: Boolean, default: false },
});

const mode = ref("base58");
const copied = ref(false);
let copiedTimer = null;
const rawValue = computed(() => String(props.value || "").trim());
const isAddress = computed(() => isTronAddressLike(rawValue.value));
const isTronAddress = computed(
  () => isBase58TronAddress(rawValue.value) || isHexLikeTronAddress(rawValue.value),
);
const base58Value = computed(() => (isTronAddress.value ? toBase58Address(rawValue.value) : rawValue.value));
const hexValue = computed(() => (isTronAddress.value ? toHexAddress(rawValue.value) : rawValue.value));
const canToggle = computed(
  () => isTronAddress.value && !!base58Value.value && !!hexValue.value && base58Value.value !== hexValue.value,
);
const displayValue = computed(() => {
  const value = mode.value === "hex" ? hexValue.value : base58Value.value;
  return value || rawValue.value || props.emptyText;
});
const shortValue = computed(() => (props.short ? shortenValue(displayValue.value, 10, 8) : displayValue.value));

watch(
  rawValue,
  () => {
    mode.value = "base58";
  },
  { immediate: true },
);

function toggleMode() {
  if (!canToggle.value) return;
  mode.value = mode.value === "base58" ? "hex" : "base58";
}

async function copyValue() {
  if (!displayValue.value || displayValue.value === props.emptyText) return;
  const ok = await copyTextSafe(displayValue.value);
  if (ok) {
    copied.value = true;
    if (copiedTimer) window.clearTimeout(copiedTimer);
    copiedTimer = window.setTimeout(() => {
      copied.value = false;
    }, 1200);
  } else {
    copied.value = false;
  }
}
</script>

<template>
  <span class="address-toggle-value">
    <span class="mono" :title="displayValue">{{ shortValue }}</span>
    <button
      v-if="displayValue && displayValue !== props.emptyText"
      type="button"
      class="address-toggle-value__button"
      :title="copied ? '已复制' : '复制地址'"
      @click="copyValue"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 9h10v10H9zM5 15H4V5h10v1" />
      </svg>
    </button>
    <button
      v-if="canToggle"
      type="button"
      class="address-toggle-value__button"
      :title="mode === 'base58' ? '切换为 HEX' : '切换为 Base58'"
      @click="toggleMode"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 7h11l-2.5-2.5M17 17H6l2.5 2.5M18 7l-2 2M6 17l2-2" />
      </svg>
    </button>
  </span>
</template>

<style scoped>
.address-toggle-value {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: 6px;
}

.address-toggle-value__button {
  display: inline-flex;
  height: 22px;
  width: 22px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(148, 163, 184, 0.4);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.66);
  color: rgba(226, 232, 240, 0.92);
  cursor: pointer;
  transition: all 0.2s ease;
  flex: 0 0 auto;
}

.address-toggle-value__button:hover {
  border-color: rgba(52, 211, 153, 0.7);
  color: #ecfeff;
}

.address-toggle-value__button svg {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}
</style>
