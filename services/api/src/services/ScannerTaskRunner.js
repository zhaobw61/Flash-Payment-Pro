import { error, errorMeta } from "../utils/logger.js";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createScannerTaskRunner({
  name = "scanner.task",
  getIntervals,
  onTick,
  onCrashMeta,
}) {
  const state = {
    running: false,
    ticking: false,
    timer: null,
    loopPromise: null,
    nextRunAt: 0,
    lastTickStartedAt: "",
    lastTickEndedAt: "",
    lastTickDurationMs: 0,
    consecutiveFailures: 0,
    lastDelayMs: 0,
    latestError: null,
  };

  function clearScheduledTick() {
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
  }

  function scheduleNextLoop(delayMs) {
    clearScheduledTick();
    if (!state.running) return;
    state.lastDelayMs = delayMs;
    state.nextRunAt = Date.now() + delayMs;
    state.timer = setTimeout(() => {
      state.nextRunAt = 0;
      state.loopPromise = runLoop().catch((err) => {
        state.latestError = err?.message || `${name} loop failed`;
        error(name, "runner loop crashed", errorMeta(err, onCrashMeta?.() || {}));
      });
    }, delayMs);
  }

  async function runLoop() {
    if (!state.running) return;
    const { baseIntervalMs, baseErrorIntervalMs, maxErrorIntervalMs } = getIntervals();

    try {
      const startedAt = Date.now();
      state.ticking = true;
      state.lastTickStartedAt = new Date(startedAt).toISOString();
      await onTick();
      const endedAt = Date.now();
      state.lastTickEndedAt = new Date(endedAt).toISOString();
      state.lastTickDurationMs = Math.max(0, endedAt - startedAt);
      state.consecutiveFailures = 0;
      state.latestError = null;
      if (!state.running) return;
      scheduleNextLoop(baseIntervalMs);
    } catch (err) {
      const endedAt = Date.now();
      if (state.lastTickStartedAt) {
        state.lastTickEndedAt = new Date(endedAt).toISOString();
        state.lastTickDurationMs = Math.max(0, endedAt - Date.parse(state.lastTickStartedAt));
      }
      state.consecutiveFailures += 1;
      state.latestError = err?.message || `${name} tick failed`;
      error(name, "runner tick failed", errorMeta(err, onCrashMeta?.() || {}));
      if (!state.running) return;
      const errorIntervalMs = Math.min(
        maxErrorIntervalMs,
        baseErrorIntervalMs * 2 ** Math.max(0, state.consecutiveFailures - 1),
      );
      scheduleNextLoop(errorIntervalMs);
    } finally {
      state.ticking = false;
    }
  }

  async function start() {
    if (state.running) return getStatus();
    state.running = true;
    state.latestError = null;
    state.lastDelayMs = 0;
    state.nextRunAt = 0;
    state.lastTickStartedAt = "";
    state.lastTickEndedAt = "";
    state.lastTickDurationMs = 0;
    state.consecutiveFailures = 0;
    clearScheduledTick();
    state.loopPromise = runLoop();
    return getStatus();
  }

  async function stop() {
    clearScheduledTick();
    state.running = false;
    state.nextRunAt = 0;
    for (let index = 0; index < 40 && state.ticking; index += 1) {
      await sleep(50);
    }
    state.loopPromise = null;
    return getStatus();
  }

  function getStatus(extra = {}) {
    return {
      running: state.running,
      lastDelayMs: state.lastDelayMs,
      nextRunAt: state.nextRunAt ? new Date(state.nextRunAt).toISOString() : "",
      lastTickStartedAt: state.lastTickStartedAt,
      lastTickEndedAt: state.lastTickEndedAt,
      lastTickDurationMs: state.lastTickDurationMs,
      consecutiveFailures: state.consecutiveFailures,
      latestError: state.latestError,
      ...extra,
    };
  }

  return {
    state,
    start,
    stop,
    getStatus,
  };
}
