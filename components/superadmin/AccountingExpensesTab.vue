<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type {
  AccountingCompanyOption,
  ExpenseCategory,
  ExpenseItem,
  PaginatedExpenses,
} from '~/composables/useAccounting'
import { ACCOUNTING_PAGE_SIZE, EXPENSE_CATEGORIES, formatMoney, accountingCurrentYear, accountingPeriodRange } from '~/composables/useAccounting'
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
  category: '' as ExpenseCategory | '',
  dateFrom: initialPeriod.dateFrom,
  dateTo: initialPeriod.dateTo,
  includeVoided: false,
})
const page = ref(1)
const data = ref<PaginatedExpenses | null>(null)
const loading = ref(true)
const busy = ref(false)
const error = ref<string | null>(null)
const feedback = ref<string | null>(null)

const formOpen = ref(false)
const editing = ref<ExpenseItem | null>(null)
const viewing = ref<ExpenseItem | null>(null)
const voiding = ref<ExpenseItem | null>(null)

watch([year, month], () => {
  const range = accountingPeriodRange(year.value, month.value)
  filters.dateFrom = range.dateFrom
  filters.dateTo = range.dateTo
})

const filtersActive = computed(() =>
  filters.tenantId !== '' || filters.category !== '' || year.value !== currentYear || month.value !== 0 || filters.includeVoided,
)

async function load(): Promise<void> {
  if (!assertDateRangeValid(filters.dateFrom, filters.dateTo)) {
    error.value = t('superadmin.accounting.errors.invalidRange')
    return
  }
  loading.value = true
  error.value = null
  try {
    data.value = await api.expenses({ ...filters, page: page.value, limit: ACCOUNTING_PAGE_SIZE })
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
  filters.category = ''
  year.value = currentYear
  month.value = 0
  filters.includeVoided = false
}

function onPage(next: number): void {
  page.value = next
  void load()
}

function openCreate(): void {
  editing.value = null
  formOpen.value = true
}

function openEdit(expense: ExpenseItem): void {
  viewing.value = null
  editing.value = expense
  formOpen.value = true
}

async function onSaved(): Promise<void> {
  formOpen.value = false
  feedback.value = t('superadmin.accounting.feedback.expenseSaved')
  await load()
}

async function onConfirmVoid(): Promise<void> {
  const expense = voiding.value
  voiding.value = null
  if (!expense || busy.value) return
  busy.value = true
  error.value = null
  feedback.value = null
  try {
    await api.voidExpense(expense.id)
    feedback.value = t('superadmin.accounting.feedback.expenseVoided')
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
      <select v-model="filters.category" :class="filterClass" :aria-label="$t('superadmin.accounting.filters.category')">
        <option value="">{{ $t('superadmin.accounting.filters.allCategories') }}</option>
        <option v-for="category in EXPENSE_CATEGORIES" :key="category" :value="category">
          {{ $t(`superadmin.accounting.expenseCategory.${category}`) }}
        </option>
      </select>
      <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-white/90">
        <input v-model="filters.includeVoided" type="checkbox" class="size-4 rounded border-white/40 bg-transparent text-slate-900 focus:ring-white">
        {{ $t('superadmin.accounting.filters.includeVoided') }}
      </label>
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
        {{ $t('superadmin.accounting.expenses.register') }}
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
        <h2 class="text-base font-medium text-slate-200">{{ $t('superadmin.accounting.expenses.empty.title') }}</h2>
        <p class="mt-1 text-sm text-slate-400">{{ $t('superadmin.accounting.expenses.empty.description') }}</p>
        <button
          type="button"
          class="mt-4 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 transition-colors"
          @click="openCreate"
        >
          {{ $t('superadmin.accounting.expenses.register') }}
        </button>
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
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.expenses.columns.date') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.expenses.columns.category') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.expenses.columns.vendor') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.expenses.columns.description') }}</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('superadmin.accounting.expenses.columns.amount') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.expenses.columns.company') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.accounting.expenses.columns.receipt') }}</th>
                <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('common.status') }}</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('common.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="expense in data.items"
                :key="expense.id"
                class="border-t border-slate-800"
                :class="expense.status === 'VOIDED' ? 'opacity-60' : ''"
              >
                <td class="whitespace-nowrap px-4 py-3 tabular-nums text-slate-300">{{ format.date(expense.incurredAt) }}</td>
                <td class="px-4 py-3 text-slate-300">{{ $t(`superadmin.accounting.expenseCategory.${expense.category}`) }}</td>
                <td class="px-4 py-3 text-slate-300">{{ expense.vendor ?? '—' }}</td>
                <td class="px-4 py-3">
                  <span class="block text-slate-100">{{ expense.description }}</span>
                  <span v-if="expense.note" class="mt-0.5 block max-w-xs truncate text-xs text-slate-400">{{ expense.note }}</span>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-100">
                  {{ formatMoney(expense.amount, expense.currency) }}
                </td>
                <td class="px-4 py-3 text-slate-300">{{ expense.tenantName ?? '—' }}</td>
                <td class="px-4 py-3">
                  <a
                    v-if="expense.receiptUrl"
                    :href="expense.receiptUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-brand-300 hover:text-white"
                  >
                    {{ $t('superadmin.accounting.actions.viewReceipt') }}
                  </a>
                  <span v-else class="text-slate-600">—</span>
                </td>
                <td class="px-4 py-3">
                  <span
                    class="inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium"
                    :class="expense.status === 'VOIDED'
                      ? 'border-danger-800 bg-danger-950 text-danger-300'
                      : 'border-success-800 bg-success-950 text-success-300'"
                  >
                    {{ $t(`superadmin.accounting.status.${expense.status}`) }}
                  </span>
                </td>
                <td class="space-x-3 whitespace-nowrap px-4 py-3 text-right text-sm">
                  <button type="button" class="text-brand-300 hover:text-white" @click="viewing = expense">
                    {{ $t('common.view') }}
                  </button>
                  <template v-if="expense.status === 'ACTIVE'">
                    <button type="button" class="text-brand-300 hover:text-white disabled:opacity-50" :disabled="busy" @click="openEdit(expense)">
                      {{ $t('common.edit') }}
                    </button>
                    <button type="button" class="text-danger-300 hover:text-danger-200 disabled:opacity-50" :disabled="busy" @click="voiding = expense">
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

    <AccountingExpenseDetailModal
      :expense="viewing"
      @close="viewing = null"
      @edit="openEdit"
    />

    <AccountingExpenseFormModal
      :open="formOpen"
      :expense="editing"
      :companies="companies"
      @close="formOpen = false"
      @saved="onSaved"
    />

    <ConfirmDialog
      :open="voiding !== null"
      :title="$t('superadmin.accounting.expenses.void.title')"
      :message="$t('superadmin.accounting.expenses.void.message', { description: voiding?.description ?? '' })"
      tone="danger"
      :confirm-label="$t('superadmin.accounting.actions.void')"
      @cancel="voiding = null"
      @confirm="onConfirmVoid"
    />
  </div>
</template>
