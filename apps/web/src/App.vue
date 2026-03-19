<template>
  <div class="min-h-screen bg-slate-50 text-slate-900">
    <header class="mx-auto max-w-6xl px-4 pt-6 pb-3 sm:px-6">
      <div class="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h1 class="text-2xl font-semibold">Flash Payment Web</h1>
          <nav class="flex flex-wrap gap-2">
            <RouterLink class="action-btn" to="/">支付联调台</RouterLink>
            <RouterLink class="action-btn" to="/contract-lab">合约验收台</RouterLink>
          </nav>
        </div>
      </div>
    </header>
    <main class="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
      <RouterView />
    </main>
  </div>
</template>
