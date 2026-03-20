<script setup lang="ts">
import { computed } from 'vue';
import { fmtJson } from '#/utils/format';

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
  'update:open': [value: boolean];
}>();

const text = computed(() => fmtJson(props.value));

function updateOpen(value: boolean) {
  emit('update:open', value);
}
</script>

<template>
  <a-modal :open="open" :title="title" :width="width" :footer="null" @update:open="updateOpen">
    <pre class="json-block">{{ text }}</pre>
  </a-modal>
</template>
