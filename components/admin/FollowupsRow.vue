<script setup lang="ts">
import { DateTime } from 'luxon'
import { FOLLOWUP_SKIP_REASONS } from '~/types/followup'
import type { Followup, FollowupStatus } from '~/types/followup'
import { formatBusinessDateTime } from '~/utils/business-date'

const props = defineProps<{
  followup: Followup
  timezone: string
  now: number
  conversationBase: string
}>()

const { t, locale } = useI18n()

const STATUS_STYLES: Record<FollowupStatus, { chip: string, dot: string, avatar: string }> = {
  PENDING: {
    chip: 'bg-amber-100 text-amber-900',
    dot: 'bg-amber-500',
    avatar: 'from-amber-500 to-orange-600',
  },
  SENT: {
    chip: 'bg-emerald-100 text-emerald-800',
    dot: 'bg-emerald-500',
    avatar: 'from-emerald-500 to-teal-600',
  },
  SKIPPED: {
    chip: 'bg-slate-200 text-slate-800',
    dot: 'bg-slate-500',
    avatar: 'from-slate-500 to-slate-700',
  },
}

const title = computed(() => props.followup.customerName?.trim() || props.followup.customerPhone)
const showPhone = computed(() => title.value !== props.followup.customerPhone)

const initials = computed(() => {
  const words = title.value.replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '#'
  return (words[0][0] + (words[1]?.[0] ?? '')).toUpperCase()
})

const kind = computed(() => (props.followup.delayHours === 1 ? 'interest' : 'booking'))

const skipReasonLabel = computed(() => {
  const reason = props.followup.skipReason
  const known = (FOLLOWUP_SKIP_REASONS as readonly string[]).includes(reason ?? '')
  return known ? t(`followups.skipReason.${reason}`) : t('followups.skipReason.UNKNOWN')
})

const moment = computed(() => {
  const { status, scheduledFor, sentAt, updatedAt } = props.followup
  const iso = status === 'PENDING' ? scheduledFor : status === 'SENT' ? sentAt : updatedAt
  const then = DateTime.fromISO(iso ?? '').setLocale(locale.value)
  const base = DateTime.fromMillis(props.now)
  return {
    label: t(`followups.when.${status}`),
    absolute: formatBusinessDateTime(iso, props.timezone, locale.value),
    relative: then.isValid ? then.toRelative({ base }) : null,
    overdue: status === 'PENDING' && then.isValid && then.toMillis() <= props.now,
  }
})
</script>

<template>
  <NuxtLink
    :to="{ path: `${conversationBase}/${followup.conversationId}`, query: { from: 'followups' } }"
    :title="$t('followups.row.open')"
    class="group grid grid-cols-1 gap-2 px-3 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,0.7fr)_minmax(0,1.5fr)] md:items-center md:gap-4 md:px-4"
  >
    <div class="flex min-w-0 items-center gap-2.5">
      <span class="relative shrink-0">
        <span
          class="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br text-[11px] font-bold tracking-wide text-white shadow-sm"
          :class="STATUS_STYLES[followup.status].avatar"
          aria-hidden="true"
        >
          {{ initials }}
        </span>
        <span
          v-if="followup.conversationStatus === 'HUMAN'"
          class="absolute -bottom-1 -right-1 size-3 rounded-full bg-rose-500 ring-2 ring-white"
          :title="$t('followups.row.human')"
          aria-hidden="true"
        />
      </span>
      <div class="min-w-0">
        <p class="truncate text-[13px] font-semibold leading-5 text-slate-900 group-hover:text-primary-700">{{ title }}</p>
        <p v-if="showPhone" class="truncate text-[11px] leading-4 text-slate-500 tabular-nums">
          {{ followup.customerPhone }}
        </p>
      </div>
    </div>

    <div class="min-w-0">
      <p class="flex items-center gap-1.5 text-[13px] font-medium leading-5 text-slate-900">
        <span class="shrink-0 rounded-md bg-indigo-50 px-1.5 py-px text-[10.5px] font-semibold leading-4 text-indigo-800 ring-1 ring-indigo-200/80 tabular-nums">
          {{ $t(`followups.type.${kind}.delay`) }}
        </span>
        <span class="truncate">{{ $t(`followups.type.${kind}.title`) }}</span>
      </p>
      <p class="truncate text-[11px] leading-4 text-slate-500">
        {{ $t(`followups.stage.${followup.stage}`) }}
      </p>
    </div>

    <div>
      <span
        class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
        :class="STATUS_STYLES[followup.status].chip"
      >
        <span class="size-1.5 rounded-full" :class="STATUS_STYLES[followup.status].dot" aria-hidden="true" />
        {{ $t(`followups.status.${followup.status}`) }}
      </span>
    </div>

    <div v-if="followup.status === 'SKIPPED'" class="min-w-0">
      <p class="truncate text-[13px] font-medium leading-5 text-slate-900" :title="skipReasonLabel">
        {{ skipReasonLabel }}
      </p>
      <p class="text-[11px] leading-4 text-slate-500 tabular-nums">
        {{ moment.label }}
        <time v-if="moment.absolute">{{ moment.absolute }}</time>
      </p>
    </div>
    <div v-else class="min-w-0">
      <p class="text-[13px] leading-5 text-slate-500 tabular-nums">
        {{ moment.label }}
        <time v-if="moment.absolute" class="font-semibold text-slate-900">{{ moment.absolute }}</time>
      </p>
      <p
        v-if="moment.relative"
        class="text-[11px] leading-4"
        :class="moment.overdue ? 'font-medium text-amber-700' : 'text-slate-500'"
      >
        {{ moment.overdue ? $t('followups.when.overdue', { time: moment.relative }) : moment.relative }}
      </p>
    </div>
  </NuxtLink>
</template>
