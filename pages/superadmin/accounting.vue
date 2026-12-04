<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { AccountingCompanyOption, AccountingTab } from '~/composables/useAccounting'
import { DateTime } from 'luxon'
import { ACCOUNTING_FIRST_YEAR, ACCOUNTING_TABS, accountingCurrentYear } from '~/composables/useAccounting'

definePageMeta({
  layout: 'superadmin',
  middleware: 'superadmin-auth',
})

const route = useRoute()
const router = useRouter()
const companiesApi = useCompanies()

const companies = ref<AccountingCompanyOption[]>([])
const companiesError = ref<string | null>(null)

function isTab(value: unknown): value is AccountingTab {
  return typeof value === 'string' && (ACCOUNTING_TABS as string[]).includes(value)
}

const tab = computed<AccountingTab>(() => (isTab(route.query.tab) ? route.query.tab : 'summary'))

function selectTab(next: AccountingTab): void {
  if (next === tab.value) return
  void router.replace({ query: { ...route.query, tab: next } })
}

const { locale } = useI18n()
const currentYear = accountingCurrentYear()

function queryNumber(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : Number.NaN
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback
}

const year = ref(queryNumber(route.query.year, ACCOUNTING_FIRST_YEAR, currentYear, currentYear))
const month = ref(queryNumber(route.query.month, 0, 12, 0))

const periodActive = computed(() => year.value !== currentYear || month.value !== 0)
const periodLabel = computed(() => {
  if (month.value === 0) return String(year.value)
  return DateTime.fromObject({ year: year.value, month: month.value }).setLocale(locale.value).toFormat('LLLL yyyy')
})

function resetPeriod(): void {
  year.value = currentYear
  month.value = 0
}

watch([year, month], () => {
  const { year: _year, month: _month, ...rest } = route.query
  void router.replace({
    query: {
      ...rest,
      ...(year.value !== currentYear ? { year: String(year.value) } : {}),
      ...(month.value !== 0 ? { month: String(month.value) } : {}),
    },
  })
})

async function loadCompanies(): Promise<void> {
  try {
    const rows = await companiesApi.list()
    companies.value = rows
      .map(company => ({
        id: company.id,
        name: company.name,
        excludedFromAccounting: (company as { excludedFromAccounting?: boolean }).excludedFromAccounting === true,
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
    companiesError.value = null
  }
  catch (err) {
    companiesError.value = (err as ApiError).message
  }
}

onMounted(() => { void loadCompanies() })
</script>

<template>
  <div>
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <h1 class="text-2xl font-semibold tracking-tight text-slate-100">{{ $t('superadmin.accounting.title') }}</h1>
        <p class="mt-1 max-w-2xl text-sm text-slate-200/85">{{ $t('superadmin.accounting.subtitle') }}</p>
      </div>
    </header>

    <p class="mt-4 flex items-start gap-2 rounded-xl bg-slate-950/30 px-3 py-2 text-xs text-slate-200 ring-1 ring-white/15">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mt-0.5 size-3.5 shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="16" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12.01" y2="8" />
      </svg>
      {{ $t('superadmin.accounting.voidNotice') }}
    </p>

    <p v-if="companiesError" class="mt-3 rounded-md border border-danger-800 bg-danger-950 p-3 text-sm text-danger-300" role="alert">
      {{ $t('superadmin.accounting.errors.companies', { message: companiesError }) }}
    </p>

    <section
      class="mt-4 rounded-2xl bg-slate-900/70 p-3 shadow-glass-lg ring-1 ring-slate-700/50 backdrop-blur-xl"
      :aria-label="$t('superadmin.accounting.period.title')"
    >
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div class="flex min-w-0 items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4 shrink-0 text-slate-300" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          <h2 class="text-sm font-semibold text-slate-100">{{ $t('superadmin.accounting.period.title') }}</h2>
          <span class="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-900">{{ periodLabel }}</span>
        </div>
        <button
          type="button"
          class="rounded-xl px-2.5 py-1.5 text-xs font-medium text-white/90 ring-1 ring-white/20 hover:bg-white/15 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
          :disabled="!periodActive"
          @click="resetPeriod"
        >
          {{ $t('superadmin.accounting.period.reset') }}
        </button>
      </div>
      <div class="mt-2">
        <AccountingPeriodFilter v-model:year="year" v-model:month="month" />
      </div>
      <p class="mt-2 text-xs text-slate-400">{{ $t('superadmin.accounting.period.hint') }}</p>
    </section>

    <div class="mt-4 inline-flex flex-wrap rounded-xl bg-slate-950/25 p-1 text-xs ring-1 ring-white/20" role="tablist" :aria-label="$t('superadmin.accounting.tabsLabel')">
      <button
        v-for="option in ACCOUNTING_TABS"
        :key="option"
        type="button"
        role="tab"
        class="rounded-lg px-3 py-1.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        :class="tab === option ? 'bg-white text-slate-900 shadow-sm' : 'text-white/85 hover:bg-white/15 hover:text-white'"
        :aria-selected="tab === option"
        @click="selectTab(option)"
      >
        {{ $t(`superadmin.accounting.tabs.${option}`) }}
      </button>
    </div>

    <AccountingSummaryTab v-if="tab === 'summary'" :year="year" :month="month" />
    <AccountingIncomesTab v-else-if="tab === 'incomes'" v-model:year="year" v-model:month="month" :companies="companies" />
    <AccountingInvoicesTab v-else-if="tab === 'invoices'" v-model:year="year" v-model:month="month" :companies="companies" />
    <AccountingExpensesTab v-else v-model:year="year" v-model:month="month" :companies="companies" />
  </div>
</template>
