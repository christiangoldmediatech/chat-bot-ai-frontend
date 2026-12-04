<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type {
  AccountingCompanyOption,
  IncomeItem,
  OneOffIncomeCategory,
} from '~/composables/useAccounting'
import {
  ACCOUNTING_AMOUNT_PATTERN,
  ACCOUNTING_CURRENCY_PATTERN,
  ACCOUNTING_DEFAULT_CURRENCY,
  ACCOUNTING_FILE_ACCEPT,
  ACCOUNTING_MAX_FILE_BYTES,
  ONE_OFF_INCOME_CATEGORIES,
  toDateInputValue,
  todayDateInputValue,
} from '~/composables/useAccounting'

type CustomerMode = 'company' | 'external'

const props = defineProps<{
  open: boolean
  income: IncomeItem | null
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
  customerMode: 'company' as CustomerMode,
  tenantId: '',
  customerName: '',
  category: 'OTHER' as OneOffIncomeCategory,
  concept: '',
  amount: '',
  currency: ACCOUNTING_DEFAULT_CURRENCY,
  receivedAt: '',
  note: '',
})
const file = ref<File | null>(null)
const fileInputKey = ref(0)
const formError = ref<string | null>(null)
const saving = ref(false)

const isEdit = computed(() => props.income !== null)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const row = props.income
    form.customerMode = row ? (row.tenantId ? 'company' : 'external') : 'company'
    form.tenantId = row?.tenantId ?? ''
    form.customerName = row?.customerName ?? ''
    form.category = row?.category ?? 'OTHER'
    form.concept = row?.concept ?? ''
    form.amount = row?.amount ?? ''
    form.currency = row?.currency ?? ACCOUNTING_DEFAULT_CURRENCY
    form.receivedAt = row ? toDateInputValue(row.date) : todayDateInputValue()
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
  const external = form.customerMode === 'external'
  if (!isEdit.value && !external && !form.tenantId) {
    formError.value = t('superadmin.accounting.oneOff.companyRequired')
    return
  }
  saving.value = true
  formError.value = null
  const shared = {
    category: form.category,
    concept: form.concept.trim(),
    amount: form.amount.trim(),
    currency: form.currency.trim().toUpperCase(),
    receivedAt: form.receivedAt,
    note: form.note.trim(),
  }
  try {
    if (props.income) {
      await api.updateOneOffIncome(
        props.income.id,
        external ? { ...shared, customerName: form.customerName.trim() } : shared,
        file.value,
      )
    }
    else {
      await api.createOneOffIncome(
        external
          ? { ...shared, customerName: form.customerName.trim() }
          : { ...shared, tenantId: form.tenantId },
        file.value,
      )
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
    :title="isEdit ? t('superadmin.accounting.oneOff.editTitle') : t('superadmin.accounting.oneOff.createTitle')"
    :subtitle="t('superadmin.accounting.oneOff.subtitle')"
    size="lg"
    @close="onClose"
  >
    <form id="accounting-one-off-form" class="space-y-4" @submit.prevent="onSave">
      <fieldset v-if="!isEdit" class="text-sm">
        <legend class="font-medium text-slate-800">{{ t('superadmin.accounting.oneOff.customerType') }}</legend>
        <div class="mt-2 flex flex-wrap gap-4">
          <label class="inline-flex cursor-pointer items-center gap-2 text-slate-700">
            <input v-model="form.customerMode" type="radio" value="company" class="size-4 border-slate-300 text-slate-900 focus:ring-slate-900">
            {{ t('superadmin.accounting.oneOff.customerCompany') }}
          </label>
          <label class="inline-flex cursor-pointer items-center gap-2 text-slate-700">
            <input v-model="form.customerMode" type="radio" value="external" class="size-4 border-slate-300 text-slate-900 focus:ring-slate-900">
            {{ t('superadmin.accounting.oneOff.customerExternal') }}
          </label>
        </div>
      </fieldset>

      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label v-if="form.customerMode === 'company'" class="block text-sm md:col-span-2">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.company') }}</span>
          <select v-if="!isEdit" v-model="form.tenantId" required :class="fieldClass">
            <option value="" disabled>{{ t('superadmin.accounting.form.selectCompany') }}</option>
            <option v-for="company in companies" :key="company.id" :value="company.id">{{ company.name }}</option>
          </select>
          <input v-else :value="form.customerName" disabled :class="fieldClass">
          <span v-if="isEdit" class="mt-1 block text-xs text-slate-500">{{ t('superadmin.accounting.form.companyLocked') }}</span>
        </label>
        <label v-else class="block text-sm md:col-span-2">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.customerName') }}</span>
          <input v-model="form.customerName" required maxlength="160" :class="fieldClass">
          <span class="mt-1 block text-xs text-slate-500">{{ t('superadmin.accounting.oneOff.customerNameHint') }}</span>
        </label>

        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.category') }}</span>
          <select v-model="form.category" required :class="fieldClass">
            <option v-for="category in ONE_OFF_INCOME_CATEGORIES" :key="category" :value="category">
              {{ t(`superadmin.accounting.incomeCategory.${category}`) }}
            </option>
          </select>
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.receivedAt') }}</span>
          <input v-model="form.receivedAt" type="date" required :class="fieldClass">
        </label>
        <label class="block text-sm md:col-span-2">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.concept') }}</span>
          <input
            v-model="form.concept"
            required
            maxlength="200"
            :placeholder="t('superadmin.accounting.oneOff.conceptPlaceholder')"
            :class="fieldClass"
          >
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('superadmin.accounting.fields.amount') }}</span>
          <input
            v-model="form.amount"
            required
            inputmode="decimal"
            :pattern="ACCOUNTING_AMOUNT_PATTERN"
            placeholder="350.00"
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
          {{ isEdit && income?.receiptUrl ? t('superadmin.accounting.form.fileReplaceHint') : t('superadmin.accounting.form.fileOptionalHint') }}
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
          form="accounting-one-off-form"
          class="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 transition disabled:opacity-60"
          :disabled="saving"
        >
          {{ saving ? t('common.saving') : t('common.save') }}
        </button>
      </div>
    </template>
  </Modal>
</template>
