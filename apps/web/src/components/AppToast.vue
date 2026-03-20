<script setup>
import { useToastState, removeToast } from "../composables/toast";

const toastState = useToastState();
</script>

<template>
  <div class="toast-wrap">
    <div
      v-for="item in toastState.toasts"
      :key="item.id"
      class="toast-item"
      :class="`toast-${item.type}`"
      @click="removeToast(item.id)"
    >
      {{ item.text }}
    </div>
  </div>
</template>

