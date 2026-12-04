<script setup lang="ts">
import type { InvoiceItem } from '~/composables/useAccounting'

const props = defineProps<{
  invoice: InvoiceItem | null
  busy: boolean
  error: string | null
}>()

const emit = defineEmits<{
  close: []
  confirm: [reason: string]
}>()

const reason = ref('')

watch(
  () => props.invoice,
  (invoice) => {
    if (invoice) reason.value = ''
  },
)

function onClose(): void {
  if (!props.busy) emit('close')
}
</script>

<template>
  <Modal
    :open="invoice !== null"
    :title="$t('superadmin.accounting.invoices.void.title', { number: invoice?.number ?? '' })"
    :subtitle="$t('superadmin.accounting.invoices.void.subtitle')"
    size="md"
    @close="onClose"
  >
    <form id="accounting-invoice-void-form" class="space-y-4" @submit.prevent="emit('confirm', reason.trim())">
      <p class="text-sm text-slate-600">{{ $t('superadmin.accounting.invoices.void.message') }}</p>
      <label class="block text-sm">
        <span class="font-medium text-slate-800">{{ $t('superadmin.accounting.invoices.void.reason') }}</span>
        <textarea
          v-model="reason"
          rows="3"
          maxlength="500"
          class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
          :disabled="busy"
        />
        <span class="mt-1 block text-xs text-slate-500">{{ $t('superadmin.accounting.invoices.void.reasonHint') }}</span>
      </label>
      <div v-if="error" class="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700" role="alert">
        {{ error }}
      </div>
    </form>

    <template #footer>
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 transition disabled:opacity-60"
          :disabled="busy"
          @click="onClose"
        >
          {{ $t('common.cancel') }}
        </button>
        <button
          type="submit"
          form="accounting-invoice-void-form"
          class="rounded-lg bg-danger-600 px-3 py-2 text-sm font-medium text-white hover:bg-danger-700 transition disabled:opacity-60"
          :disabled="busy"
        >
          {{ busy ? $t('superadmin.accounting.actions.voiding') : $t('superadmin.accounting.actions.void') }}
        </button>
      </div>
    </template>
  </Modal>
</template>
