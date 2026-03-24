<script setup>
import { computed, ref } from "vue";
import { copyTextSafe } from "../utils/clipboard";

const props = defineProps({
  value: { type: [String, Number], default: "" },
  emptyText: { type: String, default: "-" },
  short: { type: Boolean, default: true },
  head: { type: Number, default: 10 },
  tail: { type: Number, default: 8 },
});

const copied = ref(false);
let copiedTimer = null;

const textValue = computed(() => String(props.value ?? "").trim());
const displayValue = computed(() => {
  if (!textValue.value) return props.emptyText;
  if (!props.short || textValue.value.length <= props.head + props.tail + 3) return textValue.value;
  return `${textValue.value.slice(0, props.head)}...${textValue.value.slice(-props.tail)}`;
});

async function copyValue() {
  if (!textValue.value) return;
  const ok = await copyTextSafe(textValue.value);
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
  <span class="copy-text-value">
    <span class="mono" :title="textValue || emptyText">{{ displayValue }}</span>
    <button
      v-if="textValue"
      type="button"
      class="copy-text-value__button"
      :title="copied ? '已复制' : '复制内容'"
      @click="copyValue"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 9h10v10H9zM5 15H4V5h10v1" />
      </svg>
    </button>
  </span>
</template>

<style scoped>
.copy-text-value {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: 6px;
}

.copy-text-value__button {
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

.copy-text-value__button:hover {
  border-color: rgba(52, 211, 153, 0.7);
  color: #ecfeff;
}

.copy-text-value__button svg {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}
</style>
