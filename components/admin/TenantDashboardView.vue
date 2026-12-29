<script setup lang="ts">
import { DateTime } from 'luxon'
import type { ApiError } from '~/types/api'
import type { Conversation } from '~/types/conversation'
import type {
  MeetingsByCustomerResponse,
  MetricsSummaryResponse,
  MetricsTimeseriesResponse,
  TodayTimelineResponse,
} from '~/types/dashboard'

const props = withDefaults(defineProps<{
  botId: string | null
  botsLoaded?: boolean
  tenantId?: string
  title?: string
  subtitle?: string
}>(), { botsLoaded: true, tenantId: undefined, title: undefined, subtitle: undefined })

const RECENT_CONVERSATIONS_LIMIT = 5

const { t } = useI18n()
const metrics = props.tenantId
  ? useSuperadminTenantDashboardMetrics(props.tenantId)
  : useTenantDashboardMetrics()
const sectionBase = props.tenantId ? `/superadmin/companies/${props.tenantId}` : '/admin'
const links = {
  conversations: `${sectionBase}/conversations`,
  leads: `${sectionBase}/leads`,
  meetings: `${sectionBase}/meetings`,
  customers: `${sectionBase}/customers`,
  cases: `${sectionBase}/cases`,
  services: props.tenantId ? null : '/admin/services',
}
const refreshIntervalMs = props.tenantId
  ? LIVE_REFRESH_INTERVAL_MS
  : TENANT_LIVE_REFRESH_INTERVAL_MS

const companyConversations = props.tenantId ? useConversations(props.tenantId) : null
const tenantSummary = props.tenantId ? null : useDashboard()

function fetchRecentConversations(): Promise<Conversation[]> {
  if (companyConversations) {
    return companyConversations
      .list({ page: 1, limit: RECENT_CONVERSATIONS_LIMIT })
      .then((res) => res.items)
  }
  if (tenantSummary) {
    return tenantSummary.summary().then((res) => res.recentConversations)
  }
  return Promise.resolve([])
}
const { percent } = useDateFormat()
const businessTimezone = useBusinessTimezone()

const route = useRoute()

const botIdQuery = computed<string | undefined>(() => props.botId ?? undefined)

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

const initialFrom = typeof route.query.from === 'string' && route.query.from
  ? route.query.from
  : isoStart(daysAgo(29))
const initialTo = typeof route.query.to === 'string' && route.query.to
  ? route.query.to
  : isoEnd(new Date())

const range = ref<{ from: string; to: string }>({
  from: initialFrom,
  to: initialTo,
})
const activityInterval = ref<'day' | 'month' | 'year'>('day')
const meetingsInterval = ref<'day' | 'month' | 'year'>('day')

const recentConversations = ref<Conversation[] | null>(null)
const summary = ref<MetricsSummaryResponse | null>(null)
const messagesSentSeries = ref<MetricsTimeseriesResponse | null>(null)
const meetingsScheduledSeries = ref<MetricsTimeseriesResponse | null>(null)
const today = ref<TodayTimelineResponse | null>(null)
const meetingsByCustomer = ref<MeetingsByCustomerResponse | null>(null)
const meetingsSort = ref<'scheduled' | 'cancelled' | 'cancellationRate' | 'lastMeetingAt'>('scheduled')
const meetingsPage = ref(1)
const bottomTab = ref<'meetings' | 'services'>('meetings')

const ZERO_TOTALS = {
  messagesSentByBot: 0,
  messagesSentByHuman: 0,
  messagesReceived: 0,
  conversationsTotal: 0,
  conversationsOpen: 0,
  conversationsHandledByHuman: 0,
  uniqueCustomers: 0,
  leadsTotal: 0,
  leadsNew: 0,
  leadsQualified: 0,
  leadsWon: 0,
  meetingsNewChains: 0,
  meetingsReschedules: 0,
  meetingsCancelledChains: 0,
  meetingsRescheduledChains: 0,
  meetingsActiveChains: 0,
  meetingsNoShow: 0,
  meetingsUpcoming: 0,
}
const totals = computed(() => summary.value?.totals ?? ZERO_TOTALS)
const previousTotals = computed(() => summary.value?.previous ?? ZERO_TOTALS)

const loading = ref(true)
const chartsLoading = ref(true)
const meetingsLoading = ref(true)
const error = ref<string | null>(null)

const rangePicker = ref<{ syncRollingRange: () => boolean } | null>(null)
const childRefreshKey = ref(0)
let headerRequestId = 0
let chartsRequestId = 0
let meetingsRequestId = 0

async function loadHeader(silent = false): Promise<boolean> {
  if (!botIdQuery.value) return false
  const requestId = ++headerRequestId
  if (!silent) loading.value = true
  try {
    const [recentRes, summaryRes, todayRes] = await Promise.all([
      fetchRecentConversations().catch(() => null),
      metrics.summary({ ...range.value, botId: botIdQuery.value }),
      metrics.todayTimeline(botIdQuery.value).catch(() => null),
    ])
    if (requestId !== headerRequestId) return false
    if (recentRes || !silent) assignIfChanged(recentConversations, recentRes)
    assignIfChanged(summary, summaryRes)
    if (todayRes || !silent) assignIfChanged(today, todayRes)
    return true
  } catch (err) {
    if (!silent && requestId === headerRequestId) error.value = (err as ApiError).message
    return false
  } finally {
    if (!silent && requestId === headerRequestId) loading.value = false
  }
}

async function loadCharts(silent = false): Promise<boolean> {
  if (!botIdQuery.value) return false
  const requestId = ++chartsRequestId
  if (!silent) chartsLoading.value = true
  try {
    const msgs = await metrics
      .timeseries('messagesSentByBot', {
        ...range.value,
        interval: activityInterval.value,
        botId: botIdQuery.value,
      })
      .catch(() => null)
    if (requestId !== chartsRequestId) return false
    if (msgs || !silent) assignIfChanged(messagesSentSeries, msgs)
    return true
  } finally {
    if (!silent && requestId === chartsRequestId) chartsLoading.value = false
  }
}

async function loadMeetings(silent = false): Promise<boolean> {
  if (!botIdQuery.value) return false
  const requestId = ++meetingsRequestId
  if (!silent) meetingsLoading.value = true
  try {
    const [sched, byCustomer] = await Promise.all([
      metrics.timeseries('meetingsHeld', {
        ...range.value,
        interval: meetingsInterval.value,
        botId: botIdQuery.value,
      }),
      metrics.meetingsByCustomer({
        ...range.value,
        botId: botIdQuery.value,
        page: meetingsPage.value,
        pageSize: 25,
        sort: meetingsSort.value,
      }),
    ])
    if (requestId !== meetingsRequestId) return false
    assignIfChanged(meetingsScheduledSeries, sched)
    assignIfChanged(meetingsByCustomer, byCustomer)
    return true
  } catch (err) {
    if (!silent && requestId === meetingsRequestId) error.value = (err as ApiError).message
    return false
  } finally {
    if (!silent && requestId === meetingsRequestId) meetingsLoading.value = false
  }
}

async function refreshDashboard(): Promise<boolean> {
  if (!botIdQuery.value) return false
  if (loading.value || chartsLoading.value || meetingsLoading.value) return false
  if (rangePicker.value?.syncRollingRange()) return true
  childRefreshKey.value += 1
  const results = await Promise.all([loadHeader(true), loadCharts(true), loadMeetings(true)])
  const succeeded = results.every(Boolean)
  if (succeeded) error.value = null
  return succeeded
}

const { lastRefreshedAt, refreshing, refreshNow } = useLiveRefresh(
  refreshDashboard,
  refreshIntervalMs,
)

const lastRefreshedLabel = computed(() =>
  lastRefreshedAt.value === null
    ? ''
    : DateTime.fromMillis(lastRefreshedAt.value)
        .setZone(unref(businessTimezone))
        .toFormat('HH:mm:ss'),
)

watch(
  () => [JSON.stringify(range.value), botIdQuery.value],
  () => {
    if (!range.value.from || !range.value.to) return
    loadHeader()
    loadCharts()
    loadMeetings()
  },
  { immediate: true },
)
watch(activityInterval, () => {
  if (!range.value.from) return
  loadCharts()
})
watch([meetingsInterval, meetingsSort, meetingsPage], () => {
  if (!range.value.from) return
  loadMeetings()
})

const kpiConversationsHint = computed(() =>
  t('admin.dashboard.kpi.conversationsHint', { open: totals.value.conversationsOpen }),
)
const kpiLeadsHint = computed(() => {
  if (totals.value.conversationsTotal === 0) return t('admin.dashboard.kpi.leadsHint', { rate: '—' })
  return t('admin.dashboard.kpi.leadsHint', {
    rate: percent(totals.value.leadsTotal / totals.value.conversationsTotal, 0),
  })
})
const kpiMeetingsNewHint = computed(() =>
  t('admin.dashboard.kpi.meetingsNewHint'),
)
const kpiMeetingsReschedulesHint = computed(() =>
  t('admin.dashboard.kpi.meetingsReschedulesHint'),
)
const kpiMeetingsCancelledHint = computed(() => {
  const rate = totals.value.meetingsNewChains === 0
    ? 0
    : totals.value.meetingsCancelledChains / totals.value.meetingsNewChains
  return t('admin.dashboard.kpi.meetingsCancelledHint', {
    rate: percent(rate, 0),
  })
})
const kpiMeetingsActiveHint = computed(() =>
  t('admin.dashboard.kpi.meetingsActiveHint'),
)

const activeRangeLabel = computed(() => {
  const from = range.value.from ? new Date(range.value.from) : null
  const to = range.value.to ? new Date(range.value.to) : null
  if (!from || !to) return t('admin.dashboard.activeFilter.all')
  const sameDay =
    from.getFullYear() === to.getFullYear() &&
    from.getMonth() === to.getMonth() &&
    from.getDate() === to.getDate()
  const fmt = (d: Date) =>
    d.toLocaleDateString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  return sameDay ? fmt(from) : `${fmt(from)} → ${fmt(to)}`
})

</script>

<template>
  <div class="dashboard-dense -m-4 sm:-m-6 p-4 sm:p-6">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <slot name="eyebrow" />
        <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 leading-tight">
          {{ title ?? $t('admin.dashboard.title') }}
        </h1>
        <p class="text-xs text-slate-500 max-w-2xl">{{ subtitle ?? $t('admin.dashboard.subtitle') }}</p>
        <div class="mt-2 inline-flex items-center gap-1.5 rounded-full bg-slate-900 text-white px-2.5 py-1 text-[11px] font-medium">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
          <span>{{ $t('admin.dashboard.activeFilter.periodLabel') }}:</span>
          <span class="font-semibold tabular-nums">{{ activeRangeLabel }}</span>
        </div>
        <span
          v-if="botId && lastRefreshedLabel"
          class="mt-2 ml-2 inline-flex items-center gap-2 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white tabular-nums"
          role="status"
        >
          <span class="relative flex size-2" aria-hidden="true">
            <span class="absolute inline-flex size-full rounded-full bg-success-400 opacity-75 motion-safe:animate-ping" />
            <span class="relative inline-flex size-2 rounded-full bg-success-400" />
          </span>
          {{ $t('admin.dashboard.live', { time: lastRefreshedLabel }) }}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <slot name="controls" />
        <label class="text-[10px] uppercase tracking-wider font-semibold text-white/75">
          {{ $t('admin.dashboard.sections.groupBy') }}
        </label>
        <select
          v-model="activityInterval"
          class="rounded-lg border border-white/30 bg-white px-2 py-1.5 text-xs text-slate-900 shadow-sm"
        >
          <option value="day">{{ $t('admin.dashboard.interval.day') }}</option>
          <option value="month">{{ $t('admin.dashboard.interval.month') }}</option>
          <option value="year">{{ $t('admin.dashboard.interval.year') }}</option>
        </select>
        <DashboardRangePicker ref="rangePicker" v-model="range" />
        <button
          v-if="botId"
          type="button"
          class="inline-flex size-8 items-center justify-center rounded-lg border border-white/30 bg-white text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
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
    </header>

    <p v-if="error" class="mt-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700 shrink-0">
      {{ error }}
    </p>

    <div v-if="!botsLoaded" class="mt-6 flex items-center justify-center py-16">
      <SpinnerInline />
    </div>

    <slot v-else-if="!botId" name="empty" />

    <div v-else class="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-12">
      <div class="min-w-0 xl:col-span-8 flex flex-col gap-3">
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-3 lg:h-[320px] xl:h-[clamp(300px,38vh,440px)] lg:grid-rows-[minmax(0,1fr)]">
          <div class="min-w-0 lg:col-span-2 h-[300px] lg:h-full">
            <DashboardActivityCompareCard
              :from="range.from"
              :to="range.to"
              :interval="activityInterval"
              :bot-id="botIdQuery"
              :tenant-id="tenantId"
              :refresh-key="childRefreshKey"
              fill-height
            />
          </div>
          <div class="min-w-0 grid grid-cols-2 lg:grid-cols-1 lg:grid-rows-2 gap-3 h-[128px] lg:h-full">
            <KpiCard
              :label="t('admin.dashboard.kpi.conversations')"
              :value="totals.conversationsTotal"
              :previous="previousTotals.conversationsTotal"
              :hint="kpiConversationsHint"
              tone="sky"
              :to="links.conversations"
              compact
            />
            <KpiCard
              :label="t('admin.dashboard.kpi.leads')"
              :value="totals.leadsTotal"
              :previous="previousTotals.leadsTotal"
              :hint="kpiLeadsHint"
              tone="emerald"
              :to="links.leads"
              compact
            />
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div class="min-w-0 h-[320px] overflow-hidden">
            <DashboardAttendedBarCard
              :from="range.from"
              :to="range.to"
              :interval="activityInterval"
              :bot-id="botIdQuery"
              :tenant-id="tenantId"
              :refresh-key="childRefreshKey"
              fill-height
            />
          </div>
          <div class="min-w-0 h-[320px] overflow-hidden">
            <DashboardServicesDonutCard
              :from="range.from"
              :to="range.to"
              :bot-id="botIdQuery"
              :tenant-id="tenantId"
              :refresh-key="childRefreshKey"
              fill-height
            />
          </div>
        </div>

        <section class="rounded-2xl bg-white ring-1 ring-slate-200 shadow-glass p-3 min-w-0 flex flex-col xl:h-[clamp(280px,36vh,480px)]">
          <header class="flex flex-wrap items-center justify-between gap-2 mb-2 shrink-0">
            <div class="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                class="rounded-lg px-2.5 sm:px-3 py-1 text-xs font-medium transition"
                :class="bottomTab === 'meetings' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'"
                @click="bottomTab = 'meetings'"
              >
                {{ $t('admin.dashboard.dense.tabMeetings') }}
                <span v-if="meetingsByCustomer" class="ml-1 text-[10px] text-slate-500 tabular-nums">({{ meetingsByCustomer.total }})</span>
              </button>
              <button
                type="button"
                class="rounded-lg px-2.5 sm:px-3 py-1 text-xs font-medium transition"
                :class="bottomTab === 'services' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'"
                @click="bottomTab = 'services'"
              >
                {{ $t('admin.dashboard.dense.tabServices') }}
              </button>
            </div>
            <NuxtLink
              v-if="bottomTab === 'meetings' || links.services"
              :to="bottomTab === 'meetings' ? links.meetings : (links.services ?? links.meetings)"
              class="text-xs font-medium text-primary-600 hover:text-primary-700"
            >
              {{ $t('admin.dashboard.dense.seeAll') }}
            </NuxtLink>
          </header>
          <div class="flex-1 min-h-0 overflow-x-auto xl:overflow-y-auto -mx-1 px-1">
            <MeetingsByCustomerTable
              v-if="bottomTab === 'meetings'"
              :data="meetingsByCustomer"
              :loading="meetingsLoading"
              :sort="meetingsSort"
              class="dense-embed"
              @update:sort="(v) => { meetingsSort = v; meetingsPage = 1 }"
              @update:page="(v) => meetingsPage = v"
            />
            <DashboardServicesPerformedBlock
              v-else
              :from="range.from"
              :to="range.to"
              :bot-id="botIdQuery"
              :tenant-id="tenantId"
              :refresh-key="childRefreshKey"
              class="dense-embed"
            />
          </div>
        </section>
      </div>

      <aside class="min-w-0 xl:col-span-4 xl:relative">
        <div class="flex flex-col gap-3 xl:absolute xl:inset-0 xl:overflow-y-auto xl:pr-1 [&>*]:shrink-0">
          <div>
            <DashboardHeroKpiCard
              :label="$t('admin.dashboard.kpi.messagesSentByBot')"
              :hint="$t('admin.dashboard.kpi.messagesSentByBotHint')"
              :value="totals.messagesSentByBot"
              :previous-value="previousTotals.messagesSentByBot"
              :sparkline="messagesSentSeries?.buckets.map(b => b.value) ?? []"
              icon="chat"
              tone="primary"
              compact
            />
          </div>
          <div>
            <DashboardHeroKpiCard
              :label="$t('admin.dashboardRedesign.hero.upcomingTitle')"
              :hint="$t('admin.dashboardRedesign.hero.upcomingHint')"
              :value="totals.meetingsUpcoming"
              :previous-value="previousTotals.meetingsUpcoming"
              :sparkline="meetingsScheduledSeries?.buckets.map(b => b.value) ?? []"
              icon="calendar"
              tone="accent"
              compact
            />
          </div>

          <section class="rounded-2xl bg-white ring-1 ring-slate-200 shadow-glass p-3">
            <p class="text-[10px] uppercase tracking-wider font-semibold text-slate-500 mb-2">
              {{ $t('admin.dashboard.dense.moreKpis') }}
            </p>
            <div class="grid grid-cols-2 gap-2">
              <KpiCard
                :label="t('admin.dashboard.kpi.meetingsNew')"
                :value="totals.meetingsNewChains"
                :previous="previousTotals.meetingsNewChains"
                :hint="kpiMeetingsNewHint"
                tone="amber"
                :to="links.meetings"
                compact
              />
              <KpiCard
                :label="t('admin.dashboard.kpi.meetingsReschedules')"
                :value="totals.meetingsReschedules"
                :previous="previousTotals.meetingsReschedules"
                :hint="kpiMeetingsReschedulesHint"
                tone="sky"
                :to="links.meetings"
                compact
              />
              <KpiCard
                :label="t('admin.dashboard.kpi.meetingsCancelled')"
                :value="totals.meetingsCancelledChains"
                :previous="previousTotals.meetingsCancelledChains"
                :hint="kpiMeetingsCancelledHint"
                tone="rose"
                :to="links.meetings"
                compact
              />
              <KpiCard
                :label="t('admin.dashboard.kpi.meetingsActive')"
                :value="totals.meetingsActiveChains"
                :previous="previousTotals.meetingsActiveChains"
                :hint="kpiMeetingsActiveHint"
                tone="emerald"
                :to="links.meetings"
                compact
              />
              <KpiCard
                :label="t('admin.dashboard.kpi.uniqueCustomers')"
                :value="totals.uniqueCustomers"
                :previous="previousTotals.uniqueCustomers"
                :hint="t('admin.dashboard.kpi.uniqueCustomersHint')"
                tone="slate"
                :to="links.customers"
                compact
              />
              <KpiCard
                :label="t('admin.dashboard.kpi.humanHandled')"
                :value="totals.conversationsHandledByHuman"
                :hint="t('admin.dashboard.kpi.humanHandledHint')"
                tone="rose"
                :to="links.cases"
                compact
              />
            </div>
          </section>

          <DashboardLeadFunnelCard
            :total="totals.leadsTotal"
            :new_="totals.leadsNew"
            :qualified="totals.leadsQualified"
            :won="totals.leadsWon"
          />

          <TodayTimeline :data="today" :loading="loading" :conversation-base="links.conversations" />

          <details class="group rounded-2xl bg-white ring-1 ring-slate-200 shadow-glass">
            <summary class="cursor-pointer list-none flex items-center justify-between px-4 py-3 text-sm font-semibold text-slate-900">
              <span>{{ $t('admin.dashboard.dense.showSummary') }}</span>
              <span class="text-slate-400 transition group-open:rotate-180">▾</span>
            </summary>
            <div class="px-2 pb-2">
              <DashboardSummaryChartCard :totals="totals" :previous="previousTotals" />
            </div>
          </details>

          <details v-if="recentConversations" class="group rounded-2xl bg-white ring-1 ring-slate-200 shadow-glass">
            <summary class="cursor-pointer list-none flex items-center justify-between px-4 py-3 text-sm font-semibold text-slate-900">
              <span>{{ $t('admin.dashboard.dense.showRecent') }}</span>
              <NuxtLink
                :to="links.conversations"
                class="text-xs font-medium text-primary-600 hover:text-primary-700"
                @click.stop
              >
                {{ $t('admin.dashboard.viewAllConversations') }} →
              </NuxtLink>
            </summary>
            <div class="px-3 pb-3">
              <ConversationList
                :conversations="recentConversations"
                :conversation-base="links.conversations"
                :empty-label="t('admin.dashboard.noConversations')"
              />
            </div>
          </details>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.dashboard-dense :deep(.dense-embed) {
  background: transparent;
  box-shadow: none;
  --tw-ring-shadow: 0 0 #0000;
  padding: 0;
}
</style>
