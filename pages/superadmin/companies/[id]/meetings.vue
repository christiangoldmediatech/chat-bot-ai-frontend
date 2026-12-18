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
    <NuxtLink :to="`/superadmin/companies/${tenantId}`" class="text-sm text-slate-400 hover:text-slate-200">
      {{ $t('superadmin.companyMeetings.back') }}
    </NuxtLink>

    <header class="mt-2">
      <h1 class="text-2xl font-semibold text-slate-100">{{ $t('superadmin.companyMeetings.title') }}</h1>
      <p class="text-sm text-slate-400 mt-1">
        {{ $t('superadmin.companyMeetings.subtitle') }}
      </p>
    </header>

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
      <div class="mt-6 flex flex-col gap-1.5 sm:max-w-xs">
        <label for="company-meetings-bot" class="ml-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-300">
          {{ $t('superadmin.companyMeetings.botLabel') }}
        </label>
        <select
          id="company-meetings-bot"
          v-model="selectedBotId"
          class="h-11 w-full rounded-2xl border border-white/70 bg-white/85 px-3.5 text-sm font-medium text-slate-900 shadow-glass backdrop-blur-xl transition-colors hover:bg-white/95 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-400/50"
        >
          <option v-for="b in bots" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
      </div>

      <div :key="selectedBotId" class="mt-4">
        <CalendarShell :bot-id="selectedBotId" :tenant-id="tenantId" />
      </div>
    </template>
  </div>
</template>
