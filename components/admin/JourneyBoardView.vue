<script setup lang="ts">
import { DateTime } from 'luxon'
import type { ApiError } from '~/types/api'
import type { JourneyBoard, JourneyColumn, JourneyStage } from '~/types/journey'
import {
  JOURNEY_BOARD_MAX_LIMIT,
  JOURNEY_BOARD_PAGE_SIZE,
} from '~/composables/useJourneyBoard'

const props = withDefaults(defineProps<{
  botId: string | null
  botsLoaded?: boolean
  tenantId?: string
}>(), { botsLoaded: true, tenantId: undefined })

const boardApi = useJourneyBoard(props.tenantId)
const conversationBase = props.tenantId
  ? `/superadmin/companies/${props.tenantId}/conversations`
  : '/admin/conversations'
const businessTimezone = useBusinessTimezone()
const route = useRoute()

const STAGES: JourneyStage[] = ['STARTED', 'CONSULTED', 'BOOKED']

const STAGE_TONES: Record<JourneyStage, {
  bar: string
  surface: string
  count: string
  tabActive: string
}> = {
  STARTED: {
    bar: 'bg-slate-400',
    surface: 'bg-slate-50 ring-slate-200',
    count: 'bg-slate-700 text-white',
    tabActive: 'bg-slate-700 text-white ring-slate-700',
  },
  CONSULTED: {
    bar: 'bg-indigo-500',
    surface: 'bg-indigo-50/60 ring-indigo-100',
    count: 'bg-indigo-600 text-white',
    tabActive: 'bg-indigo-600 text-white ring-indigo-600',
  },
  BOOKED: {
    bar: 'bg-emerald-500',
    surface: 'bg-emerald-50/60 ring-emerald-100',
    count: 'bg-emerald-600 text-white',
    tabActive: 'bg-emerald-600 text-white ring-emerald-600',
  },
}

const activeStage = ref<JourneyStage>('STARTED')

function isoStart(d: Date): string {
  const dd = new Date(d)
  dd.setHours(0, 0, 0, 0)
  return dd.toISOString()
}
function isoEnd(d: Date): string {
  const dd = new Date(d)
  dd.setHours(23, 59, 59, 999)
  return dd.toISOString()
}
function daysAgo(n: number): Date {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d
}

const range = ref<{ from: string, to: string }>({
  from: typeof route.query.from === 'string' && route.query.from
    ? route.query.from
    : isoStart(daysAgo(29)),
  to: typeof route.query.to === 'string' && route.query.to
    ? route.query.to
    : isoEnd(new Date()),
})
const rangePicker = ref<{
  syncRollingRange: () => boolean
  applyCustomRange: (fromYmd: string, toYmd: string) => void
} | null>(null)

const FIRST_BOARD_YEAR = 2026
const WHOLE_YEAR = 'all'
const { locale } = useI18n()

const currentYear = computed(() => DateTime.fromMillis(now.value).year)

const yearOptions = computed(() => {
  const last = Math.max(currentYear.value, FIRST_BOARD_YEAR)
  return Array.from({ length: last - FIRST_BOARD_YEAR + 1 }, (_, index) => FIRST_BOARD_YEAR + index)
})

const calendarSelection = computed(() => {
  const from = DateTime.fromISO(range.value.from)
  const to = DateTime.fromISO(range.value.to)
  if (!from.isValid || !to.isValid) return null
  if (from.hasSame(from.startOf('year'), 'day') && to.hasSame(from.endOf('year'), 'day')) {
    return { year: from.year, month: WHOLE_YEAR }
  }
  if (from.hasSame(from.startOf('month'), 'day') && to.hasSame(from.endOf('month'), 'day')) {
    return { year: from.year, month: from.toFormat('yyyy-LL') }
  }
  return null
})

const customMode = ref(route.query.preset === 'custom' && calendarSelection.value === null)

const pickedYear = ref<number | null>(null)
const selectedYear = computed(() =>
  calendarSelection.value?.year ?? pickedYear.value ?? Math.max(currentYear.value, FIRST_BOARD_YEAR),
)
const selectedMonth = computed(() => calendarSelection.value?.month ?? '')

const monthOptions = computed(() =>
  Array.from({ length: 12 }, (_, index) => {
    const month = DateTime.local(selectedYear.value, index + 1, 1)
    const label = month.setLocale(locale.value).toFormat('LLLL')
    return {
      value: month.toFormat('yyyy-LL'),
      label: label.charAt(0).toUpperCase() + label.slice(1),
    }
  }),
)

function applyCalendarRange(start: DateTime, end: DateTime): void {
  rangePicker.value?.applyCustomRange(start.toFormat('yyyy-LL-dd'), end.toFormat('yyyy-LL-dd'))
}

function applyYear(year: number): void {
  const start = DateTime.local(year, 1, 1)
  applyCalendarRange(start, start.endOf('year'))
}

function selectYear(event: Event): void {
  const year = Number((event.target as HTMLSelectElement).value)
  if (!Number.isInteger(year)) return
  pickedYear.value = year
  const month = calendarSelection.value?.month
  if (month && month !== WHOLE_YEAR) {
    const start = DateTime.local(year, Number(month.slice(5)), 1)
    applyCalendarRange(start, start.endOf('month'))
    return
  }
  applyYear(year)
}

function selectMonth(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (value === WHOLE_YEAR) {
    applyYear(selectedYear.value)
    return
  }
  const month = DateTime.fromFormat(value, 'yyyy-LL')
  if (!month.isValid) return
  applyCalendarRange(month.startOf('month'), month.endOf('month'))
}

const board = ref<JourneyBoard | null>(null)
const limit = ref(JOURNEY_BOARD_PAGE_SIZE)
const loading = ref(true)
const loadingMore = ref(false)
const error = ref<string | null>(null)
const now = ref(Date.now())
let requestId = 0

function localDay(iso: string): string | undefined {
  const dt = DateTime.fromISO(iso)
  return dt.isValid ? dt.toFormat('yyyy-LL-dd') : undefined
}

async function load(silent = false): Promise<boolean> {
  const botId = props.botId
  if (!botId) {
    board.value = null
    loading.value = false
    return false
  }
  const id = ++requestId
  if (!silent) loading.value = true
  try {
    const next = await boardApi.get({
      botId,
      dateFrom: localDay(range.value.from),
      dateTo: localDay(range.value.to),
      limit: limit.value,
    })
    if (id !== requestId) return false
    assignIfChanged(board, next)
    now.value = Date.now()
    error.value = null
    return true
  } catch (err) {
    if (!silent && id === requestId) error.value = (err as ApiError).message
    return false
  } finally {
    if (id === requestId) {
      loading.value = false
      loadingMore.value = false
    }
  }
}

async function refreshBoard(): Promise<boolean> {
  if (!props.botId || loading.value || loadingMore.value) return false
  if (rangePicker.value?.syncRollingRange()) return true
  return load(true)
}

const { lastRefreshedAt, refreshing, refreshNow } = useLiveRefresh(
  refreshBoard,
  TENANT_LIVE_REFRESH_INTERVAL_MS,
)

const lastRefreshedLabel = computed(() =>
  lastRefreshedAt.value === null
    ? ''
    : DateTime.fromMillis(lastRefreshedAt.value)
        .setZone(unref(businessTimezone))
        .toFormat('HH:mm:ss'),
)

watch(
  () => [JSON.stringify(range.value), props.botId],
  () => {
    limit.value = JOURNEY_BOARD_PAGE_SIZE
    void load()
  },
  { immediate: true },
)

const columns = computed<JourneyColumn[]>(() =>
  STAGES.map(stage =>
    board.value?.columns.find(column => column.stage === stage)
    ?? { stage, total: 0, cards: [] },
  ),
)

const totalCustomers = computed(() =>
  columns.value.reduce((sum, column) => sum + column.total, 0),
)

const canLoadMore = computed(() =>
  limit.value < JOURNEY_BOARD_MAX_LIMIT
  && columns.value.some(column => column.cards.length < column.total),
)

function loadMore(): void {
  if (loadingMore.value) return
  loadingMore.value = true
  limit.value = Math.min(JOURNEY_BOARD_MAX_LIMIT, limit.value + JOURNEY_BOARD_PAGE_SIZE)
  void load(true)
}
</script>

<template>
  <div>
    <header v-if="!tenantId" class="flex items-start gap-4 flex-wrap">
      <div
        class="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-500 to-indigo-600 text-white ring-1 ring-indigo-300/60 shadow-[0_8px_24px_-10px_rgba(79,70,229,0.45)]"
        aria-hidden="true"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5">
          <rect x="3" y="3" width="5" height="18" rx="1" />
          <rect x="10" y="3" width="5" height="12" rx="1" />
          <rect x="17" y="3" width="4" height="8" rx="1" />
        </svg>
      </div>
      <div class="min-w-0 flex-1">
        <h1 class="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">{{ $t('journeyBoard.title') }}</h1>
        <p class="text-sm text-slate-500 mt-1 max-w-2xl">{{ $t('journeyBoard.subtitle') }}</p>
      </div>
      <div
        class="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-br from-primary-50 via-white to-white ring-1 ring-primary-200/70 px-4 py-2 shadow-[0_6px_18px_-10px_rgba(79,70,229,0.30)]"
      >
        <span class="text-[10px] uppercase tracking-wider font-semibold text-primary-700/80">
          {{ $t('journeyBoard.totalLabel') }}
        </span>
        <span class="text-xl font-bold text-primary-900 tabular-nums tracking-tight">{{ totalCustomers }}</span>
      </div>
    </header>

    <div class="rounded-2xl bg-white ring-1 ring-slate-200 shadow-glass p-3 flex flex-wrap items-center justify-between gap-3" :class="tenantId ? '' : 'mt-6'">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
          {{ $t('journeyBoard.periodLabel') }}
        </span>
        <DashboardRangePicker ref="rangePicker" v-model="range" :show-custom="customMode" />
        <select
          v-show="!customMode"
          :value="selectedYear"
          class="rounded-xl border bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm transition-colors tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          :class="selectedMonth ? 'border-slate-900' : 'border-slate-200'"
          :aria-label="$t('journeyBoard.yearLabel')"
          @change="selectYear"
        >
          <option v-for="year in yearOptions" :key="year" :value="year">{{ year }}</option>
        </select>
        <select
          v-show="!customMode"
          :value="selectedMonth"
          class="rounded-xl border bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          :class="selectedMonth ? 'border-slate-900' : 'border-slate-200'"
          :aria-label="$t('journeyBoard.monthLabel')"
          @change="selectMonth"
        >
          <option value="" disabled>{{ $t('journeyBoard.monthPlaceholder') }}</option>
          <option :value="WHOLE_YEAR">{{ $t('journeyBoard.wholeYear') }}</option>
          <option v-for="option in monthOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          :class="customMode
            ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'"
          :aria-pressed="customMode"
          @click="customMode = !customMode"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          {{ $t('journeyBoard.customFilter') }}
        </button>
      </div>
      <div class="flex items-center gap-2">
        <span
          v-if="!!botId && lastRefreshedLabel"
          class="inline-flex items-center gap-2 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white tabular-nums"
          role="status"
        >
          <span class="relative flex size-2" aria-hidden="true">
            <span class="absolute inline-flex size-full rounded-full bg-success-400 opacity-75 motion-safe:animate-ping" />
            <span class="relative inline-flex size-2 rounded-full bg-success-400" />
          </span>
          {{ $t('admin.dashboard.live', { time: lastRefreshedLabel }) }}
        </span>
        <button
          v-if="!!botId"
          type="button"
          class="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          :disabled="loading || refreshing"
          :title="$t('common.reload')"
          :aria-label="$t('common.reload')"
          @click="refreshNow()"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" :class="refreshing ? 'animate-spin' : ''" aria-hidden="true">
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
          </svg>
        </button>
      </div>
    </div>

    <p v-if="error" class="mt-4 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
      {{ error }}
    </p>

    <div v-if="!botsLoaded || (loading && !board)" class="mt-6 flex items-center justify-center py-16">
      <SpinnerInline />
    </div>

    <EmptyState
      v-else-if="!!!botId"
      :title="$t('activeBot.noBots')"
      :description="$t('activeBot.noBotsHint')"
      class="mt-6"
    />

    <template v-else>
      <div
        class="mt-4 grid grid-cols-3 gap-1.5 md:hidden"
        role="tablist"
        :aria-label="$t('journeyBoard.stagesLabel')"
      >
        <button
          v-for="column in columns"
          :key="column.stage"
          type="button"
          role="tab"
          :aria-selected="activeStage === column.stage"
          class="flex min-h-11 flex-col items-center justify-center rounded-xl px-2 py-1.5 text-center ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          :class="activeStage === column.stage
            ? STAGE_TONES[column.stage].tabActive
            : 'bg-white text-slate-700 ring-slate-200'"
          @click="activeStage = column.stage"
        >
          <span class="text-base font-bold leading-none tabular-nums">{{ column.total }}</span>
          <span class="mt-1 text-[11px] font-medium leading-tight">
            {{ $t(`journeyBoard.stage.${column.stage}.short`) }}
          </span>
        </button>
      </div>

      <div class="mt-3 grid grid-cols-1 gap-3 md:mt-4 md:grid-cols-3 md:items-start">
        <section
          v-for="column in columns"
          :key="column.stage"
          class="flex-col overflow-hidden rounded-2xl ring-1 md:flex"
          :class="[STAGE_TONES[column.stage].surface, activeStage === column.stage ? 'flex' : 'hidden']"
          :aria-label="$t(`journeyBoard.stage.${column.stage}.title`)"
        >
          <div class="h-1" :class="STAGE_TONES[column.stage].bar" aria-hidden="true" />
          <header class="px-3 pt-3 pb-2">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-slate-900">
                {{ $t(`journeyBoard.stage.${column.stage}.title`) }}
              </h2>
              <span
                class="min-w-7 rounded-full px-2 py-0.5 text-center text-xs font-bold tabular-nums"
                :class="STAGE_TONES[column.stage].count"
              >
                {{ column.total }}
              </span>
            </div>
            <p class="mt-1 text-[11px] leading-snug text-slate-600">
              {{ $t(`journeyBoard.stage.${column.stage}.hint`) }}
            </p>
          </header>

          <div class="flex flex-col gap-2 px-2.5 pb-3 lg:max-h-[calc(100vh-21rem)] lg:overflow-y-auto">
            <JourneyBoardCard
              v-for="card in column.cards"
              :key="card.id"
              :card="card"
              :stage="column.stage"
              :timezone="businessTimezone"
              :now="now"
              :conversation-base="conversationBase"
            />
            <p
              v-if="column.cards.length === 0"
              class="rounded-xl border border-dashed border-slate-300 bg-white/60 px-3 py-8 text-center text-xs text-slate-500"
            >
              {{ $t('journeyBoard.emptyColumn') }}
            </p>
            <p
              v-else-if="column.cards.length < column.total"
              class="px-1 pt-1 text-[11px] text-slate-600 tabular-nums"
            >
              {{ $t('journeyBoard.showing', { shown: column.cards.length, total: column.total }) }}
            </p>
          </div>
        </section>
      </div>

      <div v-if="canLoadMore" class="mt-3 flex justify-center">
        <button
          type="button"
          class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          :disabled="loadingMore"
          @click="loadMore"
        >
          {{ loadingMore ? $t('common.loading') : $t('journeyBoard.loadMore') }}
        </button>
      </div>
    </template>
  </div>
</template>
