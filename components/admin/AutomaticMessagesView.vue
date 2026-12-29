<script setup lang="ts">
import { DateTime } from 'luxon'
import type { ApiError } from '~/types/api'
import { AUTOMATIC_MESSAGE_TYPES } from '~/types/automatic-message'
import type {
  AutomaticMessageList,
  AutomaticMessageStatus,
  AutomaticMessageType,
} from '~/types/automatic-message'
import { AUTOMATIC_MESSAGES_PAGE_SIZE } from '~/composables/useAutomaticMessages'

const props = withDefaults(defineProps<{
  botId: string | null
  botsLoaded?: boolean
  tenantId?: string
}>(), { botsLoaded: true, tenantId: undefined })

const messagesApi = useAutomaticMessages(props.tenantId)
const conversationBase = props.tenantId
  ? `/superadmin/companies/${props.tenantId}/conversations`
  : '/admin/conversations'
const businessTimezone = useBusinessTimezone()

const RECENT_DAYS = 30

type RangeMode = 'recent' | 'custom'
type TypeFilter = AutomaticMessageType | 'ALL'
type StatusFilter = AutomaticMessageStatus | 'ALL'

const TYPE_FILTERS: TypeFilter[] = ['ALL', ...AUTOMATIC_MESSAGE_TYPES]
const STATUS_FILTERS: StatusFilter[] = ['ALL', 'SENT', 'FAILED']

const activeType = ref<TypeFilter>('ALL')
const activeStatus = ref<StatusFilter>('ALL')
const searchInput = ref('')
const search = ref('')
let searchTimer: ReturnType<typeof setTimeout> | null = null

watch(searchInput, (value) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    search.value = value.trim()
  }, 350)
})

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

const rangeMode = ref<RangeMode>('recent')
const customFrom = ref('')
const customTo = ref('')

const rangeValid = computed(() => assertDateRangeValid(customFrom.value, customTo.value))

const dateRange = computed<{ dateFrom?: string, dateTo?: string }>(() => {
  if (rangeMode.value === 'recent') {
    const from = DateTime.now().setZone(unref(businessTimezone)).minus({ days: RECENT_DAYS }).toISODate()
    return from ? { dateFrom: from } : {}
  }
  if (!rangeValid.value) return {}
  return {
    ...(customFrom.value ? { dateFrom: customFrom.value } : {}),
    ...(customTo.value ? { dateTo: customTo.value } : {}),
  }
})

const rangeKey = computed(() => `${dateRange.value.dateFrom ?? ''}|${dateRange.value.dateTo ?? ''}`)

function setRangeMode(mode: RangeMode): void {
  if (mode === 'custom' && !customFrom.value && !customTo.value) {
    const today = DateTime.now().setZone(unref(businessTimezone))
    customFrom.value = today.minus({ days: RECENT_DAYS }).toISODate() ?? ''
    customTo.value = today.toISODate() ?? ''
  }
  rangeMode.value = mode
}

const page = ref(1)
const data = ref<AutomaticMessageList | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
let requestId = 0

async function load(silent = false): Promise<boolean> {
  const botId = props.botId
  if (!botId) {
    data.value = null
    loading.value = false
    return false
  }
  const id = ++requestId
  if (!silent) loading.value = true
  try {
    const next = await messagesApi.list({
      botId,
      ...(activeType.value === 'ALL' ? {} : { type: activeType.value }),
      ...(activeStatus.value === 'ALL' ? {} : { status: activeStatus.value }),
      ...(search.value ? { search: search.value } : {}),
      ...dateRange.value,
      page: page.value,
      limit: AUTOMATIC_MESSAGES_PAGE_SIZE,
    })
    if (id !== requestId) return false
    if (next.items.length === 0 && next.total > 0 && page.value > 1) {
      page.value = Math.max(1, Math.ceil(next.total / AUTOMATIC_MESSAGES_PAGE_SIZE))
      return false
    }
    assignIfChanged(data, next)
    error.value = null
    return true
  } catch (err) {
    if (!silent && id === requestId) {
      error.value = (err as ApiError).message
      data.value = null
    }
    return false
  } finally {
    if (id === requestId) loading.value = false
  }
}

async function refreshMessages(): Promise<boolean> {
  if (!props.botId || loading.value) return false
  return load(true)
}

const { lastRefreshedAt, refreshing, refreshNow } = useLiveRefresh(
  refreshMessages,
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
  () => [props.botId, activeType.value, activeStatus.value, rangeKey.value, search.value] as const,
  ([botId], previous) => {
    if (botId !== previous?.[0]) data.value = null
    if (page.value !== 1) {
      page.value = 1
      return
    }
    void load()
  },
  { immediate: true },
)

watch(page, () => void load())

const totalPages = computed(() =>
  data.value ? Math.max(1, Math.ceil(data.value.total / AUTOMATIC_MESSAGES_PAGE_SIZE)) : 1,
)

const totalMessages = computed(() => {
  const counts = data.value?.countsByType
  return counts ? AUTOMATIC_MESSAGE_TYPES.reduce((sum, type) => sum + (counts[type] ?? 0), 0) : 0
})

function countFor(filter: TypeFilter): number {
  if (filter === 'ALL') return totalMessages.value
  return data.value?.countsByType[filter] ?? 0
}

function onPage(delta: number): void {
  const next = page.value + delta
  if (next < 1 || next > totalPages.value) return
  page.value = next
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
          <path d="m22 2-7 20-4-9-9-4Z" />
          <path d="M22 2 11 13" />
        </svg>
      </div>
      <div class="min-w-0 flex-1">
        <h1 class="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">{{ $t('automaticMessages.title') }}</h1>
        <p class="text-sm text-slate-500 mt-1 max-w-2xl">{{ $t('automaticMessages.subtitle') }}</p>
      </div>
      <div
        class="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-br from-primary-50 via-white to-white ring-1 ring-primary-200/70 px-4 py-2 shadow-[0_6px_18px_-10px_rgba(79,70,229,0.30)]"
      >
        <span class="text-[10px] uppercase tracking-wider font-semibold text-primary-700/80">
          {{ $t('automaticMessages.totalLabel') }}
        </span>
        <span class="text-xl font-bold text-primary-900 tabular-nums tracking-tight">{{ totalMessages }}</span>
      </div>
    </header>

    <div class="rounded-2xl bg-white ring-1 ring-slate-200 shadow-glass p-3 flex flex-wrap items-start justify-between gap-3" :class="tenantId ? '' : 'mt-6'">
      <div class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="$t('automaticMessages.filters.type')">
        <button
          v-for="filter in TYPE_FILTERS"
          :key="filter"
          type="button"
          :aria-pressed="activeType === filter"
          class="inline-flex min-h-9 items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          :class="activeType === filter
            ? 'bg-primary-600 text-white ring-primary-600'
            : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'"
          @click="activeType = filter"
        >
          {{ filter === 'ALL' ? $t('automaticMessages.filters.all') : $t(`automaticMessages.type.${filter}`) }}
          <span
            class="min-w-6 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums"
            :class="activeType === filter ? 'bg-white/90 text-slate-900' : 'bg-slate-100 text-slate-800'"
          >
            {{ countFor(filter) }}
          </span>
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

    <div class="mt-3 rounded-2xl bg-white ring-1 ring-slate-200 shadow-glass p-3 flex flex-wrap items-end gap-3">
      <label class="block w-full sm:w-64">
        <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{{ $t('automaticMessages.filters.search') }}</span>
        <input
          v-model="searchInput"
          type="search"
          maxlength="120"
          :placeholder="$t('automaticMessages.filters.searchPlaceholder')"
          class="mt-1 block min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30"
        >
      </label>
      <div>
        <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{{ $t('automaticMessages.filters.status') }}</p>
        <div class="mt-1 inline-flex rounded-xl bg-slate-100 p-1" role="group" :aria-label="$t('automaticMessages.filters.status')">
          <button
            v-for="filter in STATUS_FILTERS"
            :key="filter"
            type="button"
            :aria-pressed="activeStatus === filter"
            class="min-h-8 rounded-lg px-3 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            :class="activeStatus === filter ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
            @click="activeStatus = filter"
          >
            {{ filter === 'ALL' ? $t('automaticMessages.filters.all') : $t(`automaticMessages.status.${filter}`) }}
          </button>
        </div>
      </div>
      <div>
        <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{{ $t('automaticMessages.range.label') }}</p>
        <div class="mt-1 inline-flex rounded-xl bg-slate-100 p-1" role="group" :aria-label="$t('automaticMessages.range.label')">
          <button
            v-for="mode in (['recent', 'custom'] as const)"
            :key="mode"
            type="button"
            :aria-pressed="rangeMode === mode"
            class="min-h-8 rounded-lg px-3 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            :class="rangeMode === mode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
            @click="setRangeMode(mode)"
          >
            {{ $t(`automaticMessages.range.${mode}`, { days: RECENT_DAYS }) }}
          </button>
        </div>
      </div>
      <template v-if="rangeMode === 'custom'">
        <label class="block">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{{ $t('automaticMessages.range.from') }}</span>
          <input
            v-model="customFrom"
            type="date"
            :max="customTo || undefined"
            class="mt-1 block min-h-9 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30"
          >
        </label>
        <label class="block">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{{ $t('automaticMessages.range.to') }}</span>
          <input
            v-model="customTo"
            type="date"
            :min="customFrom || undefined"
            class="mt-1 block min-h-9 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30"
          >
        </label>
        <p v-if="!rangeValid" class="basis-full text-xs text-danger-700" role="alert">
          {{ $t('automaticMessages.range.invalid') }}
        </p>
      </template>
    </div>

    <p v-if="error" class="mt-4 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
      {{ error }}
    </p>

    <div v-if="!botsLoaded || loading" class="mt-6 flex items-center justify-center py-16">
      <SpinnerInline />
    </div>

    <EmptyState
      v-else-if="!botId"
      :title="$t('activeBot.noBots')"
      :description="$t('activeBot.noBotsHint')"
      class="mt-6"
    />

    <template v-else-if="data">
      <section class="mt-4 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 shadow-glass">
        <div
          class="hidden border-b border-slate-200 bg-slate-50 px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500 md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,0.7fr)_minmax(0,1fr)_auto] md:gap-4"
          aria-hidden="true"
        >
          <span>{{ $t('automaticMessages.columns.sentAt') }}</span>
          <span>{{ $t('automaticMessages.columns.recipient') }}</span>
          <span>{{ $t('automaticMessages.columns.type') }}</span>
          <span>{{ $t('automaticMessages.columns.status') }}</span>
          <span>{{ $t('automaticMessages.columns.template') }}</span>
          <span class="invisible">{{ $t('automaticMessages.row.show') }}</span>
        </div>

        <ul v-if="data.items.length > 0" class="divide-y divide-slate-100">
          <li v-for="message in data.items" :key="message.id">
            <AutomaticMessagesRow
              :message="message"
              :timezone="businessTimezone"
              :conversation-base="conversationBase"
            />
          </li>
        </ul>

        <p v-else class="px-3 py-12 text-center text-sm text-slate-500">
          {{ $t('automaticMessages.empty') }}
        </p>

        <div
          v-if="data.total > 0"
          class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm"
        >
          <p class="text-slate-600 tabular-nums">
            {{ $t('automaticMessages.pagination.summary', { total: data.total, page: data.page, totalPages }) }}
          </p>
          <div class="flex gap-2">
            <button
              type="button"
              class="rounded-md bg-white ring-1 ring-slate-200 text-slate-700 px-3 py-1.5 font-medium shadow-sm hover:bg-slate-100 disabled:opacity-50"
              :disabled="page <= 1 || loading"
              @click="onPage(-1)"
            >
              {{ $t('automaticMessages.pagination.previous') }}
            </button>
            <button
              type="button"
              class="rounded-md bg-white ring-1 ring-slate-200 text-slate-700 px-3 py-1.5 font-medium shadow-sm hover:bg-slate-100 disabled:opacity-50"
              :disabled="page >= totalPages || loading"
              @click="onPage(1)"
            >
              {{ $t('automaticMessages.pagination.next') }}
            </button>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
