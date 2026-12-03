<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { BotBudgetUsage } from '~/types/openrouter-key'
import { formatBusinessDate } from '~/utils/business-date'

const WARNING_PERCENT = 80
const CRITICAL_PERCENT = 95
const MAX_BARS = 10
const BAR_ROW_HEIGHT = 40
const CHART_PADDING = 44
const COLOR_OK = '#077ddc'
const COLOR_WARNING = '#f59e0b'
const COLOR_CRITICAL = '#f43f5e'

const router = useRouter()
const { t, locale } = useI18n()
const budgetUsage = useBotBudgetUsage()
const businessTimezone = useBusinessTimezone()

const rows = ref<BotBudgetUsage[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const props = defineProps<{ refreshKey?: number }>()

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    rows.value = await budgetUsage.list()
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    loading.value = false
  }
}

async function refreshSilently(): Promise<void> {
  if (loading.value) return
  try {
    rows.value = await budgetUsage.list()
    error.value = null
  } catch {
    return
  }
}

onMounted(load)

watch(() => props.refreshKey, () => void refreshSilently())

type MeasuredRow = BotBudgetUsage & { usagePercent: number }

const measured = computed<MeasuredRow[]>(() =>
  rows.value.filter((r): r is MeasuredRow => r.usagePercent !== null),
)
const charted = computed(() => measured.value.slice(0, MAX_BARS))
const unmeasuredCount = computed(() => rows.value.length - measured.value.length)
const nearLimitCount = computed(
  () => measured.value.filter((r) => r.usagePercent >= WARNING_PERCENT).length,
)

function barColor(percent: number): string {
  if (percent >= CRITICAL_PERCENT) return COLOR_CRITICAL
  if (percent >= WARNING_PERCENT) return COLOR_WARNING
  return COLOR_OK
}

function usd(value: number | null): string {
  if (value === null) return '—'
  return new Intl.NumberFormat(locale.value, { style: 'currency', currency: 'USD' }).format(value)
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function tooltipHtml(row: MeasuredRow): string {
  const timezone = unref(businessTimezone)
  const cycleStart = formatBusinessDate(row.billingCycleStartsAt, timezone, locale.value)
  const cycleEnd = formatBusinessDate(row.billingCycleEndsAt, timezone, locale.value)
  const cycleLines = cycleStart && cycleEnd
    ? [
        t('superadmin.dashboard.botBudget.cycleStart', { date: cycleStart }),
        t('superadmin.dashboard.botBudget.cycleEnd', { date: cycleEnd }),
      ]
    : [t('superadmin.dashboard.botBudget.noCycle')]
  const summary = t('superadmin.dashboard.botBudget.tooltip', {
    tenant: row.tenantName,
    used: usd(row.usageUsd),
    budget: usd(row.budgetUsd),
  })
  const lines = [summary, ...cycleLines]
    .map((line) => `<div class="text-slate-300">${escapeHtml(line)}</div>`)
    .join('')
  return `<div class="px-3 py-2 text-xs leading-5"><div class="font-semibold text-slate-100">${escapeHtml(row.botName)} · ${row.usagePercent}%</div>${lines}</div>`
}

const chartHeight = computed(() => charted.value.length * BAR_ROW_HEIGHT + CHART_PADDING)

const chart = computed(() => {
  if (charted.value.length === 0) return null
  const items = charted.value
  return {
    options: {
      chart: {
        id: 'bot-budget-usage',
        type: 'bar' as const,
        toolbar: { show: false },
        animations: { enabled: false },
        background: 'transparent',
        fontFamily: 'inherit',
        events: {
          dataPointSelection: (_e: unknown, _ctx: unknown, cfg: { dataPointIndex: number }) => {
            const row = items[cfg.dataPointIndex]
            if (row) router.push(`/superadmin/companies/${row.tenantId}/bots/${row.botId}`)
          },
        },
      },
      theme: { mode: 'dark' as const },
      colors: items.map((r) => barColor(r.usagePercent)),
      plotOptions: {
        bar: { horizontal: true, borderRadius: 4, barHeight: '60%', distributed: true },
      },
      dataLabels: {
        enabled: true,
        formatter: (v: number) => `${v}%`,
        style: { fontSize: '11px', fontWeight: 700, colors: ['#f8fafc'] },
      },
      grid: { borderColor: '#334155', strokeDashArray: 3, padding: { left: 0, right: 8 } },
      xaxis: {
        categories: items.map((r) => r.botName),
        min: 0,
        max: 100,
        tickAmount: 4,
        labels: {
          style: { colors: '#94a3b8', fontSize: '10px' },
          formatter: (v: string | number) => `${v}%`,
        },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        labels: { style: { colors: '#cbd5e1', fontSize: '12px', fontWeight: 600 }, maxWidth: 200 },
      },
      annotations: {
        xaxis: [
          { x: WARNING_PERCENT, borderColor: COLOR_WARNING, strokeDashArray: 4 },
          { x: CRITICAL_PERCENT, borderColor: COLOR_CRITICAL, strokeDashArray: 4 },
        ],
      },
      tooltip: {
        theme: 'dark' as const,
        custom: ({ dataPointIndex }: { dataPointIndex: number }) => {
          const row = items[dataPointIndex]
          return row ? tooltipHtml(row) : ''
        },
      },
      legend: { show: false },
      states: { active: { filter: { type: 'none' } } },
    },
    series: [
      {
        name: t('superadmin.dashboard.botBudget.series'),
        data: items.map((r) => r.usagePercent),
      },
    ],
  }
})
</script>

<template>
  <section class="h-full rounded-2xl bg-slate-900/70 ring-1 ring-slate-700/60 p-4 flex flex-col overflow-hidden">
    <header class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <h3 class="text-base font-semibold text-slate-100">{{ $t('superadmin.dashboard.botBudget.title') }}</h3>
        <p class="text-xs text-slate-400 mt-0.5">{{ $t('superadmin.dashboard.botBudget.subtitle') }}</p>
      </div>
      <span
        v-if="!loading && !error && measured.length > 0"
        class="shrink-0 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1"
        :class="nearLimitCount > 0
          ? 'bg-amber-500/10 text-amber-300 ring-amber-500/30'
          : 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30'"
      >
        <span class="size-1.5 rounded-full" :class="nearLimitCount > 0 ? 'bg-amber-400' : 'bg-emerald-400'" />
        {{ $t('superadmin.dashboard.botBudget.nearLimit', { count: nearLimitCount }) }}
      </span>
    </header>

    <div v-if="loading" class="mt-3 flex-1 min-h-32 rounded-xl bg-slate-800/60 animate-pulse" />

    <div v-else-if="error" class="mt-3 rounded-xl border border-danger-800 bg-danger-950/80 p-3 text-xs text-danger-300">
      <p>{{ error }}</p>
      <button type="button" class="mt-2 font-semibold underline hover:text-danger-200" @click="load">
        {{ $t('superadmin.dashboard.reload') }}
      </button>
    </div>

    <p v-else-if="!chart" class="mt-3 rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
      {{ $t('superadmin.dashboard.botBudget.empty') }}
    </p>

    <template v-else>
      <div class="mt-2 flex-1 min-h-0">
        <ClientOnly>
          <div class="-ml-2 max-h-full" :style="{ height: `${chartHeight}px` }">
            <apexchart type="bar" height="100%" width="100%" :options="chart.options" :series="chart.series" />
          </div>
        </ClientOnly>
      </div>
      <p v-if="measured.length > charted.length" class="text-[11px] text-slate-500">
        {{ $t('superadmin.dashboard.botBudget.showingTop', { shown: charted.length, total: measured.length }) }}
      </p>
    </template>

    <p v-if="!loading && !error && unmeasuredCount > 0" class="mt-1 text-[11px] text-slate-500">
      {{ $t('superadmin.dashboard.botBudget.unmeasured', { count: unmeasuredCount }) }}
    </p>
  </section>
</template>
