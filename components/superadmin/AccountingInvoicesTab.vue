<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type {
  AccountingCompanyOption,
  AccountingRecordStatus,
  InvoiceItem,
  PaginatedInvoices,
} from '~/composables/useAccounting'
import { ACCOUNTING_PAGE_SIZE, formatMoney, accountingCurrentYear, accountingPeriodRange } from '~/composables/useAccounting'
import { assertDateRangeValid } from '~/utils/business-date'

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
  status: '' as AccountingRecordStatus | '',
})
const page = ref(1)
const data = ref<PaginatedInvoices | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const feedback = ref<string | null>(null)

const expanded = ref<Set<string>>(new Set())
const formOpen = ref(false)
const editing = ref<InvoiceItem | null>(null)
const viewing = ref<InvoiceItem | null>(null)
const voiding = ref<InvoiceItem | null>(null)
const voidBusy = ref(false)
const voidError = ref<string | null>(null)

watch([year, month], () => {
  const range = accountingPeriodRange(year.value, month.value)
  filters.dateFrom = range.dateFrom
  filters.dateTo = range.dateTo
})

const filtersActive = computed(() =>
  filters.tenantId !== '' || year.value !== currentYear || month.value !== 0 || filters.status !== '',
)

async function load(): Promise<void> {
  if (!assertDateRangeValid(filters.dateFrom, filters.dateTo)) {
    error.value = t('superadmin.accounting.errors.invalidRange')
    return
  }
  loading.value = true
  error.value = null
  try {
    data.value = await api.invoices({ ...filters, page: page.value, limit: ACCOUNTING_PAGE_SIZE })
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
  filters.status = ''
}

function onPage(next: number): void {
  page.value = next
  void load()
}

function toggleExpanded(id: string): void {
  const next = new Set(expanded.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expanded.value = next
}

function openCreate(): void {
  editing.value = null
  formOpen.value = true
}

function openEdit(invoice: InvoiceItem): void {
  viewing.value = null
  editing.value = invoice
  formOpen.value = true
}

function openVoid(invoice: InvoiceItem): void {
  voidError.value = null
  voiding.value = invoice
}

async function onSaved(): Promise<void> {
  formOpen.value = false
  feedback.value = t('superadmin.accounting.feedback.invoiceSaved')
  await load()
}

async function onConfirmVoid(reason: string): Promise<void> {
  const invoice = voiding.value
  if (!invoice || voidBusy.value) return
  voidBusy.value = true
  voidError.value = null
  try {
    await api.voidInvoice(invoice.id, reason)
    voiding.value = null
    feedback.value = t('superadmin.accounting.feedback.invoiceVoided')
    await load()
  }
  catch (err) {
    voidError.value = (err as ApiError).message
  }
  finally {
    voidBusy.value = false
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
      <select v-model="filters.status" :class="filterClass" :aria-label="$t('common.status')">
        <option value="">{{ $t('superadmin.accounting.filters.allStatuses') }}</option>
        <option value="ACTIVE">{{ $t('superadmin.accounting.status.ACTIVE') }}</option>
        <option value="VOIDED">{{ $t('superadmin.accounting.status.VOIDED') }}</option>
      </select>
      <button
        type="button"
        class="rounded-xl px-2.5 py-1.5 text-xs font-medium text-white/90 ring-1 ring-white/20 hover:bg-white/15 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        :disabled="!filtersActive"
        @click="clearFilters"
      >
        {{ $t('superadmin.accounting.filters.clear') }}
      </button>
      <button
        type="button"
        class="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        @click="openCreate"
      >
        {{ $t('superadmin.accounting.invoices.create') }}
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
        <h2 class="text-base font-medium text-slate-200">{{ $t('superadmin.accounting.invoices.empty.title') }}</h2>
        <p class="mt-1 text-sm text-slate-400">{{ $t('superadmin.accounting.invoices.empty.description') }}</p>
        <button
          type="button"
          class="mt-4 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 transition-colors"
          @click="openCreate"
        >
          {{ $t('superadmin.accounting.invoices.create') }}
        </button>
      </div>

      <template v-else>
        <div class="mt-4 overflow-x-auto rounded-2xl bg-slate-900/70 shadow-glass-lg ring-1 ring-slate-700/50 backdrop-blur-xl">
          <table class="w-full text-sm">
            <thead class="bg-slate-950 text-slate-400">
              <tr>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.invoices.columns.number') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.invoices.columns.issuedAt') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.invoices.columns.customer') }}</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('superadmin.accounting.invoices.columns.total') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.invoices.columns.incomes') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('common.status') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.invoices.columns.file') }}</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('common.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="invoice in data.items" :key="invoice.id">
                <tr class="border-t border-slate-800" :class="invoice.status === 'VOIDED' ? 'opacity-60' : ''">
                  <td class="px-4 py-3 font-mono text-sm">
                    <button type="button" class="text-slate-100 underline decoration-slate-600 underline-offset-4 hover:text-white" @click="viewing = invoice">
                      {{ invoice.number }}
                    </button>
                  </td>
                  <td class="whitespace-nowrap px-4 py-3 tabular-nums text-slate-300">{{ format.date(invoice.issuedAt) }}</td>
                  <td class="px-4 py-3 text-slate-100">{{ invoice.customerName }}</td>
                  <td class="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-100">
                    {{ formatMoney(invoice.total, invoice.currency) }}
                  </td>
                  <td class="px-4 py-3">
                    <button
                      type="button"
                      class="text-brand-300 hover:text-white"
                      :aria-expanded="expanded.has(invoice.id)"
                      @click="toggleExpanded(invoice.id)"
                    >
                      {{ $t('superadmin.accounting.invoices.incomesCount', { count: invoice.incomes.length }) }}
                    </button>
                  </td>
                  <td class="px-4 py-3">
                    <span
                      class="inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium"
                      :class="invoice.status === 'VOIDED'
                        ? 'border-danger-800 bg-danger-950 text-danger-300'
                        : 'border-success-800 bg-success-950 text-success-300'"
                    >
                      {{ $t(`superadmin.accounting.status.${invoice.status}`) }}
                    </span>
                  </td>
                  <td class="px-4 py-3">
                    <a
                      :href="invoice.fileUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-brand-300 hover:text-white"
                      :title="invoice.fileName"
                    >
                      {{ $t('superadmin.accounting.actions.openFile') }}
                    </a>
                    <a
                      v-if="invoice.xmlUrl"
                      :href="invoice.xmlUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="ml-3 text-brand-300 hover:text-white"
                      :title="invoice.xmlFileName ?? ''"
                    >
                      {{ $t('superadmin.accounting.actions.openXml') }}
                    </a>
                  </td>
                  <td class="space-x-3 whitespace-nowrap px-4 py-3 text-right text-sm">
                    <button type="button" class="text-brand-300 hover:text-white" @click="viewing = invoice">
                      {{ $t('common.view') }}
                    </button>
                    <template v-if="invoice.status === 'ACTIVE'">
                      <button type="button" class="text-brand-300 hover:text-white" @click="openEdit(invoice)">
                        {{ $t('common.edit') }}
                      </button>
                      <button type="button" class="text-danger-300 hover:text-danger-200" @click="openVoid(invoice)">
                        {{ $t('superadmin.accounting.actions.void') }}
                      </button>
                    </template>
                  </td>
                </tr>
                <tr v-if="expanded.has(invoice.id)" class="bg-slate-950/50">
                  <td colspan="8" class="px-4 py-3">
                    <p v-if="invoice.note" class="text-xs text-slate-300">
                      {{ $t('superadmin.accounting.invoices.detail.note', { note: invoice.note }) }}
                    </p>
                    <p v-if="invoice.status === 'VOIDED'" class="mt-1 text-xs text-danger-300">
                      {{ invoice.voidReason
                        ? $t('superadmin.accounting.invoices.detail.voidedWithReason', { date: format.date(invoice.voidedAt), reason: invoice.voidReason })
                        : $t('superadmin.accounting.invoices.detail.voided', { date: format.date(invoice.voidedAt) }) }}
                    </p>
                    <p v-if="invoice.incomes.length === 0" class="mt-2 text-xs text-slate-400">
                      {{ $t('superadmin.accounting.invoices.detail.noIncomes') }}
                    </p>
                    <ul v-else class="mt-2 divide-y divide-slate-800 rounded-xl ring-1 ring-slate-800">
                      <li
                        v-for="income in invoice.incomes"
                        :key="`${income.source}-${income.id}`"
                        class="flex flex-wrap items-center gap-3 px-3 py-2 text-sm"
                      >
                        <span class="w-24 shrink-0 tabular-nums text-slate-400">{{ format.date(income.date) }}</span>
                        <span class="min-w-0 flex-1">
                          <span class="block truncate text-slate-100">{{ format.incomeLabel(income) }}</span>
                          <span class="block text-xs text-slate-500">{{ format.incomeDetail(income) }}</span>
                        </span>
                        <a
                          v-if="income.receiptUrl"
                          :href="income.receiptUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="text-xs text-brand-300 hover:text-white"
                        >
                          {{ $t('superadmin.accounting.actions.viewReceipt') }}
                        </a>
                        <span class="shrink-0 font-medium tabular-nums text-slate-100">{{ formatMoney(income.amount, income.currency) }}</span>
                      </li>
                    </ul>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>

        <AccountingPagination :page="data.page" :limit="data.limit" :total="data.total" :disabled="loading" @change="onPage" />
      </template>
    </template>

    <AccountingInvoiceFormModal
      :open="formOpen"
      :invoice="editing"
      :preselected="[]"
      @close="formOpen = false"
      @saved="onSaved"
    />

    <AccountingInvoiceDetailModal
      :invoice="viewing"
      @close="viewing = null"
      @edit="openEdit"
    />

    <AccountingInvoiceVoidModal
      :invoice="voiding"
      :busy="voidBusy"
      :error="voidError"
      @close="voiding = null"
      @confirm="onConfirmVoid"
    />
  </div>
</template>
