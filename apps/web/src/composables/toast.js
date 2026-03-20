import { reactive } from "vue";

const state = reactive({
  toasts: [],
});

function createToast(type, text, duration = 2200) {
  const id = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const item = { id, type, text };
  state.toasts.push(item);
  if (duration > 0) {
    window.setTimeout(() => {
      removeToast(id);
    }, duration);
  }
  return id;
}

export function removeToast(id) {
  const idx = state.toasts.findIndex((item) => item.id === id);
  if (idx >= 0) state.toasts.splice(idx, 1);
}

export function useToast() {
  return {
    success(text, duration) {
      return createToast("success", text, duration);
    },
    error(text, duration) {
      return createToast("error", text, duration);
    },
    info(text, duration) {
      return createToast("info", text, duration);
    },
  };
}

export function useToastState() {
  return state;
}

