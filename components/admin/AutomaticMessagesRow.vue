<script setup lang="ts">
import type { AutomaticMessage } from '~/types/automatic-message'
import { formatBusinessDateTime } from '~/utils/business-date'

const props = defineProps<{
  message: AutomaticMessage
  timezone: string
  conversationBase: string
}>()

const { locale } = useI18n()

const open = ref(false)
const panelId = computed(() => `automatic-message-${props.message.id}`)

const title = computed(() => props.message.recipientName?.trim() || props.message.recipientPhone)
const showPhone = computed(() => title.value !== props.message.recipientPhone)
const sentAt = computed(() => formatBusinessDateTime(props.message.sentAt, props.timezone, locale.value))
const failed = computed(() => props.message.status === 'FAILED')
</script>

<template>
  <div>
    <button
      type="button"
      :aria-expanded="open"
      :aria-controls="panelId"
      class="group grid w-full grid-cols-1 gap-2 px-3 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,0.7fr)_minmax(0,1fr)_auto] md:items-center md:gap-4 md:px-4"
      @click="open = !open"
    >
      <div class="min-w-0">
        <p class="text-[13px] font-semibold leading-5 text-slate-900 tabular-nums">{{ sentAt }}</p>
      </div>

      <div class="min-w-0">
        <p class="truncate text-[13px] font-semibold leading-5 text-slate-900">{{ title }}</p>
        <p class="flex items-center gap-1.5 text-[11px] leading-4 text-slate-500">
          <span
            class="shrink-0 rounded-md px-1.5 py-px text-[10.5px] font-semibold leading-4 ring-1"
            :class="message.recipientType === 'ADVISOR'
              ? 'bg-indigo-50 text-indigo-800 ring-indigo-200/80'
              : 'bg-sky-50 text-sky-800 ring-sky-200/80'"
          >
            {{ $t(`automaticMessages.recipient.${message.recipientType}`) }}
          </span>
          <span v-if="showPhone" class="truncate tabular-nums">{{ message.recipientPhone }}</span>
        </p>
      </div>

      <div class="min-w-0">
        <p class="truncate text-[13px] font-medium leading-5 text-slate-900">
          {{ $t(`automaticMessages.type.${message.type}`) }}
        </p>
      </div>

      <div>
        <span
          class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
          :class="failed ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'"
        >
          <span class="size-1.5 rounded-full" :class="failed ? 'bg-rose-500' : 'bg-emerald-500'" aria-hidden="true" />
          {{ $t(`automaticMessages.status.${message.status}`) }}
        </span>
      </div>

      <div class="min-w-0">
        <p
          v-if="message.templateName"
          class="truncate font-mono text-[12px] leading-5 text-slate-900"
          :title="message.templateName"
        >
          {{ message.templateName }}
        </p>
        <p v-else class="text-[12px] leading-5 text-slate-500">{{ $t('automaticMessages.channel.TEXT') }}</p>
      </div>

      <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-700">
        {{ open ? $t('automaticMessages.row.hide') : $t('automaticMessages.row.show') }}
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5 transition-transform" :class="open ? 'rotate-180' : ''" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </span>
    </button>

    <div v-if="open" :id="panelId" class="border-t border-slate-100 bg-slate-50 px-3 py-3 md:px-4">
      <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{{ $t('automaticMessages.row.messageLabel') }}</p>
      <p class="mt-1 max-w-3xl whitespace-pre-wrap break-words rounded-xl bg-white px-3 py-2 text-[13px] leading-5 text-slate-900 ring-1 ring-slate-200">{{ message.body }}</p>
      <p v-if="message.error" class="mt-2 max-w-3xl rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
        <span class="font-semibold">{{ $t('automaticMessages.row.errorLabel') }}</span>
        {{ message.error }}
      </p>
      <NuxtLink
        v-if="message.conversationId"
        :to="`${conversationBase}/${message.conversationId}`"
        class="mt-2 inline-flex text-xs font-semibold text-primary-700 hover:text-primary-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        {{ $t('automaticMessages.row.openConversation') }}
      </NuxtLink>
    </div>
  </div>
</template>
