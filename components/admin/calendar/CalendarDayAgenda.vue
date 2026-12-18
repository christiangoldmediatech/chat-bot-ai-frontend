<script setup lang="ts">
import type {
  CalendarAppointment,
  CalendarBlock,
  CalendarViewResponse,
} from '~/types/calendar'
import type { PastelTone } from '~/utils/calendar-layout'
import {
  addDaysToDayKey,
  cancelledTone,
  formatCompactTimeRange,
  initialsFromName,
  isoWeekdayFromDayKey,
  pastelToneForService,
  toWallDayKey,
  toWallMinutes,
} from '~/utils/calendar-layout'

const props = defineProps<{
  data: CalendarViewResponse
  dayKey: string
  hideCancelled: boolean
  serviceFilter: string | null
  locale: string
  loading: boolean
}>()

const emit = defineEmits<{
  clickEvent: [CalendarAppointment]
  clickBlock: [CalendarBlock]
}>()

const MINUTES_PER_DAY = 24 * 60

interface AppointmentEntry {
  kind: 'appointment'
  key: string
  appt: CalendarAppointment
  startMin: number
  endMin: number
}

interface BlockEntry {
  kind: 'block'
  key: string
  block: CalendarBlock
  startMin: number
  endMin: number
}

type AgendaEntry = AppointmentEntry | BlockEntry

const dayBlocks = computed(() => {
  const fullDay: CalendarBlock[] = []
  const partial: BlockEntry[] = []
  for (const block of props.data.blocks) {
    const startDayKey = toWallDayKey(block.startsAt, props.data.timezone)
    const endDayKey = toWallDayKey(block.endsAt, props.data.timezone)
    const lastDayKey = block.allDay ? addDaysToDayKey(endDayKey, -1) : endDayKey
    if (props.dayKey < startDayKey || props.dayKey > lastDayKey) continue
    const startMin = !block.allDay && props.dayKey === startDayKey
      ? toWallMinutes(block.startsAt, props.data.timezone)
      : 0
    const endMin = !block.allDay && props.dayKey === endDayKey
      ? toWallMinutes(block.endsAt, props.data.timezone)
      : MINUTES_PER_DAY
    if (endMin <= startMin) continue
    if (block.allDay || (startMin === 0 && endMin === MINUTES_PER_DAY)) {
      fullDay.push(block)
      continue
    }
    partial.push({ kind: 'block', key: `block-${block.id}`, block, startMin, endMin })
  }
  return { fullDay, partial }
})

const dayAppointments = computed<AppointmentEntry[]>(() => {
  const rows: AppointmentEntry[] = []
  for (const appt of props.data.appointments) {
    if (props.hideCancelled && appt.status === 'CANCELLED') continue
    if (props.serviceFilter && appt.service?.name !== props.serviceFilter) continue
    if (toWallDayKey(appt.startsAt, props.data.timezone) !== props.dayKey) continue
    const startMin = toWallMinutes(appt.startsAt, props.data.timezone)
    const endMin = toWallMinutes(appt.endsAt, props.data.timezone)
    if (endMin <= startMin) continue
    rows.push({ kind: 'appointment', key: `appointment-${appt.id}`, appt, startMin, endMin })
  }
  return rows
})

const entries = computed<AgendaEntry[]>(() =>
  [...dayAppointments.value, ...dayBlocks.value.partial].sort(
    (a, b) => a.startMin - b.startMin || a.endMin - b.endMin,
  ),
)

const isOpenDay = computed(() => {
  const weekday = isoWeekdayFromDayKey(props.dayKey)
  return props.data.businessHours.some(day => day.dayOfWeek === weekday)
})

const isEmpty = computed(() =>
  entries.value.length === 0 && dayBlocks.value.fullDay.length === 0,
)

function isAttenuated(entry: AppointmentEntry): boolean {
  if (entry.appt.status === 'CANCELLED') return true
  if (dayBlocks.value.fullDay.length > 0) return true
  return dayBlocks.value.partial.some(
    block => block.startMin < entry.endMin && block.endMin > entry.startMin,
  )
}

function tone(appt: CalendarAppointment): PastelTone {
  if (appt.status === 'CANCELLED') return cancelledTone()
  return pastelToneForService(appt.service?.name ?? appt.topic ?? null)
}

function timeRange(entry: AgendaEntry): string {
  return formatCompactTimeRange(entry.startMin, entry.endMin, props.locale)
}

function initials(appt: CalendarAppointment): string {
  return initialsFromName(appt.customer.name, appt.customer.phone)
}

function displayName(appt: CalendarAppointment): string {
  return appt.customer.name?.trim() || appt.customer.phone
}

function displayService(appt: CalendarAppointment): string {
  return appt.service?.name?.trim() || appt.topic || ''
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center justify-between gap-3 px-1">
      <p class="text-xs font-medium uppercase tracking-wider text-slate-500">
        {{ $t('admin.calendarView.mobile.appointmentCount', { count: dayAppointments.length }, dayAppointments.length) }}
      </p>
      <SpinnerInline v-if="loading" />
    </div>

    <button
      v-for="block in dayBlocks.fullDay"
      :key="`full-${block.id}`"
      type="button"
      class="flex w-full items-start gap-3 rounded-2xl border border-dashed border-amber-500/70 bg-amber-100/60 bg-[repeating-linear-gradient(135deg,transparent_0_9px,rgba(217,119,6,0.16)_9px_11px)] p-4 text-left transition-colors active:bg-amber-100/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
      @click="emit('clickBlock', block)"
    >
      <span class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-white/85 text-amber-700 ring-1 ring-amber-300/80" aria-hidden="true">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4">
          <circle cx="12" cy="12" r="9" />
          <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
        </svg>
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-amber-700">
          {{ $t('admin.calendarView.mobile.blocked') }} · {{ $t('admin.calendarView.mobile.allDay') }}
        </span>
        <span class="mt-0.5 block text-sm font-semibold text-amber-950 break-words">{{ block.reason }}</span>
        <span v-if="block.publicMessage" class="mt-1 block text-xs leading-relaxed text-amber-900/80 break-words">{{ block.publicMessage }}</span>
      </span>
    </button>

    <ol v-if="entries.length > 0" class="space-y-2">
      <li v-for="entry in entries" :key="entry.key">
        <button
          v-if="entry.kind === 'appointment'"
          type="button"
          class="flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-2 shadow-sm transition active:scale-[0.99] focus:outline-none focus-visible:ring-primary-500"
          :class="[tone(entry.appt).bg, tone(entry.appt).ring, isAttenuated(entry) ? 'opacity-60' : '']"
          @click="emit('clickEvent', entry.appt)"
        >
          <span
            class="flex size-11 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-2 ring-white/60"
            :class="[tone(entry.appt).avatarBg, tone(entry.appt).avatarText]"
            aria-hidden="true"
          >
            {{ initials(entry.appt) }}
          </span>
          <span class="min-w-0 flex-1">
            <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="text-xs font-semibold tabular-nums" :class="tone(entry.appt).subText">{{ timeRange(entry) }}</span>
              <span
                v-if="entry.appt.status !== 'CREATED'"
                class="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                :class="tone(entry.appt).text"
              >
                {{ $t(`admin.calendarView.status.${entry.appt.status.toLowerCase()}`) }}
              </span>
            </span>
            <span class="mt-0.5 block text-[15px] font-bold leading-snug break-words" :class="tone(entry.appt).text">
              {{ displayName(entry.appt) }}
            </span>
            <span v-if="displayService(entry.appt)" class="mt-0.5 block text-xs leading-snug break-words" :class="tone(entry.appt).subText">
              {{ displayService(entry.appt) }}
            </span>
          </span>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4 shrink-0" :class="tone(entry.appt).subText" aria-hidden="true">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>

        <button
          v-else
          type="button"
          class="flex w-full items-center gap-3 rounded-2xl border border-dashed border-amber-500/70 bg-amber-100/60 bg-[repeating-linear-gradient(135deg,transparent_0_9px,rgba(217,119,6,0.16)_9px_11px)] p-3 text-left transition-colors active:bg-amber-100/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          @click="emit('clickBlock', entry.block)"
        >
          <span class="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/85 text-amber-700 ring-1 ring-amber-300/80" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4">
              <circle cx="12" cy="12" r="9" />
              <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
            </svg>
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-xs font-semibold tabular-nums text-amber-700">
              {{ $t('admin.calendarView.mobile.blocked') }} · {{ timeRange(entry) }}
            </span>
            <span class="mt-0.5 block text-sm font-semibold text-amber-950 break-words">{{ entry.block.reason }}</span>
          </span>
        </button>
      </li>
    </ol>

    <div
      v-if="isEmpty && !loading"
      class="rounded-2xl border border-dashed border-slate-300/60 bg-white/40 px-6 py-10 text-center"
    >
      <p class="text-sm font-medium text-slate-700">{{ $t('admin.calendarView.mobile.emptyDay') }}</p>
      <p v-if="!isOpenDay" class="mt-1 text-xs text-slate-500">{{ $t('admin.calendarView.mobile.closedDay') }}</p>
    </div>
  </div>
</template>
