<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { CalendarAppointment, CalendarBlock, CalendarViewResponse } from '~/types/calendar'
import type { ScheduleBlock } from '~/types/schedule'
import type { Service } from '~/types/service'
import {
  addDaysToDayKey,
  formatTimezoneOffset,
  getBrowserTimezone,
  startOfIsoWeek,
  todayDayKeyInTz,
  toWallDayKey,
} from '~/utils/calendar-layout'

const props = defineProps<{
  botId: string
  tenantId?: string
}>()

const { locale } = useI18n()
const route = useRoute()
const router = useRouter()
const cal = useCalendar(props.tenantId)
const services = useServices(props.tenantId)
const scheduleBlocksApi = useScheduleBlocks(props.tenantId)

type ViewMode = 'week' | 'day'

const MOBILE_MEDIA_QUERY = '(max-width: 767px)'
const AUTO_REFRESH_INTERVAL_MS = 60 * 1000

const anchorDay = ref<string>('')
const view = ref<ViewMode>('week')
const hideCancelled = ref(true)
const serviceFilter = ref<string | null>(null)
const serviceOptions = ref<Service[]>([])
const data = ref<CalendarViewResponse | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const selected = ref<CalendarAppointment | null>(null)
const isMobile = ref(import.meta.client && window.matchMedia(MOBILE_MEDIA_QUERY).matches)
const effectiveView = computed<ViewMode>(() => (isMobile.value ? 'day' : view.value))

const initialViewParam = route.query.view
const initialDateParam = route.query.date
if (initialViewParam === 'day' || initialViewParam === 'week') {
  view.value = initialViewParam
}

const activeTimezone = computed(() => data.value?.timezone ?? getBrowserTimezone())

const timezoneLabel = computed(() => {
  const tz = activeTimezone.value
  const offset = formatTimezoneOffset(tz)
  return offset ? `${tz} · ${offset}` : tz
})

const hasUrlDate = typeof initialDateParam === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam)

function initAnchor(): void {
  if (hasUrlDate) {
    anchorDay.value = initialDateParam as string
    return
  }
  anchorDay.value = todayDayKeyInTz(activeTimezone.value)
}

const dayKeys = computed<string[]>(() => {
  if (!anchorDay.value) return []
  if (effectiveView.value === 'day') return [anchorDay.value]
  return weekDayKeys.value
})

const weekDayKeys = computed<string[]>(() => {
  if (!anchorDay.value) return []
  const start = startOfIsoWeek(anchorDay.value)
  return Array.from({ length: 7 }, (_, i) => addDaysToDayKey(start, i))
})

const fetchDayKeys = computed<string[]>(() => (isMobile.value ? weekDayKeys.value : dayKeys.value))

const rangeIsoFrom = computed(() => {
  if (fetchDayKeys.value.length === 0) return ''
  return `${fetchDayKeys.value[0]}T00:00:00.000Z`
})
const rangeIsoTo = computed(() => {
  if (fetchDayKeys.value.length === 0) return ''
  const last = fetchDayKeys.value[fetchDayKeys.value.length - 1]
  return `${addDaysToDayKey(last, 1)}T00:00:00.000Z`
})

const rangeLabel = computed(() => {
  if (dayKeys.value.length === 0) return ''
  const first = dayKeys.value[0]
  const last = dayKeys.value[dayKeys.value.length - 1]
  const fmt = (dk: string): Date => {
    const [y, m, d] = dk.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d, 12))
  }
  const short = (d: Date): string =>
    new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d)
  const long = (d: Date): string =>
    new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d)
  if (effectiveView.value === 'day') return long(fmt(first))
  return `${short(fmt(first))} — ${long(fmt(last))}`
})

function dayKeyToUtcNoon(dayKey: string): Date {
  const [y, m, d] = dayKey.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

const mobileDayLabel = computed(() => {
  if (!anchorDay.value) return ''
  return new Intl.DateTimeFormat(locale.value, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(dayKeyToUtcNoon(anchorDay.value))
})

const appointmentCountByDay = computed(() => {
  const counts = new Map<string, number>()
  if (!data.value) return counts
  for (const appt of data.value.appointments) {
    if (hideCancelled.value && appt.status === 'CANCELLED') continue
    if (serviceFilter.value && appt.service?.name !== serviceFilter.value) continue
    const key = toWallDayKey(appt.startsAt, data.value.timezone)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
})

const weekStripDays = computed(() => {
  const today = todayDayKeyInTz(activeTimezone.value)
  return weekDayKeys.value.map((dayKey) => {
    const date = dayKeyToUtcNoon(dayKey)
    return {
      dayKey,
      weekday: new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(date),
      dayNum: new Intl.DateTimeFormat(locale.value, { day: 'numeric', timeZone: 'UTC' }).format(date),
      fullLabel: new Intl.DateTimeFormat(locale.value, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date),
      isToday: dayKey === today,
      isSelected: dayKey === anchorDay.value,
      count: appointmentCountByDay.value.get(dayKey) ?? 0,
    }
  })
})

function onPickDate(event: Event): void {
  const value = (event.target as HTMLInputElement).value
  if (value) anchorDay.value = value
}

let loadSequence = 0
let lastLoadedAt = 0

async function load(): Promise<void> {
  if (!rangeIsoFrom.value || !rangeIsoTo.value) return
  loadSequence += 1
  loading.value = true
  error.value = null
  try {
    data.value = await cal.get(props.botId, rangeIsoFrom.value, rangeIsoTo.value)
    lastLoadedAt = Date.now()
    if (!anchorDay.value) initAnchor()
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    loading.value = false
  }
}

async function loadServices(): Promise<void> {
  try {
    serviceOptions.value = await services.list(props.botId)
  } catch {
    serviceOptions.value = []
  }
}

function syncUrl(): void {
  router.replace({
    query: {
      ...route.query,
      view: view.value,
      date: anchorDay.value,
    },
  })
}

function goPrev(): void {
  const step = effectiveView.value === 'day' ? -1 : -7
  anchorDay.value = addDaysToDayKey(anchorDay.value, step)
}
function goNext(): void {
  const step = effectiveView.value === 'day' ? 1 : 7
  anchorDay.value = addDaysToDayKey(anchorDay.value, step)
}
function goToday(): void {
  anchorDay.value = todayDayKeyInTz(activeTimezone.value)
}

function setView(v: ViewMode): void {
  view.value = v
}

watch([anchorDay, view], () => {
  syncUrl()
})

watch([rangeIsoFrom, rangeIsoTo], () => {
  void load()
})

let mobileQuery: MediaQueryList | null = null

function onMobileQueryChange(event: MediaQueryListEvent): void {
  isMobile.value = event.matches
}

onBeforeUnmount(() => {
  mobileQuery?.removeEventListener('change', onMobileQueryChange)
})

onMounted(async () => {
  mobileQuery = window.matchMedia(MOBILE_MEDIA_QUERY)
  isMobile.value = mobileQuery.matches
  mobileQuery.addEventListener('change', onMobileQueryChange)
  initAnchor()
  await loadServices()
  await load()
  if (!hasUrlDate && data.value) {
    const trueToday = todayDayKeyInTz(activeTimezone.value)
    if (trueToday !== anchorDay.value) {
      anchorDay.value = trueToday
    }
  }
})

function onEventClick(appt: CalendarAppointment): void {
  selected.value = appt
}

// ── Schedule blocks (create / edit from the calendar view) ───────────────────
const blockModalOpen = ref(false)
const blockModalMode = ref<'create' | 'edit'>('create')
const editingBlockFull = ref<ScheduleBlock | null>(null)
const blockPrefill = ref<{ date?: string; startsAt?: string; endsAt?: string; type?: 'FULL_DAY' | 'HOURS' } | null>(null)
const loadingBlockDetail = ref(false)

function openCreateBlock(): void {
  blockModalMode.value = 'create'
  editingBlockFull.value = null
  // Prefill with today's anchor day so the modal opens on the day the user is viewing.
  blockPrefill.value = anchorDay.value ? { date: anchorDay.value, type: 'FULL_DAY' } : null
  blockModalOpen.value = true
}

async function onBlockClick(block: CalendarBlock): Promise<void> {
  // The calendar/view endpoint returns a slim shape; the modal wants the full
  // ScheduleBlock (with affectedMeetings). Fetch the list on demand and pick
  // the matching row — a small trade-off vs. adding a get-by-id endpoint.
  blockModalMode.value = 'edit'
  blockPrefill.value = null
  editingBlockFull.value = null
  loadingBlockDetail.value = true
  blockModalOpen.value = true
  try {
    const list = await scheduleBlocksApi.list(props.botId)
    editingBlockFull.value = list.find((b) => b.id === block.id) ?? null
  } catch {
    editingBlockFull.value = null
  } finally {
    loadingBlockDetail.value = false
  }
}

function onBlockSaved(): void {
  void load()
}

const appointmentModalOpen = ref(false)
const activeServiceOptions = computed(() => serviceOptions.value.filter((s) => s.isActive))

function onAppointmentSaved(): void {
  void load()
}

const isInteracting = computed(
  () => selected.value !== null || blockModalOpen.value || appointmentModalOpen.value,
)

let refreshTimer: ReturnType<typeof setInterval> | null = null
let refreshing = false

function isStale(): boolean {
  return Date.now() - lastLoadedAt >= AUTO_REFRESH_INTERVAL_MS
}

async function refreshSilently(): Promise<void> {
  if (refreshing || loading.value || document.hidden || isInteracting.value) return
  const from = rangeIsoFrom.value
  const to = rangeIsoTo.value
  if (!from || !to) return
  const sequence = loadSequence
  refreshing = true
  try {
    const fresh = await cal.get(props.botId, from, to)
    if (sequence !== loadSequence) return
    data.value = fresh
    lastLoadedAt = Date.now()
  } catch {
    return
  } finally {
    refreshing = false
  }
}

function stopAutoRefresh(): void {
  if (refreshTimer === null) return
  clearInterval(refreshTimer)
  refreshTimer = null
}

function startAutoRefresh(): void {
  stopAutoRefresh()
  refreshTimer = setInterval(() => {
    void refreshSilently()
  }, AUTO_REFRESH_INTERVAL_MS)
}

function onVisibilityChange(): void {
  if (document.hidden) {
    stopAutoRefresh()
    return
  }
  if (isStale()) void refreshSilently()
  startAutoRefresh()
}

watch(isInteracting, (interacting) => {
  if (!interacting && isStale()) void refreshSilently()
})

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
  if (!document.hidden) startAutoRefresh()
})

onBeforeUnmount(() => {
  stopAutoRefresh()
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <section class="rounded-2xl bg-white ring-1 ring-slate-200 shadow-glass p-4 sm:p-6 space-y-4">
    <header v-if="isMobile" class="space-y-3">
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          :aria-label="$t('admin.calendarView.previous')"
          @click="goPrev"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <label class="relative flex min-w-0 flex-1 flex-col items-center rounded-xl px-2 py-1 leading-tight transition-colors active:bg-slate-100 focus-within:ring-2 focus-within:ring-primary-500">
          <span class="flex max-w-full items-center gap-1.5">
            <span class="truncate text-base font-semibold text-slate-900 first-letter:uppercase">{{ mobileDayLabel }}</span>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 shrink-0 text-slate-400" aria-hidden="true"><polyline points="6 9 12 15 18 9" /></svg>
          </span>
          <span class="max-w-full truncate text-[11px] font-medium text-slate-500">{{ timezoneLabel }}</span>
          <input
            type="date"
            :value="anchorDay"
            :aria-label="$t('admin.calendarView.mobile.pickDate')"
            class="absolute inset-0 size-full cursor-pointer text-base opacity-0"
            @change="onPickDate"
          >
        </label>
        <button
          type="button"
          class="flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          :aria-label="$t('admin.calendarView.next')"
          @click="goNext"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
        </button>
      </div>

      <div class="grid grid-cols-7 gap-1" role="group" :aria-label="$t('admin.calendarView.mobile.weekStrip')">
        <button
          v-for="day in weekStripDays"
          :key="day.dayKey"
          type="button"
          class="flex flex-col items-center gap-1 rounded-xl py-1.5 transition-colors active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          :aria-pressed="day.isSelected"
          :aria-label="day.fullLabel"
          @click="anchorDay = day.dayKey"
        >
          <span class="text-[10px] font-medium uppercase tracking-wider" :class="day.isSelected ? 'text-slate-900' : 'text-slate-500'">{{ day.weekday }}</span>
          <span
            class="flex size-9 items-center justify-center rounded-full text-sm font-semibold transition-colors"
            :class="day.isSelected
              ? 'bg-slate-900 text-white shadow-glass'
              : (day.isToday ? 'text-primary-700 ring-1 ring-primary-300 bg-primary-50' : 'text-slate-700')"
          >{{ day.dayNum }}</span>
          <span
            class="flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums"
            :class="day.count > 0 ? 'bg-primary-100 text-primary-700' : 'text-transparent'"
            :aria-hidden="day.count === 0"
          >{{ day.count }}</span>
        </button>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          class="h-11 shrink-0 rounded-xl border border-slate-200 px-3.5 text-sm font-medium text-slate-700 transition-colors active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          @click="goToday"
        >
          {{ $t('admin.calendarView.today') }}
        </button>
        <select
          v-model="serviceFilter"
          :aria-label="$t('admin.calendarView.filters.allServices')"
          class="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white/80 px-3 text-base text-slate-700 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
        >
          <option :value="null">{{ $t('admin.calendarView.filters.allServices') }}</option>
          <option v-for="s in serviceOptions" :key="s.id" :value="s.name">{{ s.name }}</option>
        </select>
      </div>

      <label class="flex min-h-11 items-center gap-2.5 px-1 text-sm text-slate-600">
        <input v-model="hideCancelled" type="checkbox" class="size-5 rounded border-slate-300 text-primary-600 focus:ring-primary-500">
        <span>{{ $t('admin.calendarView.filters.hideCancelled') }}</span>
      </label>

      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-primary-600 px-3 py-2 text-sm font-medium text-white shadow-sm transition-colors active:bg-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
          @click="appointmentModalOpen = true"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4 shrink-0" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          {{ $t('admin.calendarView.newAppointment') }}
        </button>
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-sm font-medium text-white shadow-sm transition-colors active:bg-amber-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
          @click="openCreateBlock"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4 shrink-0" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          {{ $t('admin.calendarView.newBlock') }}
        </button>
      </div>
    </header>

    <header v-else class="flex flex-wrap items-center gap-3">
      <div class="inline-flex rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
          :class="view === 'week' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'"
          @click="setView('week')"
        >{{ $t('admin.calendarView.viewWeek') }}</button>
        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm font-medium transition"
          :class="view === 'day' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'"
          @click="setView('day')"
        >{{ $t('admin.calendarView.viewDay') }}</button>
      </div>

      <div class="flex items-center gap-1">
        <button type="button" class="rounded-lg p-2 text-slate-600 hover:bg-slate-100" @click="goPrev">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <button type="button" class="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100" @click="goToday">
          {{ $t('admin.calendarView.today') }}
        </button>
        <button type="button" class="rounded-lg p-2 text-slate-600 hover:bg-slate-100" @click="goNext">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4"><polyline points="9 18 15 12 9 6" /></svg>
        </button>
      </div>

      <div class="flex flex-col leading-tight">
        <span class="text-base font-semibold text-slate-900 capitalize">{{ rangeLabel }}</span>
        <span class="text-[11px] font-medium text-slate-500" :title="activeTimezone">{{ timezoneLabel }}</span>
      </div>

      <div class="ml-auto flex items-center gap-3 flex-wrap">
        <label class="inline-flex items-center gap-2 text-sm text-slate-600">
          <input v-model="hideCancelled" type="checkbox" class="size-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500">
          <span>{{ $t('admin.calendarView.filters.hideCancelled') }}</span>
        </label>
        <select v-model="serviceFilter" class="rounded-lg border border-slate-200 bg-white/80 px-2 py-1.5 text-sm text-slate-700 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500">
          <option :value="null">{{ $t('admin.calendarView.filters.allServices') }}</option>
          <option v-for="s in serviceOptions" :key="s.id" :value="s.name">{{ s.name }}</option>
        </select>
        <input type="date" :value="anchorDay" class="rounded-lg border border-slate-200 bg-white/80 px-2 py-1.5 text-sm text-slate-700 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500" @change="(e) => { const v = (e.target as HTMLInputElement).value; if (v) anchorDay = v }">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-700 shadow-sm transition"
          @click="appointmentModalOpen = true"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          {{ $t('admin.calendarView.newAppointment') }}
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-700 shadow-sm transition"
          @click="openCreateBlock"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          {{ $t('admin.calendarView.newBlock') }}
        </button>
      </div>
    </header>

    <p v-if="error" class="rounded-xl border border-danger-200 bg-danger-50/80 p-3 text-sm text-danger-700">{{ error }}</p>

    <div v-if="loading && !data" class="rounded-2xl bg-white/60 ring-1 ring-slate-200/60 p-8 text-center">
      <SpinnerInline />
    </div>

    <CalendarDayAgenda
      v-else-if="data && isMobile"
      :data="data"
      :day-key="anchorDay"
      :hide-cancelled="hideCancelled"
      :service-filter="serviceFilter"
      :locale="locale"
      :loading="loading"
      @click-event="onEventClick"
      @click-block="onBlockClick"
    />

    <CalendarWeekView
      v-else-if="data"
      :data="data"
      :day-keys="dayKeys"
      :hide-cancelled="hideCancelled"
      :service-filter="serviceFilter"
      :locale="locale"
      @click-event="onEventClick"
      @click-block="onBlockClick"
    />

    <div v-if="data && !isMobile && data.appointments.length === 0 && data.blocks.length === 0" class="rounded-xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-sm text-slate-500">
      {{ $t('admin.calendarView.empty') }}
    </div>

    <CalendarEventDrawer
      :appointment="selected"
      :timezone="activeTimezone"
      :tenant-id="tenantId"
      :bot-id="botId"
      :locale="locale"
      @close="selected = null"
      @cancelled="onAppointmentSaved"
      @marked="onAppointmentSaved"
    />

    <ScheduleBlockModal
      :open="blockModalOpen"
      :bot-id="botId"
      :tenant-id="tenantId"
      :timezone="activeTimezone"
      :mode="blockModalMode"
      :initial="editingBlockFull"
      :prefill="blockPrefill"
      @close="blockModalOpen = false"
      @saved="onBlockSaved"
      @deleted="onBlockSaved"
    />

    <ManualAppointmentModal
      :open="appointmentModalOpen"
      :bot-id="botId"
      :tenant-id="tenantId"
      :services="activeServiceOptions"
      :default-date="anchorDay"
      :timezone-label="timezoneLabel"
      @close="appointmentModalOpen = false"
      @saved="onAppointmentSaved"
    />
  </section>
</template>
