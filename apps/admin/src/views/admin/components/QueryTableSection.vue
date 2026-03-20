<script setup lang="ts">
defineProps<{
  title: string;
}>();
</script>

<template>
  <a-card :title="title" :bordered="false">
    <div v-if="$slots.query || $slots.queryActions" class="qt-query-bar">
      <div class="qt-query-fields">
        <slot name="query" />
      </div>
      <div class="qt-query-actions">
        <slot name="queryActions" />
      </div>
    </div>
    <slot />
  </a-card>
</template>
