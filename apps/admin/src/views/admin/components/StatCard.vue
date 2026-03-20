<script setup>
defineProps({
  title: {
    type: String,
    required: true,
  },
  value: {
    type: [String, Number],
    default: '-',
  },
  suffix: {
    type: String,
    default: '',
  },
  tone: {
    type: String,
    default: 'default',
  },
});
</script>

<template>
  <a-card :class="`stat-card tone-${tone}`" :bordered="false">
    <div class="stat-title">{{ title }}</div>
    <div class="stat-value">{{ value }}<span v-if="suffix" class="stat-suffix">{{ suffix }}</span></div>
  </a-card>
</template>
