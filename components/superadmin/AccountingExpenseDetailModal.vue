<script setup lang="ts">
import type { ExpenseItem } from '~/composables/useAccounting'
import { formatMoney } from '~/composables/useAccounting'

const props = defineProps<{
  expense: ExpenseItem | null
}>()

const emit = defineEmits<{
  close: []
  edit: [expense: ExpenseItem]
}>()

const { t } = useI18n()
const format = useAccountingFormat()

const isImage = computed(() => props.expense?.receiptMimeType?.startsWith('image/') ?? false)
const isPdf = computed(() => props.expense?.receiptMimeType === 'application/pdf')
</script>

<template>
  <Modal
    :open="expense !== null"
    :title="t('superadmin.accounting.expenses.detailTitle')"
    :subtitle="expense?.description ?? ''"
    size="xl"
    @close="emit('close')"
  >
    <div v-if="expense" class="space-y-5">
      <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm md:grid-cols-4">
        <div>
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.fields.incurredAt') }}</dt>
          <dd class="mt-0.5 tabular-nums text-slate-900">{{ format.date(expense.incurredAt) }}</dd>
        </div>
        <div>
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.fields.amount') }}</dt>
          <dd class="mt-0.5 text-base font-semibold tabular-nums text-slate-900">{{ formatMoney(expense.amount, expense.currency) }}</dd>
        </div>
        <div>
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.fields.category') }}</dt>
          <dd class="mt-0.5 text-slate-900">{{ t(`superadmin.accounting.expenseCategory.${expense.category}`) }}</dd>
        </div>
        <div>
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('common.status') }}</dt>
          <dd class="mt-0.5">
            <span
              class="inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium"
              :class="expense.status === 'VOIDED'
                ? 'border-danger-200 bg-danger-50 text-danger-700'
                : 'border-success-200 bg-success-50 text-success-700'"
            >
              {{ t(`superadmin.accounting.status.${expense.status}`) }}
            </span>
          </dd>
        </div>
        <div class="col-span-2">
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.fields.vendor') }}</dt>
          <dd class="mt-0.5 text-slate-900">{{ expense.vendor ?? '—' }}</dd>
        </div>
        <div class="col-span-2">
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.fields.company') }}</dt>
          <dd class="mt-0.5 text-slate-900">{{ expense.tenantName ?? t('superadmin.accounting.expenses.noCompany') }}</dd>
        </div>
        <div class="col-span-2 md:col-span-4">
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.fields.description') }}</dt>
          <dd class="mt-0.5 whitespace-pre-line text-slate-900">{{ expense.description }}</dd>
        </div>
        <div v-if="expense.note" class="col-span-2 md:col-span-4">
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.fields.note') }}</dt>
          <dd class="mt-0.5 whitespace-pre-line text-slate-900">{{ expense.note }}</dd>
        </div>
        <div class="col-span-2">
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.invoices.detail.registeredAt') }}</dt>
          <dd class="mt-0.5 tabular-nums text-slate-900">{{ format.date(expense.createdAt) }}</dd>
        </div>
      </dl>

      <p v-if="expense.status === 'VOIDED'" class="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
        {{ t('superadmin.accounting.invoices.detail.voided', { date: format.date(expense.voidedAt) }) }}
      </p>

      <section>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-medium text-slate-800">{{ t('superadmin.accounting.fields.receipt') }}</h3>
          <a
            v-if="expense.receiptUrl"
            :href="expense.receiptUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="text-sm font-medium text-slate-700 underline hover:text-slate-900"
          >
            {{ t('superadmin.accounting.actions.openFile') }}<template v-if="expense.receiptFileName"> · {{ expense.receiptFileName }}</template>
          </a>
        </div>
        <p v-if="!expense.receiptUrl" class="mt-2 text-sm text-slate-500">
          {{ t('superadmin.accounting.expenses.noReceipt') }}
        </p>
        <img
          v-else-if="isImage"
          :src="expense.receiptUrl"
          :alt="expense.receiptFileName ?? ''"
          class="mt-2 max-h-[28rem] w-full rounded-lg border border-slate-200 object-contain"
        >
        <iframe
          v-else-if="isPdf"
          :src="expense.receiptUrl"
          :title="expense.receiptFileName ?? t('superadmin.accounting.fields.receipt')"
          class="mt-2 h-[28rem] w-full rounded-lg border border-slate-200"
        />
      </section>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 transition"
          @click="emit('close')"
        >
          {{ t('common.close') }}
        </button>
        <button
          v-if="expense && expense.status === 'ACTIVE'"
          type="button"
          class="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 transition"
          @click="emit('edit', expense)"
        >
          {{ t('common.edit') }}
        </button>
      </div>
    </template>
  </Modal>
</template>
