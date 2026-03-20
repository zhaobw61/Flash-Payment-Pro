<script setup lang="ts">
withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    loading?: boolean;
    okText?: string;
    width?: number | string;
  }>(),
  {
    loading: false,
    okText: '确认',
    width: 640,
  },
);

const emit = defineEmits<{
  'update:open': [value: boolean];
  submit: [];
}>();

function close() {
  emit('update:open', false);
}

function submit() {
  emit('submit');
}

function updateOpen(value: boolean) {
  emit('update:open', value);
}
</script>

<template>
  <a-modal
    :open="open"
    :title="title"
    :width="width"
    :confirm-loading="loading"
    :ok-text="okText"
    @update:open="updateOpen"
    @cancel="close"
    @ok="submit"
  >
    <slot />
  </a-modal>
</template>
