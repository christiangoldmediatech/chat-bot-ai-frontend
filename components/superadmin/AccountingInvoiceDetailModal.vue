<script setup lang="ts">
import type { InvoiceItem } from '~/composables/useAccounting'
import { formatMoney } from '~/composables/useAccounting'

const props = defineProps<{
  invoice: InvoiceItem | null
}>()

const emit = defineEmits<{
  close: []
  edit: [invoice: InvoiceItem]
}>()

const { t } = useI18n()
const format = useAccountingFormat()

const isImage = computed(() => props.invoice?.fileMimeType.startsWith('image/') ?? false)
const isPdf = computed(() => props.invoice?.fileMimeType === 'application/pdf')
</script>

<template>
  <Modal
    :open="invoice !== null"
    :title="invoice ? t('superadmin.accounting.invoices.detail.title', { number: invoice.number }) : ''"
    :subtitle="invoice?.customerName ?? ''"
    size="xl"
    @close="emit('close')"
  >
    <div v-if="invoice" class="space-y-5">
      <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm md:grid-cols-4">
        <div>
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.fields.invoiceNumber') }}</dt>
          <dd class="mt-0.5 font-mono text-slate-900">{{ invoice.number }}</dd>
        </div>
        <div>
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.fields.issuedAt') }}</dt>
          <dd class="mt-0.5 tabular-nums text-slate-900">{{ format.date(invoice.issuedAt) }}</dd>
        </div>
        <div>
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.invoices.columns.total') }}</dt>
          <dd class="mt-0.5 text-base font-semibold tabular-nums text-slate-900">{{ formatMoney(invoice.total, invoice.currency) }}</dd>
        </div>
        <div>
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('common.status') }}</dt>
          <dd class="mt-0.5">
            <span
              class="inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium"
              :class="invoice.status === 'VOIDED'
                ? 'border-danger-200 bg-danger-50 text-danger-700'
                : 'border-success-200 bg-success-50 text-success-700'"
            >
              {{ t(`superadmin.accounting.status.${invoice.status}`) }}
            </span>
          </dd>
        </div>
        <div class="col-span-2">
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.invoices.columns.customer') }}</dt>
          <dd class="mt-0.5 text-slate-900">{{ invoice.customerName }}</dd>
        </div>
        <div class="col-span-2">
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.invoices.detail.registeredAt') }}</dt>
          <dd class="mt-0.5 tabular-nums text-slate-900">{{ format.date(invoice.createdAt) }}</dd>
        </div>
        <div v-if="invoice.note" class="col-span-2 md:col-span-4">
          <dt class="text-xs font-medium uppercase tracking-wider text-slate-500">{{ t('superadmin.accounting.fields.note') }}</dt>
          <dd class="mt-0.5 whitespace-pre-line text-slate-900">{{ invoice.note }}</dd>
        </div>
      </dl>

      <p v-if="invoice.status === 'VOIDED'" class="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
        {{ invoice.voidReason
          ? t('superadmin.accounting.invoices.detail.voidedWithReason', { date: format.date(invoice.voidedAt), reason: invoice.voidReason })
          : t('superadmin.accounting.invoices.detail.voided', { date: format.date(invoice.voidedAt) }) }}
      </p>

      <section>
        <h3 class="text-sm font-medium text-slate-800">{{ t('superadmin.accounting.invoices.form.incomes') }}</h3>
        <p v-if="invoice.incomes.length === 0" class="mt-2 text-sm text-slate-500">
          {{ t('superadmin.accounting.invoices.detail.noIncomes') }}
        </p>
        <ul v-else class="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
          <li
            v-for="income in invoice.incomes"
            :key="`${income.source}-${income.id}`"
            class="flex flex-wrap items-center gap-3 px-3 py-2 text-sm"
          >
            <span class="w-24 shrink-0 tabular-nums text-slate-500">{{ format.date(income.date) }}</span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-slate-900">{{ format.incomeLabel(income) }}</span>
              <span class="block text-xs text-slate-500">{{ format.incomeDetail(income) }}</span>
            </span>
            <a
              v-if="income.receiptUrl"
              :href="income.receiptUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="text-xs font-medium text-slate-700 underline hover:text-slate-900"
            >
              {{ t('superadmin.accounting.actions.viewReceipt') }}
            </a>
            <span class="shrink-0 font-medium tabular-nums text-slate-900">{{ formatMoney(income.amount, income.currency) }}</span>
          </li>
        </ul>
      </section>

      <section>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-medium text-slate-800">{{ t('superadmin.accounting.fields.invoiceFile') }}</h3>
          <div class="flex flex-wrap gap-3 text-sm">
            <a
              :href="invoice.fileUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="font-medium text-slate-700 underline hover:text-slate-900"
            >
              {{ t('superadmin.accounting.actions.openFile') }} · {{ invoice.fileName }}
            </a>
            <a
              v-if="invoice.xmlUrl"
              :href="invoice.xmlUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="font-medium text-slate-700 underline hover:text-slate-900"
            >
              {{ t('superadmin.accounting.actions.openXml') }} · {{ invoice.xmlFileName }}
            </a>
          </div>
        </div>
        <img
          v-if="isImage"
          :src="invoice.fileUrl"
          :alt="invoice.fileName"
          class="mt-2 max-h-[28rem] w-full rounded-lg border border-slate-200 object-contain"
        >
        <iframe
          v-else-if="isPdf"
          :src="invoice.fileUrl"
          :title="invoice.fileName"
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
          v-if="invoice && invoice.status === 'ACTIVE'"
          type="button"
          class="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 transition"
          @click="emit('edit', invoice)"
        >
          {{ t('common.edit') }}
        </button>
      </div>
    </template>
  </Modal>
</template>
