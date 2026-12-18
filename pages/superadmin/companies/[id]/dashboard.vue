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
  <TenantDashboardView
    :bot-id="selectedBotId || null"
    :bots-loaded="!loading"
    :tenant-id="tenantId"
    :title="$t('superadmin.companyDashboard.title')"
    :subtitle="$t('superadmin.companyDashboard.subtitle')"
  >
    <template #eyebrow>
      <NuxtLink
        :to="`/superadmin/companies/${tenantId}`"
        class="mb-1 inline-block text-sm text-slate-400 transition-colors hover:text-slate-200"
      >
        {{ $t('superadmin.companyDashboard.back') }}
      </NuxtLink>
    </template>

    <template v-if="bots.length > 1" #controls>
      <label for="company-dashboard-bot" class="text-[10px] uppercase tracking-wider font-semibold text-white/75">
        {{ $t('superadmin.companyDashboard.botLabel') }}
      </label>
      <select
        id="company-dashboard-bot"
        v-model="selectedBotId"
        class="max-w-[12rem] rounded-lg border border-white/30 bg-white px-2 py-1.5 text-xs text-slate-900 shadow-sm"
      >
        <option v-for="b in bots" :key="b.id" :value="b.id">{{ b.name }}</option>
      </select>
    </template>

    <template #empty>
      <p
        v-if="error"
        class="mt-6 rounded-2xl border border-danger-800 bg-danger-950/80 p-3 text-sm text-danger-300"
      >
        {{ error }}
      </p>
      <p
        v-else
        class="mt-6 rounded-2xl border border-dashed border-slate-700 p-12 text-center text-sm text-slate-400"
      >
        {{ $t('superadmin.companyDetail.noBots') }}
      </p>
    </template>
  </TenantDashboardView>
</template>
