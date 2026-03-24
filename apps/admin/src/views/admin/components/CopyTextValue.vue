<script setup lang="ts">
import { computed, ref } from 'vue';
import { copyTextSafe } from '#/utils/clipboard';

const props = withDefaults(
  defineProps<{
    value?: string | number;
    emptyText?: string;
    short?: boolean;
    head?: number;
    tail?: number;
  }>(),
  {
    emptyText: '-',
    short: true,
    head: 10,
    tail: 8,
  },
);

const copied = ref(false);
let copiedTimer: number | null = null;

const textValue = computed(() => String(props.value ?? '').trim());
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
  border: 1px solid rgb(203 213 225);
  border-radius: 999px;
  background: #fff;
  color: rgb(71 85 105);
  cursor: pointer;
  transition: all 0.2s ease;
  flex: 0 0 auto;
}

.copy-text-value__button:hover {
  border-color: rgb(59 130 246);
  color: rgb(37 99 235);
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
