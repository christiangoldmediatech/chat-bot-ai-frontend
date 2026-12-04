<script setup lang="ts">
import type { AccountingCurrencySummary } from '~/composables/useAccounting'
import { formatMoney, isNegativeMoney, moneyToCents } from '~/composables/useAccounting'

type Granularity = 'month' | 'year'

interface PeriodRow {
  key: string
  label: string
  subscriptionIncome: string
  oneOffIncome: string
  income: string
  expenses: string
  net: string
}

const props = defineProps<{
  block: AccountingCurrencySummary
  granularity: Granularity
}>()

const { t } = useI18n()
const format = useAccountingFormat()

const INCOME_COLOR = '#34d399'
const EXPENSES_COLOR = '#fb7185'

const periods = computed<PeriodRow[]>(() => {
  if (props.granularity === 'year') {
    return (props.block.years ?? []).map(row => ({ ...row, key: row.year, label: row.year }))
  }
  return props.block.months.map(row => ({ ...row, key: row.month, label: format.month(row.month) }))
})

interface ExpenseBar {
  category: string
  total: string
  share: string
  width: string
}

const expenseBars = computed<ExpenseBar[]>(() => {
  const rows = props.block.expensesByCategory
    .map(row => ({ category: row.category, total: row.total, cents: moneyToCents(row.total) }))
    .filter(row => row.cents > 0)
    .sort((a, b) => b.cents - a.cents)
  const sum = rows.reduce((acc, row) => acc + row.cents, 0)
  const max = rows[0]?.cents ?? 0
  return rows.map(row => ({
    category: row.category,
    total: row.total,
    share: sum > 0 ? ((row.cents / sum) * 100).toFixed(1) : '0.0',
    width: `${max > 0 ? Math.max((row.cents / max) * 100, 1.5) : 0}%`,
  }))
})

const chart = computed(() => {
  const rows = periods.value
  return {
    options: {
      chart: { type: 'bar', toolbar: { show: false }, fontFamily: 'inherit', foreColor: '#cbd5e1', background: 'transparent' },
      colors: [INCOME_COLOR, EXPENSES_COLOR],
      plotOptions: { bar: { borderRadius: 4, columnWidth: '55%' } },
      stroke: { show: false },
      dataLabels: { enabled: false },
      legend: { position: 'top', horizontalAlign: 'left', labels: { colors: '#e2e8f0' } },
      grid: { borderColor: '#334155', strokeDashArray: 3 },
      xaxis: {
        categories: rows.map(row => row.label),
        labels: { style: { fontSize: '11px' }, hideOverlappingLabels: true },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: { labels: { style: { fontSize: '11px' } } },
      tooltip: {
        theme: 'dark',
        shared: true,
        intersect: false,
        x: {
          formatter: (label: string, opts?: { dataPointIndex?: number }): string => {
            const row = opts?.dataPointIndex === undefined ? undefined : periods.value[opts.dataPointIndex]
            if (!row) return label
            return `${row.label} · ${t('superadmin.accounting.summary.net')}: ${formatMoney(row.net, props.block.currency)}`
          },
        },
        y: {
          formatter: (value: number, opts?: { seriesIndex?: number, dataPointIndex?: number }): string => {
            const row = opts?.dataPointIndex === undefined ? undefined : periods.value[opts.dataPointIndex]
            const amount = opts?.seriesIndex === 0 ? row?.income : opts?.seriesIndex === 1 ? row?.expenses : undefined
            return formatMoney(amount ?? value.toFixed(2), props.block.currency)
          },
        },
      },
    },
    series: [
      { name: t('superadmin.accounting.summary.income'), data: rows.map(row => moneyToCents(row.income) / 100) },
      { name: t('superadmin.accounting.summary.expenses'), data: rows.map(row => moneyToCents(row.expenses) / 100) },
    ],
  }
})
</script>

<template>
  <section class="mt-6">
    <h2 class="text-sm font-semibold uppercase tracking-wider text-slate-200">
      {{ $t('superadmin.accounting.summary.currencyTitle', { currency: block.currency }) }}
    </h2>

    <div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div class="rounded-2xl bg-slate-900/70 p-4 ring-1 ring-slate-700/50 backdrop-blur-xl">
        <p class="text-xs font-medium uppercase tracking-wider text-slate-400">{{ $t('superadmin.accounting.summary.income') }}</p>
        <p class="mt-2 text-2xl font-semibold tabular-nums text-success-300">{{ formatMoney(block.income, block.currency) }}</p>
      </div>
      <div class="rounded-2xl bg-slate-900/70 p-4 ring-1 ring-slate-700/50 backdrop-blur-xl">
        <p class="text-xs font-medium uppercase tracking-wider text-slate-400">{{ $t('superadmin.accounting.summary.expenses') }}</p>
        <p class="mt-2 text-2xl font-semibold tabular-nums text-danger-300">{{ formatMoney(block.expenses, block.currency) }}</p>
      </div>
      <div class="rounded-2xl bg-slate-900/70 p-4 ring-1 ring-slate-700/50 backdrop-blur-xl">
        <p class="text-xs font-medium uppercase tracking-wider text-slate-400">{{ $t('superadmin.accounting.summary.net') }}</p>
        <p
          class="mt-2 text-2xl font-semibold tabular-nums"
          :class="isNegativeMoney(block.net) ? 'text-danger-300' : 'text-slate-100'"
        >
          {{ formatMoney(block.net, block.currency) }}
        </p>
      </div>
      <div class="rounded-2xl bg-slate-900/70 p-4 ring-1 ring-slate-700/50 backdrop-blur-xl">
        <p class="text-xs font-medium uppercase tracking-wider text-slate-400">{{ $t('superadmin.accounting.summary.uninvoiced') }}</p>
        <p class="mt-2 text-2xl font-semibold tabular-nums text-amber-300">{{ formatMoney(block.uninvoicedIncome, block.currency) }}</p>
        <p class="mt-1 text-xs text-slate-400">{{ $t('superadmin.accounting.summary.uninvoicedCount', { count: block.uninvoicedCount }) }}</p>
      </div>
    </div>

    <div
      v-if="periods.length === 0"
      class="mt-4 rounded-2xl border border-dashed border-slate-700/60 bg-slate-900/40 p-8 text-center text-sm text-slate-400 backdrop-blur-xl"
    >
      {{ $t('superadmin.accounting.summary.noPeriods') }}
    </div>

    <template v-else>
      <div class="mt-4 rounded-2xl bg-slate-900/70 p-4 shadow-glass-lg ring-1 ring-slate-700/50 backdrop-blur-xl">
        <h3 class="text-sm font-medium text-slate-200">
          {{ granularity === 'year' ? $t('superadmin.accounting.summary.chartTitleYear') : $t('superadmin.accounting.summary.chartTitleMonth') }}
        </h3>
        <ClientOnly>
          <apexchart :key="`${block.currency}-${granularity}`" type="bar" :height="260" :options="chart.options" :series="chart.series" />
        </ClientOnly>
      </div>

      <div class="mt-4 overflow-x-auto rounded-2xl bg-slate-900/70 shadow-glass-lg ring-1 ring-slate-700/50 backdrop-blur-xl">
        <table class="w-full text-sm">
          <thead class="bg-slate-950 text-slate-400">
            <tr>
              <th scope="col" class="px-4 py-3 text-left font-medium">
                {{ granularity === 'year' ? $t('superadmin.accounting.summary.columns.year') : $t('superadmin.accounting.summary.columns.month') }}
              </th>
              <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('superadmin.accounting.summary.columns.subscriptionIncome') }}</th>
              <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('superadmin.accounting.summary.columns.oneOffIncome') }}</th>
              <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('superadmin.accounting.summary.columns.income') }}</th>
              <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('superadmin.accounting.summary.columns.expenses') }}</th>
              <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('superadmin.accounting.summary.columns.net') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in periods" :key="row.key" class="border-t border-slate-800">
              <td class="px-4 py-3 capitalize text-slate-100">{{ row.label }}</td>
              <td class="px-4 py-3 text-right tabular-nums text-slate-300">{{ row.subscriptionIncome }}</td>
              <td class="px-4 py-3 text-right tabular-nums text-slate-300">{{ row.oneOffIncome }}</td>
              <td class="px-4 py-3 text-right tabular-nums text-success-300">{{ row.income }}</td>
              <td class="px-4 py-3 text-right tabular-nums text-danger-300">{{ row.expenses }}</td>
              <td
                class="px-4 py-3 text-right font-medium tabular-nums"
                :class="isNegativeMoney(row.net) ? 'text-danger-300' : 'text-slate-100'"
              >
                {{ row.net }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <div class="mt-4 rounded-2xl bg-slate-900/70 p-4 ring-1 ring-slate-700/50 backdrop-blur-xl">
      <h3 class="text-sm font-medium text-slate-200">{{ $t('superadmin.accounting.summary.expensesByCategory') }}</h3>
      <p v-if="block.expensesByCategory.length === 0" class="mt-2 text-sm text-slate-400">
        {{ $t('superadmin.accounting.summary.noExpenses') }}
      </p>
      <template v-else>
        <p class="mt-1 text-xs text-slate-400">
          {{ $t('superadmin.accounting.summary.expensesTotal', { total: formatMoney(block.expenses, block.currency) }) }}
        </p>
        <div
          class="mt-3 space-y-1"
          role="img"
          :aria-label="$t('superadmin.accounting.summary.expensesChartLabel')"
        >
          <div
            v-for="row in expenseBars"
            :key="row.category"
            class="group flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-800/60"
            :title="`${$t(`superadmin.accounting.expenseCategory.${row.category}`)}: ${formatMoney(row.total, block.currency)} (${row.share}%)`"
          >
            <span class="w-32 shrink-0 truncate text-slate-300 group-hover:text-slate-100 sm:w-40">
              {{ $t(`superadmin.accounting.expenseCategory.${row.category}`) }}
            </span>
            <div class="h-3 min-w-0 flex-1 rounded-r bg-slate-800/70">
              <div class="h-3 rounded-r bg-[#fb7185] transition-[width] duration-300 group-hover:bg-[#fda4af]" :style="{ width: row.width }" />
            </div>
            <span class="w-14 shrink-0 text-right text-xs tabular-nums text-slate-400">{{ row.share }}%</span>
          </div>
        </div>

        <ul class="mt-4 divide-y divide-slate-800 border-t border-slate-800">
          <li
            v-for="row in expenseBars"
            :key="row.category"
            class="flex items-center justify-between gap-3 py-2 text-sm"
          >
            <span class="text-slate-300">{{ $t(`superadmin.accounting.expenseCategory.${row.category}`) }}</span>
            <span class="tabular-nums text-slate-100">{{ formatMoney(row.total, block.currency) }}</span>
          </li>
        </ul>
      </template>
    </div>
  </section>
</template>
