<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { AccountingCompanyOption, AccountingTab } from '~/composables/useAccounting'
import { ACCOUNTING_TABS } from '~/composables/useAccounting'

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

    <AccountingSummaryTab v-if="tab === 'summary'" />
    <AccountingIncomesTab v-else-if="tab === 'incomes'" :companies="companies" />
    <AccountingInvoicesTab v-else-if="tab === 'invoices'" :companies="companies" />
    <AccountingExpensesTab v-else :companies="companies" />
  </div>
</template>
