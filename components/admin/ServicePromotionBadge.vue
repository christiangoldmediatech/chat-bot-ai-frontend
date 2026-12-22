<script setup lang="ts">
import type { Service, ServicePromotionStatus } from '~/types/service'

const props = defineProps<{
  service: Service
}>()

const STATUS_CLASS: Record<ServicePromotionStatus, string> = {
  NONE: '',
  ACTIVE: 'bg-success-50 text-success-700 ring-success-200',
  SCHEDULED: 'bg-primary-50 text-primary-700 ring-primary-200',
  EXPIRED: 'bg-slate-100 text-slate-500 ring-slate-200',
  DISABLED: 'bg-slate-100 text-slate-500 ring-slate-200',
}

function formatDay(value: string | null): string {
  if (!value) return ''
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

const range = computed(() => {
  const start = formatDay(props.service.promoStartDate)
  const end = formatDay(props.service.promoEndDate)
  return start && end ? `${start} – ${end}` : ''
})
</script>

<template>
  <div v-if="service.promotionStatus !== 'NONE'" class="space-y-1">
    <span
      class="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset"
      :class="STATUS_CLASS[service.promotionStatus]"
    >
      {{ $t(`admin.services.promotion.status.${service.promotionStatus}`) }}
    </span>
    <p v-if="service.promoPriceFormatted" class="text-xs text-slate-600">
      {{ $t('admin.services.promotion.listPrice', { price: service.promoPriceFormatted }) }}
      <span v-if="range" class="text-slate-400">· {{ range }}</span>
    </p>
    <p v-if="service.promoDescription" class="text-xs text-slate-500 line-clamp-2">
      {{ service.promoDescription }}
    </p>
  </div>
</template>
