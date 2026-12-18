<script setup lang="ts">
import type {
  CalendarAppointment,
  CalendarBlock,
  CalendarViewResponse,
} from '~/types/calendar'
import {
  addDaysToDayKey,
  cancelledTone,
  formatCompactTimeRange,
  formatMinutesAsTime,
  initialsFromName,
  isoWeekdayFromDayKey,
  layoutOverlappingItems,
  pastelToneForService,
  parseHHMM,
  todayDayKeyInTz,
  toWallDayKey,
  toWallMinutes,
} from '~/utils/calendar-layout'

const props = defineProps<{
  data: CalendarViewResponse
  dayKeys: string[]
  hideCancelled: boolean
  serviceFilter: string | null
  locale: string
}>()

const emit = defineEmits<{
  clickEvent: [CalendarAppointment]
  clickBlock: [CalendarBlock]
}>()

const BUSY_MINUTE_HEIGHT = 5.0
const BUSY_HOUR_HEIGHT = 60 * BUSY_MINUTE_HEIGHT
const EMPTY_HOUR_HEIGHT = 32
const CARD_MIN_HEIGHT = 112

const NOW_TICK_MS = 60 * 1000

const now = ref(new Date())
let nowTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  nowTimer = setInterval(() => {
    now.value = new Date()
  }, NOW_TICK_MS)
})

onBeforeUnmount(() => {
  if (nowTimer) clearInterval(nowTimer)
})

const todayKey = computed(() => {
  void now.value
  return todayDayKeyInTz(props.data.timezone)
})

const gridRange = computed(() => {
  let min: number | null = null
  let max: number | null = null
  for (const day of props.data.businessHours) {
    for (const r of day.ranges) {
      const s = parseHHMM(r.start)
      const e = parseHHMM(r.end)
      if (min === null || s < min) min = s
      if (max === null || e > max) max = e
    }
  }
  if (min === null || max === null) {
    min = 8 * 60
    max = 18 * 60
  }
  for (const block of props.data.blocks) {
    if (!block.allDay) {
      const s = toWallMinutes(block.startsAt, props.data.timezone)
      const e = toWallMinutes(block.endsAt, props.data.timezone)
      if (s < min) min = s
      if (e > max) max = e
    }
  }
  for (const a of props.data.appointments) {
    if (props.hideCancelled && a.status === 'CANCELLED') continue
    const s = toWallMinutes(a.startsAt, props.data.timezone)
    const e = toWallMinutes(a.endsAt, props.data.timezone)
    if (s < min) min = s
    if (e > max) max = e
  }
  min = Math.floor(min / 60) * 60
  max = Math.ceil(max / 60) * 60
  if (max <= min) max = min + 60
  return { startMin: min, endMin: max }
})

interface RawAppointmentRow {
  appt: CalendarAppointment
  startMin: number
  endMin: number
}

interface RawBlockRow {
  block: CalendarBlock
  fullDay: boolean
  startMin: number
  endMin: number
}

function rawAppointmentsForDay(dayKey: string): RawAppointmentRow[] {
  const rows: RawAppointmentRow[] = []
  for (const a of props.data.appointments) {
    if (props.hideCancelled && a.status === 'CANCELLED') continue
    if (props.serviceFilter && a.service?.name !== props.serviceFilter) continue
    const key = toWallDayKey(a.startsAt, props.data.timezone)
    if (key !== dayKey) continue
    const startMin = toWallMinutes(a.startsAt, props.data.timezone)
    const endMin = toWallMinutes(a.endsAt, props.data.timezone)
    if (endMin <= startMin) continue
    rows.push({ appt: a, startMin, endMin })
  }
  return rows
}

function rawBlocksForDay(dayKey: string): RawBlockRow[] {
  const rows: RawBlockRow[] = []
  for (const block of props.data.blocks) {
    const startDayKey = toWallDayKey(block.startsAt, props.data.timezone)
    const endDayKey = toWallDayKey(block.endsAt, props.data.timezone)
    const lastDayKeyInclusive = block.allDay
      ? addDaysToDayKey(endDayKey, -1)
      : endDayKey
    if (dayKey < startDayKey || dayKey > lastDayKeyInclusive) continue
    const rawStart = dayKey === startDayKey
      ? toWallMinutes(block.startsAt, props.data.timezone)
      : gridRange.value.startMin
    let rawEnd = !block.allDay && dayKey === endDayKey
      ? toWallMinutes(block.endsAt, props.data.timezone)
      : gridRange.value.endMin
    if (rawEnd === 0 && dayKey !== endDayKey) rawEnd = gridRange.value.endMin
    const startsAtDayStart = dayKey !== startDayKey || rawStart <= gridRange.value.startMin
    const spansEndOfDay = dayKey !== lastDayKeyInclusive
    const fullDay = block.allDay || (startsAtDayStart && spansEndOfDay)
    const startMin = fullDay ? gridRange.value.startMin : Math.max(rawStart, gridRange.value.startMin)
    const endMin = fullDay ? gridRange.value.endMin : Math.min(rawEnd, gridRange.value.endMin)
    if (endMin <= startMin) continue
    rows.push({ block, fullDay, startMin, endMin })
  }
  return rows
}

const busyHours = computed(() => {
  const set = new Set<number>()
  for (const dayKey of props.dayKeys) {
    for (const a of rawAppointmentsForDay(dayKey)) {
      const startHour = Math.floor(a.startMin / 60) * 60
      const endHour = Math.ceil(a.endMin / 60) * 60
      for (let h = startHour; h < endHour; h += 60) set.add(h)
    }
    for (const b of rawBlocksForDay(dayKey)) {
      if (b.fullDay) continue
      const startHour = Math.floor(b.startMin / 60) * 60
      const endHour = Math.ceil(b.endMin / 60) * 60
      for (let h = startHour; h < endHour; h += 60) set.add(h)
    }
  }
  return set
})

interface HourSegment {
  startMin: number
  offsetPx: number
  heightPx: number
  busy: boolean
}

const hourSegments = computed<HourSegment[]>(() => {
  const segs: HourSegment[] = []
  let offset = 0
  for (let h = gridRange.value.startMin; h < gridRange.value.endMin; h += 60) {
    const busy = busyHours.value.has(h)
    const heightPx = busy ? BUSY_HOUR_HEIGHT : EMPTY_HOUR_HEIGHT
    segs.push({ startMin: h, offsetPx: offset, heightPx, busy })
    offset += heightPx
  }
  return segs
})

const totalHeight = computed(() => {
  const last = hourSegments.value[hourSegments.value.length - 1]
  return last ? last.offsetPx + last.heightPx : 0
})

function minuteToY(min: number): number {
  if (hourSegments.value.length === 0) return 0
  for (const seg of hourSegments.value) {
    if (min >= seg.startMin && min < seg.startMin + 60) {
      const fraction = (min - seg.startMin) / 60
      return seg.offsetPx + fraction * seg.heightPx
    }
  }
  const last = hourSegments.value[hourSegments.value.length - 1]
  if (min >= last.startMin + 60) return last.offsetPx + last.heightPx
  return 0
}

const nowY = computed<number | null>(() => {
  const min = toWallMinutes(now.value.toISOString(), props.data.timezone)
  if (min < gridRange.value.startMin || min >= gridRange.value.endMin) return null
  return minuteToY(min)
})

const hourLines = computed(() => hourSegments.value.slice(1).map(seg => seg.offsetPx))

const hourLabels = computed(() =>
  hourSegments.value.map(seg => ({
    label: formatMinutesAsTime(seg.startMin, props.locale),
    top: seg.offsetPx + seg.heightPx / 2,
    busy: seg.busy,
  })),
)

const openDaysSet = computed(() => {
  const s = new Set<number>()
  for (const d of props.data.businessHours) s.add(d.dayOfWeek)
  return s
})

const dayLabels = computed(() =>
  props.dayKeys.map((dayKey) => {
    const [y, m, d] = dayKey.split('-').map(Number)
    const date = new Date(Date.UTC(y, m - 1, d, 12))
    const weekday = new Intl.DateTimeFormat(props.locale, {
      weekday: 'short',
      timeZone: 'UTC',
    }).format(date)
    const dayNum = new Intl.DateTimeFormat(props.locale, {
      day: 'numeric',
      timeZone: 'UTC',
    }).format(date)
    const iso = isoWeekdayFromDayKey(dayKey)
    return {
      dayKey,
      weekday,
      dayNum,
      count: rawAppointmentsForDay(dayKey).length,
      isToday: dayKey === todayKey.value,
      isOpen: openDaysSet.value.has(iso),
    }
  }),
)

interface LaidOutAppointment {
  appt: CalendarAppointment
  startMin: number
  endMin: number
  columnIndex: number
  columnsInCluster: number
  topPx: number
}

function dayAppointments(dayKey: string): LaidOutAppointment[] {
  const raw = rawAppointmentsForDay(dayKey)
  return layoutOverlappingItems(
    raw.map(r => ({ item: r.appt, startMin: r.startMin, endMin: r.endMin })),
  ).map(l => ({
    appt: l.item,
    startMin: l.startMin,
    endMin: l.endMin,
    columnIndex: l.columnIndex,
    columnsInCluster: l.columnsInCluster,
    topPx: minuteToY(l.startMin),
  }))
}

interface DayBlockInfo {
  block: CalendarBlock
  fullDay: boolean
  startMin: number
  endMin: number
  topPx: number
  heightPx: number
}

function dayBlocks(dayKey: string): DayBlockInfo[] {
  return rawBlocksForDay(dayKey).map(b => ({
    block: b.block,
    fullDay: b.fullDay,
    startMin: b.startMin,
    endMin: b.endMin,
    topPx: minuteToY(b.startMin),
    heightPx: Math.max(minuteToY(b.endMin) - minuteToY(b.startMin), 40),
  }))
}

function isAppointmentInsideBlock(
  appt: CalendarAppointment,
  blocks: DayBlockInfo[],
): boolean {
  const s = toWallMinutes(appt.startsAt, props.data.timezone)
  const e = toWallMinutes(appt.endsAt, props.data.timezone)
  return blocks.some(b => b.startMin < e && b.endMin > s)
}

function appointmentTone(appt: CalendarAppointment) {
  if (appt.status === 'CANCELLED') return cancelledTone()
  return pastelToneForService(appt.service?.name ?? appt.topic ?? null)
}

function apptHourLabel(startMin: number): string {
  return formatMinutesAsTime(startMin, props.locale)
}
function apptEndLabel(endMin: number): string {
  return formatMinutesAsTime(endMin, props.locale)
}
function apptTimeRange(startMin: number, endMin: number): string {
  return formatCompactTimeRange(startMin, endMin, props.locale)
}
function apptInitials(appt: CalendarAppointment): string {
  return initialsFromName(appt.customer.name, appt.customer.phone)
}
function apptDisplayName(appt: CalendarAppointment): string {
  return appt.customer.name?.trim() || appt.customer.phone
}
function apptDisplayService(appt: CalendarAppointment): string {
  return appt.service?.name?.trim() || appt.topic || ''
}
</script>

<template>
  <div class="rounded-3xl bg-white/55 backdrop-blur-2xl ring-1 ring-white/80 shadow-[0_24px_60px_-32px_rgba(3,46,86,0.45),inset_0_1px_0_rgba(255,255,255,0.9)] overflow-clip">
    <div class="grid" :style="{ gridTemplateColumns: `72px repeat(${dayKeys.length}, minmax(0, 1fr))` }">
      <div class="sticky top-0 z-20 h-24 border-b border-slate-900/[0.06] bg-white/75 backdrop-blur-xl" />
      <div
        v-for="d in dayLabels"
        :key="`h-${d.dayKey}`"
        class="sticky top-0 z-20 h-24 border-b border-l border-slate-900/[0.06] backdrop-blur-xl flex flex-col items-center justify-center gap-1"
        :class="d.isToday ? 'bg-primary-50/85' : 'bg-white/75'"
        :aria-current="d.isToday ? 'date' : undefined"
      >
        <span
          class="text-[11px] font-semibold uppercase tracking-[0.16em]"
          :class="d.isToday ? 'text-primary-700' : (d.isOpen ? 'text-slate-500' : 'text-slate-400')"
        >{{ d.weekday }}</span>
        <span
          class="flex size-10 items-center justify-center rounded-2xl text-xl font-semibold tabular-nums tracking-tight transition-colors"
          :class="d.isToday
            ? 'bg-primary-600 text-white shadow-[0_10px_24px_-10px_rgba(7,125,220,0.9)] ring-1 ring-white/40'
            : (d.isOpen ? 'text-slate-900' : 'text-slate-400')"
        >{{ d.dayNum }}</span>
        <span
          class="flex h-4 min-w-4 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold tabular-nums"
          :class="d.count > 0
            ? (d.isToday ? 'bg-primary-600/15 text-primary-800' : 'bg-slate-900/[0.07] text-slate-700')
            : 'text-transparent'"
          :title="d.count > 0 ? $t('admin.calendarView.appointmentsCount', { count: d.count }, d.count) : undefined"
          :aria-label="d.count > 0 ? $t('admin.calendarView.appointmentsCount', { count: d.count }, d.count) : undefined"
          :aria-hidden="d.count === 0"
        >{{ d.count }}</span>
      </div>

      <div class="relative bg-white/30" :style="{ height: `${totalHeight}px` }">
        <div
          v-for="(h, i) in hourLabels"
          :key="i"
          class="absolute right-3 -translate-y-1/2 text-[11px] tabular-nums"
          :class="h.busy ? 'font-semibold text-slate-700' : 'font-medium text-slate-400'"
          :style="{ top: `${h.top}px` }"
        >
          {{ h.label }}
        </div>
      </div>

      <div
        v-for="d in dayLabels"
        :key="`c-${d.dayKey}`"
        class="relative border-l border-slate-900/[0.06]"
        :class="[d.isToday
          ? 'bg-primary-100/30'
          : (d.isOpen ? 'bg-white/25' : 'bg-slate-400/10 bg-[repeating-linear-gradient(135deg,transparent_0_9px,rgba(100,116,139,0.10)_9px_10px)]')]"
        :style="{ height: `${totalHeight}px` }"
      >
        <div
          v-for="y in hourLines"
          :key="`line-${d.dayKey}-${y}`"
          class="pointer-events-none absolute inset-x-0 border-t border-slate-900/[0.05]"
          :style="{ top: `${y}px` }"
          aria-hidden="true"
        />

        <div v-if="!d.isOpen && dayAppointments(d.dayKey).length === 0 && dayBlocks(d.dayKey).length === 0" class="absolute inset-x-0 top-4 flex justify-center">
          <span class="rounded-full bg-white/70 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 ring-1 ring-white/80 backdrop-blur-sm">{{ $t('admin.calendarView.closed') }}</span>
        </div>

        <button
          v-for="b in dayBlocks(d.dayKey)"
          :key="`blk-${b.block.id}-${d.dayKey}`"
          type="button"
          class="absolute inset-x-2 flex items-start justify-center overflow-hidden rounded-2xl border border-dashed border-amber-500/70 bg-amber-100/60 bg-[repeating-linear-gradient(135deg,transparent_0_9px,rgba(217,119,6,0.16)_9px_11px)] text-left transition hover:border-amber-600 hover:bg-amber-100/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer"
          :style="{ top: `${b.topPx + 4}px`, height: `${Math.max(b.heightPx - 8, 60)}px` }"
          :title="$t('admin.calendarView.editBlockHint')"
          @click.stop="emit('clickBlock', b.block)"
        >
          <div v-if="b.fullDay" class="mx-2 mt-6 rounded-2xl bg-white/85 backdrop-blur-sm px-3 py-3 text-center ring-1 ring-amber-300/80 shadow-sm max-w-[92%]">
            <p class="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-700">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 shrink-0" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
            </svg>
              {{ $t('admin.calendarView.mobile.blocked') }}
            </p>
            <p class="mt-1 text-sm font-semibold text-amber-950">{{ b.block.reason }}</p>
            <p v-if="b.block.publicMessage" class="mt-1 text-xs text-amber-900/80 leading-relaxed">{{ b.block.publicMessage }}</p>
          </div>
          <div v-else class="mt-2 flex max-w-[90%] items-center gap-1 rounded-lg bg-white/85 backdrop-blur-sm px-2 py-1 text-[11px] font-medium text-amber-950 ring-1 ring-amber-300/80 shadow-sm">
            <span class="text-amber-700">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 shrink-0" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
            </svg>
            </span>
            <span class="truncate">{{ b.block.reason }} · {{ apptHourLabel(b.startMin) }} — {{ apptEndLabel(b.endMin) }}</span>
          </div>
        </button>

        <button
          v-for="item in dayAppointments(d.dayKey)"
          :key="`app-${item.appt.id}`"
          type="button"
          class="absolute rounded-2xl ring-1 shadow-[0_6px_16px_-10px_rgba(3,46,86,0.45)] text-left overflow-hidden transition duration-200 ease-out hover:z-10 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-14px_rgba(3,46,86,0.55)] focus:outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-primary-500 motion-reduce:transform-none motion-reduce:transition-none"
          :class="[appointmentTone(item.appt).bg, appointmentTone(item.appt).ring, (isAppointmentInsideBlock(item.appt, dayBlocks(d.dayKey)) || item.appt.status === 'CANCELLED') ? 'opacity-50 hover:opacity-80' : '']"
          :style="{
            top: `${item.topPx}px`,
            minHeight: `${CARD_MIN_HEIGHT}px`,
            left: `calc(${(item.columnIndex / item.columnsInCluster) * 100}% + 4px)`,
            width: `calc(${(1 / item.columnsInCluster) * 100}% - 8px)`,
          }"
          @click.stop="emit('clickEvent', item.appt)"
        >
          <span class="absolute inset-y-2.5 left-1.5 w-1 rounded-full" :class="appointmentTone(item.appt).accent" aria-hidden="true" />
          <div class="flex items-start gap-2 py-2 pl-4 pr-2.5">
            <div
              class="shrink-0 flex size-8 items-center justify-center rounded-full text-[11px] font-bold ring-2 ring-white/70"
              :class="[appointmentTone(item.appt).avatarBg, appointmentTone(item.appt).avatarText]"
            >
              {{ apptInitials(item.appt) }}
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-[11px] font-medium leading-tight truncate tabular-nums" :class="appointmentTone(item.appt).subText">
                {{ apptTimeRange(item.startMin, item.endMin) }}
              </div>
              <div class="mt-0.5 text-[13px] font-semibold leading-snug line-clamp-2" :class="appointmentTone(item.appt).text">
                {{ apptDisplayName(item.appt) }}
              </div>
              <div v-if="apptDisplayService(item.appt)" class="mt-0.5 text-[11px] leading-tight truncate" :class="appointmentTone(item.appt).subText">
                {{ apptDisplayService(item.appt) }}
              </div>
            </div>
          </div>
        </button>

        <div
          v-if="d.isToday && nowY !== null"
          class="pointer-events-none absolute inset-x-0 z-[5] flex items-center"
          :style="{ top: `${nowY}px` }"
          aria-hidden="true"
        >
          <span class="-ml-1 size-2 rounded-full bg-danger-500 shadow-[0_0_0_3px_rgba(244,63,94,0.2)]" />
          <span class="h-px flex-1 bg-danger-500/80" />
        </div>
      </div>
    </div>
  </div>
</template>
