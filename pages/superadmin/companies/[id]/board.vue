<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { Bot } from '~/types/bot'

definePageMeta({
  layout: 'superadmin',
  middleware: 'superadmin-auth',
})

const route = useRoute()
const tenantId = route.params.id as string
const botsApi = useBots(tenantId)

const bots = ref<Bot[]>([])
const selectedBotId = ref('')
const loading = ref(true)
const error = ref<string | null>(null)

async function loadBots(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    bots.value = await botsApi.list()
    selectedBotId.value = bots.value[0]?.id ?? ''
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    loading.value = false
  }
}

await loadBots()
</script>

<template>
  <div class="max-w-[1400px]">
    <section class="rounded-2xl bg-white p-4 shadow-glass ring-1 ring-slate-200 sm:p-5">
      <NuxtLink
        :to="`/superadmin/companies/${tenantId}`"
        class="text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
      >
        {{ $t('superadmin.companyBoard.back') }}
      </NuxtLink>

      <div class="mt-3 flex flex-wrap items-end justify-between gap-4">
        <header class="flex min-w-0 items-start gap-3">
          <div
            class="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-500 to-indigo-600 text-white shadow-[0_8px_24px_-10px_rgba(79,70,229,0.45)] ring-1 ring-indigo-300/60"
            aria-hidden="true"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5">
              <rect x="3" y="3" width="5" height="18" rx="1" />
              <rect x="10" y="3" width="5" height="12" rx="1" />
              <rect x="17" y="3" width="4" height="8" rx="1" />
            </svg>
          </div>
          <div class="min-w-0">
            <h1 class="text-2xl font-semibold tracking-tight text-slate-900">{{ $t('superadmin.companyBoard.title') }}</h1>
            <p class="mt-1 text-sm text-slate-600">{{ $t('superadmin.companyBoard.subtitle') }}</p>
          </div>
        </header>

        <div v-if="!loading && !error && selectedBotId" class="flex w-full flex-col gap-1.5 sm:w-64">
          <label for="company-board-bot" class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {{ $t('superadmin.companyBoard.botLabel') }}
          </label>
          <select
            id="company-board-bot"
            v-model="selectedBotId"
            class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
          >
            <option v-for="b in bots" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
        </div>
      </div>
    </section>

    <div v-if="loading" class="mt-6"><SpinnerInline tone="dark" /></div>

    <p
      v-else-if="error"
      class="mt-6 rounded-2xl border border-danger-800 bg-danger-950/80 p-3 text-sm text-danger-300"
    >
      {{ error }}
    </p>

    <p
      v-else-if="!selectedBotId"
      class="mt-6 rounded-2xl border border-dashed border-slate-700 p-12 text-center text-sm text-slate-400"
    >
      {{ $t('superadmin.companyDetail.noBots') }}
    </p>

    <template v-else>
      <div class="mt-4">
        <JourneyBoardView :bot-id="selectedBotId" :tenant-id="tenantId" />
      </div>
    </template>
  </div>
</template>
