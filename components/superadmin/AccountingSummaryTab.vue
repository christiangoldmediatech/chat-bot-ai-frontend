<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { AccountingSummary } from '~/composables/useAccounting'
import { accountingPeriodRange } from '~/composables/useAccounting'
import { assertDateRangeValid } from '~/utils/business-date'

type Granularity = 'month' | 'year'

const { t } = useI18n()
const api = useAccounting()

const props = defineProps<{
  year: number
  month: number
}>()

const initialRange = accountingPeriodRange(props.year, props.month)
const dateFrom = ref(initialRange.dateFrom)
const dateTo = ref(initialRange.dateTo)
const granularity = ref<Granularity>('month')
const summary = ref<AccountingSummary | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)


async function load(): Promise<void> {
  if (!assertDateRangeValid(dateFrom.value, dateTo.value)) {
    error.value = t('superadmin.accounting.errors.invalidRange')
    return
  }
  loading.value = true
  error.value = null
  try {
    summary.value = await api.summary({ dateFrom: dateFrom.value, dateTo: dateTo.value })
  }
  catch (err) {
    error.value = (err as ApiError).message
  }
  finally {
    loading.value = false
  }
}

watch(() => [props.year, props.month], () => {
  const range = accountingPeriodRange(props.year, props.month)
  dateFrom.value = range.dateFrom
  dateTo.value = range.dateTo
})

watch([dateFrom, dateTo], () => { void load() })

onMounted(() => { void load() })
</script>

<template>
  <div>
    <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-white/10 p-2 ring-1 ring-white/20 backdrop-blur-xl">
      <div class="inline-flex rounded-xl bg-slate-950/25 p-1 text-xs ring-1 ring-white/20" role="group" :aria-label="$t('superadmin.accounting.summary.granularityLabel')">
        <button
          v-for="option in (['month', 'year'] as Granularity[])"
          :key="option"
          type="button"
          class="rounded-lg px-3 py-1.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          :class="granularity === option ? 'bg-white text-slate-900 shadow-sm' : 'text-white/85 hover:bg-white/15 hover:text-white'"
          :aria-pressed="granularity === option"
          @click="granularity = option"
        >
          {{ $t(`superadmin.accounting.summary.granularity.${option}`) }}
        </button>
      </div>
    </div>

    <p v-if="error" class="mt-3 rounded-md border border-danger-800 bg-danger-950 p-3 text-sm text-danger-300" role="alert">
      {{ error }}
    </p>

    <SpinnerInline v-if="loading && !summary" class="mt-6" tone="dark" :label="$t('common.loading')" />

    <template v-else-if="summary">
      <div
        v-if="summary.currencies.length === 0"
        class="mt-4 rounded-2xl border border-dashed border-slate-700/60 bg-slate-900/40 p-12 text-center backdrop-blur-xl"
      >
        <h2 class="text-base font-medium text-slate-200">{{ $t('superadmin.accounting.summary.empty.title') }}</h2>
        <p class="mt-1 text-sm text-slate-400">{{ $t('superadmin.accounting.summary.empty.description') }}</p>
      </div>
      <template v-else>
        <p class="mt-4 text-xs text-slate-300">{{ $t('superadmin.accounting.summary.currencyNotice') }}</p>
        <AccountingSummaryCurrency
          v-for="block in summary.currencies"
          :key="block.currency"
          :block="block"
          :granularity="granularity"
        />
      </template>
    </template>
  </div>
</template>
