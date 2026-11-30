<script setup lang="ts">
import { DateTime } from 'luxon'
import type { BillingCycle } from '~/types/billing'
import { DEFAULT_BUSINESS_TIMEZONE } from '~/utils/business-date'

const props = defineProps<{
  open: boolean
  tenantName: string
  cycle: BillingCycle | null
  loading?: boolean
  error?: string | null
}>()

const emit = defineEmits<{
  cancel: []
  confirm: [payload: { startsAt?: string; endsAt: string }]
}>()

const { t } = useI18n()

const startsAt = ref('')
const endsAt = ref('')
const localError = ref<string | null>(null)

function toDayKey(iso: string): string {
  return DateTime.fromISO(iso, { zone: DEFAULT_BUSINESS_TIMEZONE }).toFormat('yyyy-MM-dd')
}

function parseDayKey(dayKey: string): DateTime {
  return DateTime.fromISO(dayKey, { zone: DEFAULT_BUSINESS_TIMEZONE }).startOf('day')
}

const originalStart = computed(() => (props.cycle ? toDayKey(props.cycle.startsAt) : ''))
const originalEnd = computed(() => (props.cycle ? toDayKey(props.cycle.endsAt) : ''))

function suggestedEnd(startDayKey: string): string {
  const cycle = props.cycle
  const start = parseDayKey(startDayKey)
  if (!cycle || !start.isValid) return endsAt.value
  if (cycle.monthsCovered > 0) {
    return start.plus({ months: cycle.monthsCovered }).toFormat('yyyy-MM-dd')
  }
  const lengthMs = new Date(cycle.endsAt).getTime() - new Date(cycle.startsAt).getTime()
  return start.plus({ milliseconds: lengthMs }).toFormat('yyyy-MM-dd')
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    startsAt.value = originalStart.value
    endsAt.value = originalEnd.value
    localError.value = null
  },
)

function onStartChange(): void {
  localError.value = null
  if (startsAt.value) endsAt.value = suggestedEnd(startsAt.value)
}

function onEndChange(): void {
  localError.value = null
}

const hasChanges = computed(
  () => startsAt.value !== originalStart.value || endsAt.value !== originalEnd.value,
)

const canSubmit = computed(
  () => !props.loading && Boolean(startsAt.value) && Boolean(endsAt.value) && hasChanges.value,
)

function onSubmit(): void {
  if (!canSubmit.value) return
  const start = parseDayKey(startsAt.value)
  const end = parseDayKey(endsAt.value)
  if (!start.isValid || !end.isValid || end <= start) {
    localError.value = t('superadmin.billing.editCycleInvalidRange')
    return
  }
  if (end <= DateTime.now()) {
    localError.value = t('superadmin.billing.editCyclePastEnd')
    return
  }
  emit('confirm', {
    startsAt: startsAt.value === originalStart.value ? undefined : startsAt.value,
    endsAt: endsAt.value,
  })
}

function onCancel(): void {
  if (props.loading) return
  emit('cancel')
}

const surfacedError = computed<string | null>(() => localError.value ?? props.error ?? null)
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
        v-if="open && cycle"
        class="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="editCycleTitle"
        @click.self="onCancel"
        @keydown.esc="onCancel"
      >
        <div class="w-full max-w-lg rounded-2xl bg-slate-900 ring-1 ring-slate-700 shadow-2xl">
          <header class="flex items-start justify-between gap-3 border-b border-slate-800 px-5 py-4">
            <div class="min-w-0">
              <h2 id="editCycleTitle" class="text-base font-semibold text-slate-100">
                {{ $t('superadmin.billing.editCycleTitle', { name: tenantName }) }}
              </h2>
              <p class="mt-1 text-xs text-slate-500">
                {{ $t('superadmin.billing.editCycleSubtitle', { tz: DEFAULT_BUSINESS_TIMEZONE }) }}
              </p>
            </div>
            <button
              type="button"
              class="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition"
              :aria-label="$t('common.close')"
              :disabled="loading"
              @click="onCancel"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </header>

          <form class="space-y-4 px-5 py-4" @submit.prevent="onSubmit">
            <p v-if="surfacedError" class="rounded-xl border border-rose-700/60 bg-rose-950/40 px-3 py-2 text-sm text-rose-200">
              {{ surfacedError }}
            </p>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label for="cycleStartsAt" class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                  {{ $t('superadmin.billing.editCycleStart') }}
                </label>
                <input
                  id="cycleStartsAt"
                  v-model="startsAt"
                  type="date"
                  required
                  class="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
                  :disabled="loading"
                  @change="onStartChange"
                >
                <p class="mt-1 text-[11px] text-slate-500">
                  {{ $t('superadmin.billing.editCycleStartHint') }}
                </p>
              </div>

              <div>
                <label for="cycleEndsAt" class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                  {{ $t('superadmin.billing.editCycleEnd') }}
                </label>
                <input
                  id="cycleEndsAt"
                  v-model="endsAt"
                  type="date"
                  required
                  class="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
                  :disabled="loading"
                  @change="onEndChange"
                >
                <p class="mt-1 text-[11px] text-slate-500">
                  {{ $t('superadmin.billing.editCycleEndHint') }}
                </p>
              </div>
            </div>

            <p class="rounded-xl bg-slate-950/60 px-3 py-2 text-xs text-slate-400 ring-1 ring-slate-800">
              {{ $t('superadmin.billing.cycleMonths', { n: cycle.monthsCovered }) }} · {{ $t('superadmin.billing.editCycleNote') }}
            </p>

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
                {{ loading ? $t('superadmin.billing.editCycleSubmitting') : $t('superadmin.billing.editCycleSubmit') }}
              </button>
            </footer>
          </form>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
