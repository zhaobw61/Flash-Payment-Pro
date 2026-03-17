<template>
  <div class="min-h-screen bg-slate-50 text-slate-900">
    <header class="mx-auto max-w-6xl px-4 pt-6 pb-3 sm:px-6">
      <div class="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <h1 class="text-2xl font-semibold">Flash Payment Web</h1>
        <p class="mt-1 text-sm text-slate-500">Vue3 + Vite + Axios + Vue Router + TailwindCSS + Less</p>
      </div>
    </header>
    <main class="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
      <RouterView />
    </main>
  </div>
</template>
