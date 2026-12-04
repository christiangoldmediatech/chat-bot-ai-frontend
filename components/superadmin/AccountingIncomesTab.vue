<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type {
  AccountingCompanyOption,
  IncomeItem,
  IncomeSource,
  PaginatedIncomes,
} from '~/composables/useAccounting'
import {
  ACCOUNTING_PAGE_SIZE,
  accountingCustomerKey,
  formatMoney,
  sumMoney,
  accountingCurrentYear,
  accountingPeriodRange,
} from '~/composables/useAccounting'
import { assertDateRangeValid } from '~/utils/business-date'

type InvoicedFilter = '' | 'true' | 'false'

defineProps<{
  companies: AccountingCompanyOption[]
}>()

const { t } = useI18n()
const api = useAccounting()
const format = useAccountingFormat()

const filterClass = 'rounded-xl bg-slate-950/25 px-2.5 py-2 text-xs font-medium !text-white ring-1 ring-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white [color-scheme:dark]'

const currentYear = accountingCurrentYear()
const year = defineModel<number>('year', { required: true })
const month = defineModel<number>('month', { required: true })
const initialPeriod = accountingPeriodRange(year.value, month.value)

const filters = reactive({
  tenantId: '',
  dateFrom: initialPeriod.dateFrom,
  dateTo: initialPeriod.dateTo,
  invoiced: '' as InvoicedFilter,
  source: '' as IncomeSource | '',
})
const page = ref(1)
const data = ref<PaginatedIncomes | null>(null)
const loading = ref(true)
const busy = ref(false)
const error = ref<string | null>(null)
const feedback = ref<string | null>(null)

const selection = ref<Map<string, IncomeItem>>(new Map())
const oneOffOpen = ref(false)
const editing = ref<IncomeItem | null>(null)
const invoiceOpen = ref(false)
const voiding = ref<IncomeItem | null>(null)

const selectedIncomes = computed(() => [...selection.value.values()])
const selectionAnchor = computed(() => selectedIncomes.value[0] ?? null)
const selectionTotal = computed(() => sumMoney(selectedIncomes.value.map(income => income.amount)))
watch([year, month], () => {
  const range = accountingPeriodRange(year.value, month.value)
  filters.dateFrom = range.dateFrom
  filters.dateTo = range.dateTo
})

const filtersActive = computed(() =>
  filters.tenantId !== '' || year.value !== currentYear || month.value !== 0 || filters.invoiced !== '' || filters.source !== '',
)

async function load(): Promise<void> {
  if (!assertDateRangeValid(filters.dateFrom, filters.dateTo)) {
    error.value = t('superadmin.accounting.errors.invalidRange')
    return
  }
  loading.value = true
  error.value = null
  try {
    data.value = await api.incomes({
      tenantId: filters.tenantId,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      invoiced: filters.invoiced === '' ? undefined : filters.invoiced === 'true',
      source: filters.source,
      page: page.value,
      limit: ACCOUNTING_PAGE_SIZE,
    })
  }
  catch (err) {
    error.value = (err as ApiError).message
  }
  finally {
    loading.value = false
  }
}

function clearFilters(): void {
  filters.tenantId = ''
  year.value = currentYear
  month.value = 0
  filters.invoiced = ''
  filters.source = ''
}

function onPage(next: number): void {
  page.value = next
  void load()
}

function selectionBlockReason(income: IncomeItem): string | null {
  const anchor = selectionAnchor.value
  if (!anchor || selection.value.has(income.id)) return null
  if (accountingCustomerKey(anchor) !== accountingCustomerKey(income)) {
    return t('superadmin.accounting.incomes.selection.differentCustomer')
  }
  if (anchor.currency !== income.currency) return t('superadmin.accounting.incomes.selection.differentCurrency')
  return null
}

function toggle(income: IncomeItem): void {
  const next = new Map(selection.value)
  if (next.has(income.id)) next.delete(income.id)
  else if (selectionBlockReason(income) === null) next.set(income.id, income)
  selection.value = next
}

function canManage(income: IncomeItem): boolean {
  return income.source === 'ONE_OFF' && income.invoice === null
}

function openCreate(): void {
  editing.value = null
  oneOffOpen.value = true
}

function openEdit(income: IncomeItem): void {
  editing.value = income
  oneOffOpen.value = true
}

async function onOneOffSaved(): Promise<void> {
  oneOffOpen.value = false
  selection.value = new Map()
  feedback.value = t('superadmin.accounting.feedback.incomeSaved')
  await load()
}

async function onInvoiceSaved(): Promise<void> {
  invoiceOpen.value = false
  selection.value = new Map()
  feedback.value = t('superadmin.accounting.feedback.invoiceSaved')
  await load()
}

async function onConfirmVoid(): Promise<void> {
  const income = voiding.value
  voiding.value = null
  if (!income || busy.value) return
  busy.value = true
  error.value = null
  feedback.value = null
  try {
    await api.voidOneOffIncome(income.id)
    const next = new Map(selection.value)
    next.delete(income.id)
    selection.value = next
    feedback.value = t('superadmin.accounting.feedback.incomeVoided')
  }
  catch (err) {
    error.value = (err as ApiError).message
  }
  finally {
    await load()
    busy.value = false
  }
}

watch(filters, () => {
  page.value = 1
  void load()
})

onMounted(() => { void load() })
</script>

<template>
  <div>
    <div class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-white/10 p-2 ring-1 ring-white/20 backdrop-blur-xl">
      <select v-model="filters.tenantId" :class="filterClass" :aria-label="$t('superadmin.accounting.filters.company')">
        <option value="">{{ $t('superadmin.accounting.filters.allCompanies') }}</option>
        <option v-for="company in companies" :key="company.id" :value="company.id">{{ company.name }}</option>
      </select>
      <select v-model="filters.invoiced" :class="filterClass" :aria-label="$t('superadmin.accounting.filters.invoiced')">
        <option value="">{{ $t('superadmin.accounting.filters.invoicedAll') }}</option>
        <option value="true">{{ $t('superadmin.accounting.filters.invoicedYes') }}</option>
        <option value="false">{{ $t('superadmin.accounting.filters.invoicedNo') }}</option>
      </select>
      <select v-model="filters.source" :class="filterClass" :aria-label="$t('superadmin.accounting.filters.source')">
        <option value="">{{ $t('superadmin.accounting.filters.allSources') }}</option>
        <option value="SUBSCRIPTION">{{ $t('superadmin.accounting.source.SUBSCRIPTION') }}</option>
        <option value="ONE_OFF">{{ $t('superadmin.accounting.source.ONE_OFF') }}</option>
      </select>
      <button
        type="button"
        class="rounded-xl px-2.5 py-1.5 text-xs font-medium text-white/90 ring-1 ring-white/20 hover:bg-white/15 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        :disabled="!filtersActive"
        @click="clearFilters"
      >
        {{ $t('superadmin.accounting.filters.clear') }}
      </button>
      <div class="ml-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl bg-slate-950/25 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/20 hover:bg-slate-950/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          @click="openCreate"
        >
          {{ $t('superadmin.accounting.incomes.registerOneOff') }}
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:bg-white/20 disabled:text-white/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          :disabled="selectedIncomes.length === 0"
          @click="invoiceOpen = true"
        >
          {{ $t('superadmin.accounting.incomes.createInvoice', { count: selectedIncomes.length }) }}
        </button>
      </div>
    </div>

    <div
      v-if="selectionAnchor"
      class="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary-800 bg-primary-950/80 px-4 py-3 text-sm text-primary-100"
    >
      <p class="min-w-0 flex-1">
        {{ $t('superadmin.accounting.incomes.selection.summary', {
          count: selectedIncomes.length,
          customer: selectionAnchor.customerName,
          total: formatMoney(selectionTotal, selectionAnchor.currency),
        }) }}
      </p>
      <button
        type="button"
        class="rounded-xl px-2.5 py-1.5 text-xs font-medium text-white/90 hover:bg-white/15 hover:text-white transition-colors"
        @click="selection = new Map()"
      >
        {{ $t('superadmin.accounting.incomes.selection.clear') }}
      </button>
    </div>

    <p v-if="error" class="mt-3 rounded-md border border-danger-800 bg-danger-950 p-3 text-sm text-danger-300" role="alert">
      {{ error }}
    </p>
    <p v-if="feedback" class="mt-3 rounded-md border border-success-800 bg-success-950 p-3 text-sm text-success-300" role="status">
      {{ feedback }}
    </p>

    <SpinnerInline v-if="loading && !data" class="mt-6" tone="dark" :label="$t('common.loading')" />

    <template v-else-if="data">
      <div
        v-if="data.items.length === 0"
        class="mt-4 rounded-2xl border border-dashed border-slate-700/60 bg-slate-900/40 p-12 text-center backdrop-blur-xl"
      >
        <h2 class="text-base font-medium text-slate-200">{{ $t('superadmin.accounting.incomes.empty.title') }}</h2>
        <p class="mt-1 text-sm text-slate-400">{{ $t('superadmin.accounting.incomes.empty.description') }}</p>
      </div>

      <template v-else>
        <div class="mt-4 flex flex-wrap gap-2">
          <span
            v-for="row in data.totals"
            :key="row.currency"
            class="rounded-full bg-slate-950/40 px-3 py-1 text-xs font-medium text-slate-100 ring-1 ring-white/15"
          >
            {{ $t('superadmin.accounting.totals.item', { total: formatMoney(row.total, row.currency), count: row.count }) }}
          </span>
        </div>

        <div class="mt-3 overflow-x-auto rounded-2xl bg-slate-900/70 shadow-glass-lg ring-1 ring-slate-700/50 backdrop-blur-xl">
          <table class="w-full text-sm">
            <thead class="bg-slate-950 text-slate-400">
              <tr>
                <th scope="col" class="w-10 px-4 py-3 text-left font-medium">
                  <span class="sr-only">{{ $t('superadmin.accounting.incomes.columns.select') }}</span>
                </th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.incomes.columns.date') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.incomes.columns.customer') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.incomes.columns.concept') }}</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('superadmin.accounting.incomes.columns.amount') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.incomes.columns.invoice') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.incomes.columns.receipt') }}</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('common.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="income in data.items" :key="`${income.source}-${income.id}`" class="border-t border-slate-800">
                <td class="px-4 py-3">
                  <input
                    v-if="income.invoice === null"
                    type="checkbox"
                    class="size-4 rounded border-white/40 bg-transparent text-slate-900 focus:ring-white disabled:cursor-not-allowed disabled:opacity-40"
                    :checked="selection.has(income.id)"
                    :disabled="selectionBlockReason(income) !== null"
                    :title="selectionBlockReason(income) ?? undefined"
                    :aria-label="$t('superadmin.accounting.incomes.columns.select')"
                    @change="toggle(income)"
                  >
                </td>
                <td class="whitespace-nowrap px-4 py-3 tabular-nums text-slate-300">{{ format.date(income.date) }}</td>
                <td class="px-4 py-3 text-slate-100">{{ income.customerName }}</td>
                <td class="px-4 py-3">
                  <span class="block text-slate-100">{{ format.incomeLabel(income) }}</span>
                  <span class="block text-xs text-slate-500">{{ format.incomeDetail(income) }}</span>
                  <span v-if="income.note" class="mt-0.5 block max-w-xs truncate text-xs text-slate-400">{{ income.note }}</span>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-100">
                  {{ formatMoney(income.amount, income.currency) }}
                </td>
                <td class="px-4 py-3">
                  <span v-if="income.invoice" class="font-mono text-xs text-slate-200">{{ income.invoice.number }}</span>
                  <span
                    v-else
                    class="inline-block rounded-full border border-amber-800 bg-amber-950 px-2 py-0.5 text-[11px] font-medium text-amber-300"
                  >
                    {{ $t('superadmin.accounting.incomes.uninvoicedBadge') }}
                  </span>
                </td>
                <td class="px-4 py-3">
                  <a
                    v-if="income.receiptUrl"
                    :href="income.receiptUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-brand-300 hover:text-white"
                  >
                    {{ $t('superadmin.accounting.actions.viewReceipt') }}
                  </a>
                  <span v-else class="text-slate-600">—</span>
                </td>
                <td class="space-x-3 whitespace-nowrap px-4 py-3 text-right text-sm">
                  <template v-if="canManage(income)">
                    <button type="button" class="text-brand-300 hover:text-white disabled:opacity-50" :disabled="busy" @click="openEdit(income)">
                      {{ $t('common.edit') }}
                    </button>
                    <button type="button" class="text-danger-300 hover:text-danger-200 disabled:opacity-50" :disabled="busy" @click="voiding = income">
                      {{ $t('superadmin.accounting.actions.void') }}
                    </button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <AccountingPagination :page="data.page" :limit="data.limit" :total="data.total" :disabled="loading" @change="onPage" />
      </template>
    </template>

    <AccountingOneOffIncomeFormModal
      :open="oneOffOpen"
      :income="editing"
      :companies="companies"
      @close="oneOffOpen = false"
      @saved="onOneOffSaved"
    />

    <AccountingInvoiceFormModal
      :open="invoiceOpen"
      :invoice="null"
      :preselected="selectedIncomes"
      @close="invoiceOpen = false"
      @saved="onInvoiceSaved"
    />

    <ConfirmDialog
      :open="voiding !== null"
      :title="$t('superadmin.accounting.incomes.void.title')"
      :message="$t('superadmin.accounting.incomes.void.message', { concept: voiding?.concept ?? '' })"
      tone="danger"
      :confirm-label="$t('superadmin.accounting.actions.void')"
      @cancel="voiding = null"
      @confirm="onConfirmVoid"
    />
  </div>
</template>
