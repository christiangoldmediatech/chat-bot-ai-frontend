<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type {
  AccountingCompanyOption,
  ExpenseCategory,
  ExpenseItem,
} from '~/composables/useAccounting'
import {
  ACCOUNTING_AMOUNT_PATTERN,
  ACCOUNTING_CURRENCY_PATTERN,
  ACCOUNTING_DEFAULT_CURRENCY,
  ACCOUNTING_FILE_ACCEPT,
  ACCOUNTING_MAX_FILE_BYTES,
  EXPENSE_CATEGORIES,
  toDateInputValue,
  todayDateInputValue,
} from '~/composables/useAccounting'

const props = defineProps<{
  open: boolean
  expense: ExpenseItem | null
  companies: AccountingCompanyOption[]
}>()

const emit = defineEmits<{
  close: []
  saved: []
}>()

const { t } = useI18n()
const api = useAccounting()

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500'

const form = reactive({
  tenantId: '',
  category: 'INFRASTRUCTURE' as ExpenseCategory,
  vendor: '',
  description: '',
  amount: '',
  currency: ACCOUNTING_DEFAULT_CURRENCY,
  incurredAt: '',
  note: '',
})
const file = ref<File | null>(null)
const fileInputKey = ref(0)
const formError = ref<string | null>(null)
const saving = ref(false)

const isEdit = computed(() => props.expense !== null)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const row = props.expense
    form.tenantId = row?.tenantId ?? ''
    form.category = row?.category ?? 'INFRASTRUCTURE'
    form.vendor = row?.vendor ?? ''
    form.description = row?.description ?? ''
    form.amount = row?.amount ?? ''
    form.currency = row?.currency ?? ACCOUNTING_DEFAULT_CURRENCY
    form.incurredAt = row ? toDateInputValue(row.incurredAt) : todayDateInputValue()
    form.note = row?.note ?? ''
    file.value = null
    fileInputKey.value += 1
    formError.value = null
  },
)

function onFileChange(event: Event): void {
  const selected = (event.target as HTMLInputElement).files?.[0] ?? null
  formError.value = null
  if (selected && selected.size > ACCOUNTING_MAX_FILE_BYTES) {
    file.value = null
    fileInputKey.value += 1
    formError.value = t('superadmin.accounting.form.fileTooLarge')
    return
  }
  file.value = selected
}

function onClose(): void {
  if (!saving.value) emit('close')
}

async function onSave(): Promise<void> {
  if (saving.value) return
  saving.value = true
  formError.value = null
  const shared = {
    category: form.category,
    vendor: form.vendor.trim(),
    description: form.description.trim(),
    amount: form.amount.trim(),
    currency: form.currency.trim().toUpperCase(),
    incurredAt: form.incurredAt,
    note: form.note.trim(),
  }
  try {
    if (props.expense) await api.updateExpense(props.expense.id, shared, file.value)
    else await api.createExpense(form.tenantId ? { ...shared, tenantId: form.tenantId } : shared, file.value)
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
    :title="isEdit ? t('superadmin.accounting.expenses.editTitle') : t('superadmin.accounting.expenses.createTitle')"
    :subtitle="t('superadmin.accounting.expenses.formSubtitle')"
    size="lg"
    @close="onClose"
  >
    <form id="accounting-expense-form" class="space-y-4" @submit.prevent="onSave">
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.category') }}</span>
          <select v-model="form.category" required :class="fieldClass">
            <option v-for="category in EXPENSE_CATEGORIES" :key="category" :value="category">
              {{ t(`superadmin.accounting.expenseCategory.${category}`) }}
            </option>
          </select>
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.incurredAt') }}</span>
          <input v-model="form.incurredAt" type="date" required :class="fieldClass">
        </label>
        <label class="block text-sm md:col-span-2">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.description') }}</span>
          <input
            v-model="form.description"
            required
            maxlength="200"
            :placeholder="t('superadmin.accounting.expenses.descriptionPlaceholder')"
            :class="fieldClass"
          >
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.vendor') }} {{ t('common.optional') }}</span>
          <input v-model="form.vendor" maxlength="160" :class="fieldClass">
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.company') }} {{ t('common.optional') }}</span>
          <select v-model="form.tenantId" :disabled="isEdit" :class="fieldClass">
            <option value="">{{ t('superadmin.accounting.expenses.noCompany') }}</option>
            <option v-for="company in companies" :key="company.id" :value="company.id">{{ company.name }}</option>
          </select>
          <span class="mt-1 block text-xs text-slate-500">
            {{ isEdit ? t('superadmin.accounting.form.companyLocked') : t('superadmin.accounting.expenses.companyHint') }}
          </span>
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.amount') }}</span>
          <input
            v-model="form.amount"
            required
            inputmode="decimal"
            :pattern="ACCOUNTING_AMOUNT_PATTERN"
            placeholder="48.50"
            :class="fieldClass"
          >
          <span class="mt-1 block text-xs text-slate-500">{{ t('superadmin.accounting.form.amountHint') }}</span>
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.currency') }}</span>
          <input
            v-model="form.currency"
            required
            maxlength="3"
            :pattern="ACCOUNTING_CURRENCY_PATTERN"
            class="uppercase"
            :class="fieldClass"
          >
        </label>
      </div>

      <label class="block text-sm">
        <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.note') }}</span>
        <textarea v-model="form.note" rows="2" maxlength="500" :class="fieldClass" />
      </label>

      <label class="block text-sm">
        <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.receipt') }}</span>
        <input
          :key="fileInputKey"
          type="file"
          :accept="ACCOUNTING_FILE_ACCEPT"
          class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-200"
          @change="onFileChange"
        >
        <span class="mt-1 block text-xs text-slate-500">
          {{ isEdit && expense?.receiptUrl ? t('superadmin.accounting.form.fileReplaceHint') : t('superadmin.accounting.form.fileOptionalHint') }}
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
          form="accounting-expense-form"
          class="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 transition disabled:opacity-60"
          :disabled="saving"
        >
          {{ saving ? t('common.saving') : t('common.save') }}
        </button>
      </div>
    </template>
  </Modal>
</template>
