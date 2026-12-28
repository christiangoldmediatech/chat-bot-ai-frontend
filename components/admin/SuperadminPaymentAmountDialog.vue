<script setup lang="ts">
import type { BillingPayment } from '~/types/billing'

const props = defineProps<{
  open: boolean
  payment: BillingPayment | null
  loading?: boolean
  error?: string | null
}>()

const emit = defineEmits<{
  cancel: []
  confirm: [amount: number]
}>()

const amountText = ref('')
const amount = computed<number | null>(() => parsePaymentAmount(amountText.value))
const showInvalid = computed(() => amountText.value.trim().length > 0 && amount.value === null)
const canSubmit = computed(() => !props.loading && amount.value !== null)

watch(
  () => props.open,
  (open) => {
    if (open) amountText.value = ''
  },
)

function onSubmit(): void {
  if (!canSubmit.value || amount.value === null) return
  emit('confirm', amount.value)
}

function onCancel(): void {
  if (props.loading) return
  emit('cancel')
}
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-150"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-100"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="open && payment"
        class="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="paymentAmountDialogTitle"
        @click.self="onCancel"
        @keydown.esc="onCancel"
      >
        <div class="w-full max-w-md rounded-2xl bg-slate-900 ring-1 ring-slate-700 shadow-2xl">
          <header class="border-b border-slate-800 px-5 py-4">
            <h2 id="paymentAmountDialogTitle" class="text-base font-semibold text-slate-100">
              {{ $t('superadmin.billing.amountDialogTitle') }}
            </h2>
            <p class="mt-1 text-xs text-slate-500">
              {{ $t('superadmin.billing.amountDialogSubtitle', {
                date: new Date(payment.paidAt).toLocaleDateString(),
                amount: payment.amount.toFixed(2),
                currency: payment.currency,
              }) }}
            </p>
          </header>

          <form class="space-y-4 px-5 py-4" @submit.prevent="onSubmit">
            <p v-if="error" class="rounded-xl border border-rose-700/60 bg-rose-950/40 px-3 py-2 text-sm text-rose-200" role="alert">
              {{ error }}
            </p>

            <div>
              <label for="confirmPaymentAmount" class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                {{ $t('superadmin.billing.fieldAmount', { currency: payment.currency }) }}
              </label>
              <input
                id="confirmPaymentAmount"
                v-model="amountText"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                required
                :aria-invalid="showInvalid"
                aria-describedby="confirmPaymentAmountHint"
                class="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
                :placeholder="payment.amount.toFixed(2)"
                :disabled="loading"
              >
              <p v-if="showInvalid" class="mt-1 text-[11px] text-rose-300" role="alert">
                {{ $t('superadmin.billing.amountInvalid') }}
              </p>
              <p id="confirmPaymentAmountHint" class="mt-1 text-[11px] text-slate-500">
                {{ $t('superadmin.billing.amountDialogHint') }}
              </p>
            </div>

            <footer class="flex items-center justify-end gap-2 border-t border-slate-800 pt-4">
              <button
                type="button"
                class="rounded-xl border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-60 transition"
                :disabled="loading"
                @click="onCancel"
              >
                {{ $t('common.cancel') }}
              </button>
              <button
                type="submit"
                class="rounded-xl bg-white px-4 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100 disabled:opacity-60 disabled:cursor-not-allowed transition"
                :disabled="!canSubmit"
              >
                {{ loading ? $t('superadmin.billing.amountSaving') : $t('superadmin.billing.amountSave') }}
              </button>
            </footer>
          </form>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
