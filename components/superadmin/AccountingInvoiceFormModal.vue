<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { IncomeItem, InvoiceItem } from '~/composables/useAccounting'
import {
  ACCOUNTING_FILE_ACCEPT,
  ACCOUNTING_MAX_FILE_BYTES,
  ACCOUNTING_XML_ACCEPT,
  accountingCustomerKey,
  formatMoney,
  splitIncomeSelection,
  sumMoney,
  toDateInputValue,
  todayDateInputValue,
} from '~/composables/useAccounting'

interface CustomerOption {
  key: string
  name: string
  count: number
  totals: string
}

const props = defineProps<{
  open: boolean
  invoice: InvoiceItem | null
  preselected: IncomeItem[]
}>()

const emit = defineEmits<{
  close: []
  saved: []
}>()

const { t } = useI18n()
const api = useAccounting()
const format = useAccountingFormat()

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500'

const form = reactive({ number: '', issuedAt: '', note: '' })
const customerKey = ref('')
const pool = ref<IncomeItem[]>([])
const selectedIds = ref<Set<string>>(new Set())
const loadingIncomes = ref(false)
const file = ref<File | null>(null)
const fileInputKey = ref(0)
const xml = ref<File | null>(null)
const xmlInputKey = ref(0)
const formError = ref<string | null>(null)
const saving = ref(false)

const isEdit = computed(() => props.invoice !== null)
const customerLocked = computed(() => isEdit.value || props.preselected.length > 0)

const customerSearch = ref('')

const customers = computed<CustomerOption[]>(() => {
  const byKey = new Map<string, { name: string, incomes: IncomeItem[] }>()
  for (const income of pool.value) {
    const key = accountingCustomerKey(income)
    const entry = byKey.get(key) ?? { name: income.customerName, incomes: [] }
    entry.incomes.push(income)
    byKey.set(key, entry)
  }
  return [...byKey.entries()]
    .map(([key, entry]) => {
      const currencies = [...new Set(entry.incomes.map(income => income.currency))].sort()
      const totals = currencies
        .map(currency => formatMoney(
          sumMoney(entry.incomes.filter(income => income.currency === currency).map(income => income.amount)),
          currency,
        ))
        .join(' · ')
      return { key, name: entry.name, count: entry.incomes.length, totals }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
})

const visibleCustomers = computed(() => {
  const term = customerSearch.value.trim().toLowerCase()
  return term ? customers.value.filter(customer => customer.name.toLowerCase().includes(term)) : customers.value
})

const lockedCustomerName = computed(() =>
  props.invoice?.customerName ?? props.preselected[0]?.customerName ?? '',
)

const candidates = computed(() =>
  customerKey.value
    ? pool.value.filter(income => accountingCustomerKey(income) === customerKey.value)
    : [],
)

const selected = computed(() => candidates.value.filter(income => selectedIds.value.has(income.id)))
const selectedCurrencies = computed(() => [...new Set(selected.value.map(income => income.currency))])
const selectionCurrency = computed(() => selectedCurrencies.value[0] ?? null)
const mixedCurrencies = computed(() => selectedCurrencies.value.length > 1)
const runningTotal = computed(() => sumMoney(selected.value.map(income => income.amount)))

const selectionChanged = computed(() => {
  const original = props.invoice?.incomes ?? []
  if (original.length !== selected.value.length) return true
  return original.some(income => !selectedIds.value.has(income.id))
})

const canSubmit = computed(() =>
  !saving.value
  && !loadingIncomes.value
  && selected.value.length > 0
  && !mixedCurrencies.value
  && (isEdit.value || file.value !== null),
)

function mergeIncomes(first: IncomeItem[], second: IncomeItem[]): IncomeItem[] {
  const byId = new Map<string, IncomeItem>()
  for (const income of [...first, ...second]) {
    if (!byId.has(income.id)) byId.set(income.id, income)
  }
  return [...byId.values()].sort((a, b) => b.date.localeCompare(a.date))
}

async function loadPool(seed: IncomeItem[]): Promise<void> {
  loadingIncomes.value = true
  try {
    pool.value = mergeIncomes(seed, await api.uninvoicedIncomes())
  }
  catch (err) {
    formError.value = (err as ApiError).message
  }
  finally {
    loadingIncomes.value = false
  }
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const invoice = props.invoice
    const seed = invoice ? invoice.incomes : props.preselected
    form.number = invoice?.number ?? ''
    form.issuedAt = invoice ? toDateInputValue(invoice.issuedAt) : todayDateInputValue()
    form.note = invoice?.note ?? ''
    file.value = null
    fileInputKey.value += 1
    xml.value = null
    xmlInputKey.value += 1
    formError.value = null
    customerSearch.value = ''
    pool.value = seed
    selectedIds.value = new Set(seed.map(income => income.id))
    if (invoice) customerKey.value = accountingCustomerKey(invoice)
    else customerKey.value = seed[0] ? accountingCustomerKey(seed[0]) : ''
    void loadPool(seed)
  },
)

function pickCustomer(key: string): void {
  if (customerKey.value === key) return
  customerKey.value = key
  selectedIds.value = new Set()
}

function isDisabled(income: IncomeItem): boolean {
  if (selectedIds.value.has(income.id)) return false
  return selectionCurrency.value !== null && income.currency !== selectionCurrency.value
}

function toggle(income: IncomeItem): void {
  const next = new Set(selectedIds.value)
  if (next.has(income.id)) next.delete(income.id)
  else next.add(income.id)
  selectedIds.value = next
}

function onFileChange(event: Event): void {
  const chosen = (event.target as HTMLInputElement).files?.[0] ?? null
  formError.value = null
  if (chosen && chosen.size > ACCOUNTING_MAX_FILE_BYTES) {
    file.value = null
    fileInputKey.value += 1
    formError.value = t('superadmin.accounting.form.fileTooLarge')
    return
  }
  file.value = chosen
}

function onXmlChange(event: Event): void {
  const chosen = (event.target as HTMLInputElement).files?.[0] ?? null
  formError.value = null
  const invalid = chosen
    ? chosen.size > ACCOUNTING_MAX_FILE_BYTES
      ? t('superadmin.accounting.form.fileTooLarge')
      : chosen.name.toLowerCase().endsWith('.xml') ? null : t('superadmin.accounting.invoices.form.xmlInvalid')
    : null
  if (invalid) {
    xml.value = null
    xmlInputKey.value += 1
    formError.value = invalid
    return
  }
  xml.value = chosen
}

function onClose(): void {
  if (!saving.value) emit('close')
}

async function onSave(): Promise<void> {
  if (!canSubmit.value) return
  saving.value = true
  formError.value = null
  const input = {
    number: form.number.trim(),
    issuedAt: form.issuedAt,
    note: form.note.trim(),
  }
  const selection = splitIncomeSelection(selected.value)
  try {
    if (props.invoice) {
      await api.updateInvoice(props.invoice.id, input, selectionChanged.value ? selection : null, file.value, xml.value)
    }
    else if (file.value) {
      await api.createInvoice(input, selection, file.value, xml.value)
    }
    emit('saved')
  }
  catch (err) {
    formError.value = (err as ApiError).message || t('superadmin.accounting.errors.generic')
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <Modal
    :open="open"
    :title="isEdit ? t('superadmin.accounting.invoices.form.editTitle') : t('superadmin.accounting.invoices.form.createTitle')"
    :subtitle="t('superadmin.accounting.invoices.form.subtitle')"
    size="xl"
    @close="onClose"
  >
    <form id="accounting-invoice-form" class="space-y-4" @submit.prevent="onSave">
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div class="block text-sm md:col-span-2">
          <span id="accounting-invoice-customer" class="font-medium text-slate-800">{{ t('superadmin.accounting.invoices.form.customer') }}</span>
          <input v-if="customerLocked" :value="lockedCustomerName" disabled aria-labelledby="accounting-invoice-customer" :class="fieldClass">
          <template v-else>
            <p v-if="loadingIncomes" class="mt-1 text-sm text-slate-500">{{ t('common.loading') }}</p>
            <p v-else-if="customers.length === 0" class="mt-1 rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500">
              {{ t('superadmin.accounting.invoices.form.noUninvoiced') }}
            </p>
            <template v-else>
              <input
                v-model="customerSearch"
                type="search"
                :placeholder="t('superadmin.accounting.invoices.form.searchCustomer')"
                :aria-label="t('superadmin.accounting.invoices.form.searchCustomer')"
                :class="fieldClass"
              >
              <div
                role="radiogroup"
                aria-labelledby="accounting-invoice-customer"
                class="mt-2 grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2"
              >
                <button
                  v-for="customer in visibleCustomers"
                  :key="customer.key"
                  type="button"
                  role="radio"
                  :aria-checked="customerKey === customer.key"
                  class="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  :class="customerKey === customer.key
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50'"
                  @click="pickCustomer(customer.key)"
                >
                  <span class="min-w-0">
                    <span class="block truncate font-medium">{{ customer.name }}</span>
                    <span class="block text-xs" :class="customerKey === customer.key ? 'text-slate-300' : 'text-slate-500'">
                      {{ t('superadmin.accounting.invoices.form.customerPending', customer.count) }}
                    </span>
                  </span>
                  <span class="shrink-0 text-sm font-semibold tabular-nums">{{ customer.totals }}</span>
                </button>
              </div>
              <p v-if="visibleCustomers.length === 0" class="mt-2 text-sm text-slate-500">
                {{ t('superadmin.accounting.invoices.form.noCustomerMatch') }}
              </p>
              <span class="mt-1 block text-xs text-slate-500">
                {{ t('superadmin.accounting.invoices.form.customerHint') }}
              </span>
            </template>
          </template>
        </div>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.invoiceNumber') }}</span>
          <input v-model="form.number" required maxlength="60" placeholder="001-001-000000123" :class="fieldClass">
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.issuedAt') }}</span>
          <input v-model="form.issuedAt" type="date" required :class="fieldClass">
        </label>
      </div>

      <div class="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-sm font-medium text-slate-800">{{ t('superadmin.accounting.invoices.form.incomes') }}</p>
            <p class="text-xs text-slate-500">{{ t('superadmin.accounting.invoices.form.incomesHint') }}</p>
          </div>
          <p class="text-sm font-semibold tabular-nums text-slate-900">
            {{ t('superadmin.accounting.invoices.form.runningTotal', {
              count: selected.length,
              total: selectionCurrency && !mixedCurrencies ? formatMoney(runningTotal, selectionCurrency) : '—',
            }) }}
          </p>
        </div>

        <p v-if="loadingIncomes" class="mt-3 text-sm text-slate-500">{{ t('common.loading') }}</p>
        <p v-else-if="!customerKey" class="mt-3 text-sm text-slate-500">
          {{ customers.length === 0 ? t('superadmin.accounting.invoices.form.noUninvoiced') : t('superadmin.accounting.invoices.form.pickCustomerFirst') }}
        </p>
        <p v-else-if="candidates.length === 0" class="mt-3 text-sm text-slate-500">
          {{ t('superadmin.accounting.invoices.form.noUninvoiced') }}
        </p>
        <ul v-else class="mt-3 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
          <li v-for="income in candidates" :key="income.id">
            <label
              class="flex items-center gap-3 px-3 py-2 text-sm"
              :class="isDisabled(income) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-slate-50'"
            >
              <input
                type="checkbox"
                class="size-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                :checked="selectedIds.has(income.id)"
                :disabled="isDisabled(income)"
                @change="toggle(income)"
              >
              <span class="w-24 shrink-0 tabular-nums text-slate-500">{{ format.date(income.date) }}</span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-slate-900">{{ format.incomeLabel(income) }}</span>
                <span class="block text-xs text-slate-500">{{ format.incomeDetail(income) }}</span>
              </span>
              <span class="shrink-0 font-medium tabular-nums text-slate-900">{{ formatMoney(income.amount, income.currency) }}</span>
            </label>
          </li>
        </ul>
        <p v-if="mixedCurrencies" class="mt-2 text-xs font-medium text-danger-700" role="alert">
          {{ t('superadmin.accounting.errors.mixedCurrency') }}
        </p>
      </div>

      <label class="block text-sm">
        <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.note') }}</span>
        <textarea v-model="form.note" rows="2" maxlength="500" :class="fieldClass" />
      </label>

      <label class="block text-sm">
        <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.invoiceFile') }}</span>
        <input
          :key="fileInputKey"
          type="file"
          :accept="ACCOUNTING_FILE_ACCEPT"
          :required="!isEdit"
          class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-200"
          @change="onFileChange"
        >
        <span class="mt-1 block text-xs text-slate-500">
          {{ isEdit
            ? t('superadmin.accounting.invoices.form.fileReplaceHint', { name: invoice?.fileName ?? '' })
            : t('superadmin.accounting.invoices.form.fileRequiredHint') }}
        </span>
      </label>

      <label class="block text-sm">
        <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.invoiceXml') }}</span>
        <input
          :key="xmlInputKey"
          type="file"
          :accept="ACCOUNTING_XML_ACCEPT"
          class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-200"
          @change="onXmlChange"
        >
        <span class="mt-1 block text-xs text-slate-500">
          {{ invoice?.xmlFileName
            ? t('superadmin.accounting.invoices.form.xmlReplaceHint', { name: invoice.xmlFileName })
            : t('superadmin.accounting.invoices.form.xmlOptionalHint') }}
        </span>
      </label>

      <div v-if="formError" class="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700" role="alert">
        {{ formError }}
      </div>
    </form>

    <template #footer>
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 transition disabled:opacity-60"
          :disabled="saving"
          @click="onClose"
        >
          {{ t('common.cancel') }}
        </button>
        <button
          type="submit"
          form="accounting-invoice-form"
          class="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 transition disabled:opacity-60"
          :disabled="!canSubmit"
        >
          {{ saving ? t('common.saving') : t('common.save') }}
        </button>
      </div>
    </template>
  </Modal>
</template>
