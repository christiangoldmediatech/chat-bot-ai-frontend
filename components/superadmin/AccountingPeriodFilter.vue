<script setup lang="ts">
import { DateTime } from 'luxon'
import { accountingCurrentYear } from '~/composables/useAccounting'

const year = defineModel<number>('year', { required: true })
const month = defineModel<number>('month', { required: true })

const { locale } = useI18n()

const YEARS_BACK = 5

const years = computed(() => {
  const current = accountingCurrentYear()
  const first = Math.min(current - YEARS_BACK, year.value)
  return Array.from({ length: current - first + 1 }, (_, index) => current - index)
})

const months = computed(() =>
  Array.from({ length: 12 }, (_, index) => {
    const date = DateTime.fromObject({ year: 2000, month: index + 1 }).setLocale(locale.value)
    return { value: index + 1, short: date.toFormat('LLL').replace('.', ''), long: date.toFormat('LLLL') }
  }),
)

const selectClass = 'rounded-xl bg-slate-950/25 px-2.5 py-2 text-xs font-medium !text-white ring-1 ring-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white [color-scheme:dark]'
const pillClass = 'rounded-lg px-2.5 py-1.5 font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'
const activeClass = 'bg-white text-slate-900 shadow-sm'
const idleClass = 'text-white/85 hover:bg-white/15 hover:text-white'
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <select v-model.number="year" :class="selectClass" :aria-label="$t('superadmin.accounting.filters.year')">
      <option v-for="option in years" :key="option" :value="option">{{ option }}</option>
    </select>
    <div
      class="inline-flex max-w-full flex-wrap rounded-xl bg-slate-950/25 p-1 text-xs ring-1 ring-white/20"
      role="group"
      :aria-label="$t('superadmin.accounting.filters.month')"
    >
      <button
        type="button"
        :class="[pillClass, month === 0 ? activeClass : idleClass]"
        :aria-pressed="month === 0"
        @click="month = 0"
      >
        {{ $t('superadmin.accounting.filters.wholeYear') }}
      </button>
      <button
        v-for="option in months"
        :key="option.value"
        type="button"
        :class="[pillClass, month === option.value ? activeClass : idleClass]"
        :aria-pressed="month === option.value"
        :title="option.long"
        @click="month = option.value"
      >
        {{ option.short }}
      </button>
    </div>
  </div>
</template>
