<script setup lang="ts">
import { DateTime } from 'luxon'
import type {
  JourneyActivityType,
  JourneyAppointmentOutcome,
  JourneyCard,
  JourneyStage,
} from '~/types/journey'

const props = defineProps<{
  card: JourneyCard
  stage: JourneyStage
  timezone: string
  now: number
  conversationBase: string
  canMark?: boolean
}>()

const emit = defineEmits<{ mark: [JourneyCard] }>()

const NuxtLink = resolveComponent('NuxtLink')

const { t, locale } = useI18n()

const TAG_ORDER: JourneyActivityType[] = [
  'HOURS_ASKED',
  'SERVICES_ASKED',
  'PRICE_ASKED',
  'BOOKING_REQUESTED',
  'ADVISOR_REQUESTED',
]

const TAG_STYLES: Record<JourneyActivityType, string> = {
  HOURS_ASKED: 'bg-sky-50 text-sky-800 ring-sky-200/80',
  SERVICES_ASKED: 'bg-indigo-50 text-indigo-800 ring-indigo-200/80',
  PRICE_ASKED: 'bg-amber-50 text-amber-900 ring-amber-200/80',
  BOOKING_REQUESTED: 'bg-emerald-50 text-emerald-800 ring-emerald-200/80',
  ADVISOR_REQUESTED: 'bg-rose-50 text-rose-800 ring-rose-200/80',
}

const STAGE_STYLES: Record<JourneyStage, { avatar: string, glow: string, halo: string }> = {
  STARTED: {
    avatar: 'from-slate-500 to-slate-700',
    glow: 'hover:shadow-[0_14px_32px_-14px_rgba(71,85,105,0.55)]',
    halo: 'bg-slate-400/30',
  },
  CONSULTED: {
    avatar: 'from-indigo-500 to-violet-600',
    glow: 'hover:shadow-[0_14px_32px_-14px_rgba(79,70,229,0.55)]',
    halo: 'bg-indigo-400/30',
  },
  BOOKED: {
    avatar: 'from-emerald-500 to-teal-600',
    glow: 'hover:shadow-[0_14px_32px_-14px_rgba(5,150,105,0.55)]',
    halo: 'bg-emerald-400/30',
  },
}

const OUTCOME_STYLES: Record<JourneyAppointmentOutcome, {
  box: string
  tile: string
  chip: string
  dot: string
}> = {
  PENDING: {
    box: 'bg-emerald-50/50 ring-emerald-200/80',
    tile: 'bg-emerald-600 text-white',
    chip: 'bg-emerald-100 text-emerald-800',
    dot: 'bg-emerald-500',
  },
  ATTENDED: {
    box: 'bg-slate-50/50 ring-slate-200',
    tile: 'bg-slate-700 text-white',
    chip: 'bg-slate-200 text-slate-800',
    dot: 'bg-slate-500',
  },
  NO_SHOW: {
    box: 'bg-rose-50/50 ring-rose-200/80',
    tile: 'bg-rose-600 text-white',
    chip: 'bg-rose-100 text-rose-800',
    dot: 'bg-rose-500',
  },
  UNMARKED: {
    box: 'bg-amber-50/50 ring-amber-200/80',
    tile: 'bg-amber-500 text-slate-900',
    chip: 'bg-amber-100 text-amber-900',
    dot: 'bg-amber-500',
  },
}

const needsMarking = computed(() =>
  Boolean(props.canMark)
  && props.card.appointment?.outcome === 'UNMARKED'
  && Boolean(props.card.appointment.id),
)
const rootAttrs = computed(() =>
  needsMarking.value
    ? { type: 'button' }
    : {
        to: {
          path: `${props.conversationBase}/${props.card.conversationId}`,
          query: { from: 'board' },
        },
      },
)

function onActivate(): void {
  if (needsMarking.value) emit('mark', props.card)
}

const tags = computed(() => TAG_ORDER.filter(type => props.card.activities.includes(type)))

const title = computed(() =>
  props.card.personName?.trim() || props.card.contactName?.trim() || props.card.customerPhone,
)
const showPhone = computed(() => title.value !== props.card.customerPhone)
const contactLabel = computed(() => {
  const contact = props.card.contactName?.trim()
  return contact && contact !== title.value ? contact : ''
})

const initials = computed(() => {
  const words = title.value.replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '#'
  return (words[0][0] + (words[1]?.[0] ?? '')).toUpperCase()
})

const lastMessage = computed(() => {
  if (!props.card.lastMessageAt) return null
  const then = DateTime.fromISO(props.card.lastMessageAt).setLocale(locale.value)
  if (!then.isValid) return null
  const base = DateTime.fromMillis(props.now)
  const short = then.toRelative({ base, style: 'short' })
  const long = then.toRelative({ base })
  if (!short || !long) return null
  return { short, title: t('journeyBoard.card.lastMessage', { time: long }) }
})

const appointment = computed(() => {
  const source = props.card.appointment
  if (!source) return null
  const start = DateTime.fromISO(source.startTime).setZone(props.timezone).setLocale(locale.value)
  if (!start.isValid) return null
  return {
    day: start.toFormat('d'),
    month: start.toFormat('LLL').replace('.', ''),
    when: start.toFormat('cccc · HH:mm'),
    topic: source.topic,
    outcome: source.outcome,
  }
})
</script>

<template>
  <component
    :is="needsMarking ? 'button' : NuxtLink"
    v-bind="rootAttrs"
    :title="needsMarking ? $t('journeyBoard.card.mark') : $t('journeyBoard.card.open')"
    class="group relative isolate block w-full shrink-0 text-left overflow-hidden rounded-xl border border-white/70 bg-white/55 p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.05),0_8px_24px_-16px_rgba(15,23,42,0.25),inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-slate-900/5 backdrop-blur-xl backdrop-saturate-150 transition duration-200 ease-out hover:-translate-y-0.5 hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 motion-reduce:transform-none motion-reduce:transition-none"
    :class="STAGE_STYLES[stage].glow"
    @click="onActivate"
  >
    <span
      class="pointer-events-none absolute -right-10 -top-12 -z-10 size-28 rounded-full blur-2xl"
      :class="STAGE_STYLES[stage].halo"
      aria-hidden="true"
    />
    <span
      class="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br from-white/70 via-white/20 to-transparent"
      aria-hidden="true"
    />

    <div class="flex items-center gap-2.5">
      <span class="relative shrink-0">
        <span
          class="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br text-[11px] font-bold tracking-wide text-white shadow-sm"
          :class="STAGE_STYLES[stage].avatar"
          aria-hidden="true"
        >
          {{ initials }}
        </span>
        <span
          v-if="card.conversationStatus === 'HUMAN'"
          class="absolute -bottom-1 -right-1 size-3 rounded-full bg-rose-500 ring-2 ring-white"
          aria-hidden="true"
        />
      </span>

      <div class="min-w-0 flex-1">
        <div class="flex items-baseline justify-between gap-2">
          <p class="truncate text-[13px] font-semibold leading-5 text-slate-900">{{ title }}</p>
          <time
            v-if="lastMessage"
            class="shrink-0 text-[11px] font-medium text-slate-400 tabular-nums"
            :title="lastMessage.title"
          >
            {{ lastMessage.short }}
          </time>
        </div>
        <p
          v-if="showPhone || contactLabel"
          class="truncate text-[11px] leading-4 text-slate-500 tabular-nums"
        >
          <template v-if="showPhone">{{ card.customerPhone }}</template>
          <template v-if="showPhone && contactLabel"> · </template>
          <template v-if="contactLabel">{{ $t('journeyBoard.card.contact', { name: contactLabel }) }}</template>
        </p>
      </div>
    </div>

    <div
      v-if="appointment"
      class="mt-2 flex items-center gap-2 rounded-lg px-1.5 py-1 ring-1 backdrop-blur-sm"
      :class="OUTCOME_STYLES[appointment.outcome].box"
    >
      <div
        class="flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-md leading-none shadow-sm"
        :class="OUTCOME_STYLES[appointment.outcome].tile"
        aria-hidden="true"
      >
        <span class="text-[8px] font-semibold uppercase tracking-wider opacity-90">{{ appointment.month }}</span>
        <span class="text-[13px] font-bold tabular-nums">{{ appointment.day }}</span>
      </div>
      <div class="min-w-0 flex-1">
        <p class="truncate text-[11px] font-semibold capitalize leading-4 text-slate-900 tabular-nums">
          {{ appointment.when }}
        </p>
        <p v-if="appointment.topic" class="truncate text-[11px] leading-4 text-slate-600">
          {{ appointment.topic }}
        </p>
      </div>
      <span
        class="inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
        :class="OUTCOME_STYLES[appointment.outcome].chip"
      >
        <span class="size-1.5 rounded-full" :class="OUTCOME_STYLES[appointment.outcome].dot" aria-hidden="true" />
        {{ needsMarking ? $t('journeyBoard.card.mark') : $t(`journeyBoard.outcome.${appointment.outcome}`) }}
      </span>
    </div>

    <ul
      v-if="tags.length > 0 || card.returning || card.conversationStatus === 'HUMAN'"
      class="mt-2 flex flex-wrap gap-1"
      :aria-label="$t('journeyBoard.card.tagsLabel')"
    >
      <li
        v-for="type in tags"
        :key="type"
        class="rounded-md px-1.5 py-px text-[10.5px] font-medium leading-4 ring-1"
        :class="TAG_STYLES[type]"
      >
        {{ $t(`journeyBoard.activity.${type}`) }}
      </li>
      <li
        v-if="card.returning"
        class="rounded-md bg-violet-50 px-1.5 py-px text-[10.5px] font-semibold leading-4 text-violet-700 ring-1 ring-violet-200/80"
      >
        ↻ {{ $t('journeyBoard.card.returning') }}
      </li>
      <li
        v-if="card.conversationStatus === 'HUMAN'"
        class="rounded-md bg-rose-50 px-1.5 py-px text-[10.5px] font-semibold leading-4 text-rose-700 ring-1 ring-rose-200/80"
      >
        {{ $t('journeyBoard.card.human') }}
      </li>
    </ul>
  </component>
</template>
