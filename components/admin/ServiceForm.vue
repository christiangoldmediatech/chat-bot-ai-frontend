<script setup lang="ts">
import type {
  CreateServiceInput,
  Service,
  ServicePriceType,
} from '~/types/service'

/**
 * Formulario reutilizable de servicio (create + edit).
 *
 * Precio: el input captura unidades normales ("150.50"). El componente
 * convierte a centavos enteros antes de emitir — el backend siempre trabaja
 * en centavos. Al pintar (modo edit), convierte de centavos a unidades.
 */
const props = defineProps<{
  initial?: Service
  saving?: boolean
}>()

const emit = defineEmits<{
  submit: [payload: CreateServiceInput]
}>()

const name = ref(props.initial?.name ?? '')
const slug = ref(props.initial?.slug ?? '')
const description = ref(props.initial?.description ?? '')
const shortDescription = ref(props.initial?.shortDescription ?? '')
const priceUnits = ref(
  props.initial ? (props.initial.priceCents / 100).toFixed(2) : '0.00',
)
const currency = ref(props.initial?.currency ?? 'USD')
const priceType = ref<ServicePriceType>(props.initial?.priceType ?? 'FIXED')
const showPrice = ref(props.initial?.showPrice ?? true)
const isActive = ref(props.initial?.isActive ?? true)
const sortOrder = ref(props.initial?.sortOrder ?? 0)
const durationMinutes = ref(props.initial?.durationMinutes ?? 30)
const promoEnabled = ref(props.initial?.promoEnabled ?? false)
const promoPriceUnits = ref(
  props.initial?.promoPriceCents != null
    ? (props.initial.promoPriceCents / 100).toFixed(2)
    : '',
)
const promoStartDate = ref(props.initial?.promoStartDate ?? '')
const promoEndDate = ref(props.initial?.promoEndDate ?? '')
const promoDescription = ref(props.initial?.promoDescription ?? '')
const promoMessage = ref(props.initial?.promoMessage ?? '')
const hasCustomPromoMessage = ref(promoMessage.value.trim().length > 0)

/**
 * Convierte "150.50" o "150,50" a 15050 (centavos). Devuelve null si el
 * input no es un número válido — la validación de UI marca el error abajo.
 */
function unitsToCents(v: string): number | null {
  const normalized = v.replace(/\s+/g, '').replace(',', '.')
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) return null
  return Math.round(parseFloat(normalized) * 100)
}

const priceError = computed<string | null>(() => {
  if (priceType.value === 'QUOTE') return null
  const cents = unitsToCents(priceUnits.value)
  if (cents === null) return 'invalid'
  if (cents < 0) return 'negative'
  return null
})

type FormTab = 'service' | 'promotion'

const activeTab = ref<FormTab>('service')

defineSlots<{
  'service-media'?: () => unknown
  'promotion-media'?: (props: { enabled: boolean }) => unknown
}>()

const promotionAllowed = computed(
  () => priceType.value !== 'QUOTE' && showPrice.value,
)

const promotionOn = computed(() => promotionAllowed.value && promoEnabled.value)

type PromotionError = 'price' | 'priceNotLower' | 'dates' | 'dateOrder' | 'description'

const promotionError = computed<PromotionError | null>(() => {
  const hasBothDates = promoStartDate.value !== '' && promoEndDate.value !== ''
  if (hasBothDates && promoStartDate.value > promoEndDate.value) return 'dateOrder'
  const promoCents =
    promoPriceUnits.value.trim() === '' ? null : unitsToCents(promoPriceUnits.value)
  if (promoPriceUnits.value.trim() !== '' && (promoCents === null || promoCents < 0)) {
    return 'price'
  }
  if (!promotionOn.value) return null
  if (promoCents === null) return 'price'
  const regularCents = unitsToCents(priceUnits.value)
  if (regularCents !== null && promoCents >= regularCents) return 'priceNotLower'
  if (!hasBothDates) return 'dates'
  if (promoDescription.value.trim().length === 0) return 'description'
  return null
})

const { t } = useI18n()

function formatMoney(cents: number): string {
  try {
    return new Intl.NumberFormat('es-EC', {
      style: 'currency',
      currency: currency.value.toUpperCase(),
      currencyDisplay: 'symbol',
    }).format(cents / 100)
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency.value.toUpperCase()}`
  }
}

function formatDayLabel(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(date)
}

interface PromotionPreview {
  regular: string
  automaticMessage: string
}

const promotionPreview = computed<PromotionPreview | null>(() => {
  if (!promotionOn.value || promotionError.value) return null
  const regularCents = unitsToCents(priceUnits.value)
  const promoCents = unitsToCents(promoPriceUnits.value)
  if (regularCents === null || promoCents === null) return null
  const isFrom = priceType.value === 'FROM'
  const serviceName = name.value.trim() || t('admin.services.promotion.previewServiceName')
  const regular = t(
    isFrom
      ? 'admin.services.promotion.previewRegularFrom'
      : 'admin.services.promotion.previewRegularFixed',
    { name: serviceName, price: formatMoney(regularCents) },
  )
  const automaticMessage = t(
    isFrom
      ? 'admin.services.promotion.previewPromoFrom'
      : 'admin.services.promotion.previewPromoFixed',
    {
      price: formatMoney(promoCents),
      date: formatDayLabel(promoEndDate.value),
      description: promoDescription.value.trim().replace(/[.!\s]+$/u, ''),
    },
  )
  return { regular, automaticMessage }
})

const promoMessageText = computed<string>({
  get: () =>
    hasCustomPromoMessage.value
      ? promoMessage.value
      : promotionPreview.value?.automaticMessage ?? '',
  set: (value) => {
    const automatic = promotionPreview.value?.automaticMessage ?? ''
    if (!hasCustomPromoMessage.value && value === automatic) return
    hasCustomPromoMessage.value = true
    promoMessage.value = value
  },
})

function restoreAutomaticPromoMessage(): void {
  hasCustomPromoMessage.value = false
  promoMessage.value = ''
}

const canSubmit = computed(() => {
  if (props.saving) return false
  if (promotionError.value) return false
  if (name.value.trim().length === 0) return false
  if (!/^[a-z0-9-]+$/.test(slug.value)) return false
  if (description.value.trim().length === 0) return false
  if (priceError.value) return false
  if (!Number.isFinite(durationMinutes.value) || durationMinutes.value < 5 || durationMinutes.value > 480) return false
  return true
})

function onSubmit(): void {
  const cents = priceType.value === 'QUOTE' ? 0 : unitsToCents(priceUnits.value) ?? 0
  emit('submit', {
    name: name.value.trim(),
    slug: slug.value.trim(),
    description: description.value.trim(),
    shortDescription: shortDescription.value.trim() || undefined,
    priceCents: cents,
    currency: currency.value.toUpperCase(),
    priceType: priceType.value,
    showPrice: showPrice.value,
    isActive: isActive.value,
    sortOrder: sortOrder.value,
    durationMinutes: durationMinutes.value,
    promoEnabled: promotionOn.value,
    promoPriceCents:
      promoPriceUnits.value.trim() === '' ? null : unitsToCents(promoPriceUnits.value),
    promoStartDate: promoStartDate.value || null,
    promoEndDate: promoEndDate.value || null,
    promoDescription: promoDescription.value.trim() || null,
    promoMessage: hasCustomPromoMessage.value ? promoMessage.value.trim() || null : null,
  })
}

// Slug auto-suggerido a partir del nombre solo mientras el usuario no lo
// haya tocado a mano (evita sobrescribir su edición).
const slugTouched = ref(false)
watch(name, (n) => {
  if (slugTouched.value || props.initial) return
  slug.value = n
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
})
</script>

<template>
  <form class="space-y-5" @submit.prevent="onSubmit">
    <div
      class="flex gap-1 border-b border-slate-200"
      role="tablist"
      :aria-label="$t('admin.services.tabs.label')"
    >
      <button
        id="service-tab-service"
        type="button"
        role="tab"
        :aria-selected="activeTab === 'service'"
        aria-controls="service-panel-service"
        class="-mb-px border-b-2 px-4 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        :class="activeTab === 'service'
          ? 'border-slate-900 text-slate-900'
          : 'border-transparent text-slate-500 hover:text-slate-800'"
        @click="activeTab = 'service'"
      >
        {{ $t('admin.services.tabs.service') }}
      </button>
      <button
        id="service-tab-promotion"
        type="button"
        role="tab"
        :aria-selected="activeTab === 'promotion'"
        aria-controls="service-panel-promotion"
        class="-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        :class="activeTab === 'promotion'
          ? 'border-slate-900 text-slate-900'
          : 'border-transparent text-slate-500 hover:text-slate-800'"
        @click="activeTab = 'promotion'"
      >
        {{ $t('admin.services.tabs.promotion') }}
        <span
          v-if="promotionError"
          class="rounded-full bg-danger-50 px-2 py-0.5 text-[10px] font-semibold text-danger-700 ring-1 ring-inset ring-danger-200"
        >
          {{ $t('admin.services.tabs.needsReview') }}
        </span>
        <span
          v-else-if="promotionOn"
          class="rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-semibold text-primary-700 ring-1 ring-inset ring-primary-200"
        >
          {{ $t('admin.services.tabs.on') }}
        </span>
      </button>
    </div>

    <div
      v-show="activeTab === 'service'"
      id="service-panel-service"
      role="tabpanel"
      aria-labelledby="service-tab-service"
      class="space-y-5"
    >
      <slot name="service-media" />

      <div>
        <label class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
          {{ $t('admin.services.field.name') }}
        </label>
        <input
          v-model="name"
          type="text"
          maxlength="120"
          class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          required
        >
      </div>

      <div>
        <label class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
          {{ $t('admin.services.field.slug') }}
        </label>
        <input
          v-model="slug"
          type="text"
          maxlength="80"
          pattern="^[a-z0-9-]+$"
          class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-500"
          @input="slugTouched = true"
        >
        <p class="text-[11px] text-slate-500 mt-1">{{ $t('admin.services.field.slugHint') }}</p>
      </div>

      <div>
        <label class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
          {{ $t('admin.services.field.shortDescription') }}
        </label>
        <input
          v-model="shortDescription"
          type="text"
          maxlength="240"
          class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
      </div>

      <div>
        <label class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
          {{ $t('admin.services.field.description') }}
        </label>
        <textarea
          v-model="description"
          rows="4"
          maxlength="2000"
          class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          required
        />
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
            {{ $t('admin.services.field.priceType') }}
          </label>
          <select
            v-model="priceType"
            class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="FIXED">{{ $t('admin.services.priceType.fixed') }}</option>
            <option value="FROM">{{ $t('admin.services.priceType.from') }}</option>
            <option value="QUOTE">{{ $t('admin.services.priceType.quote') }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
            {{ $t('admin.services.field.currency') }}
          </label>
          <input
            v-model="currency"
            type="text"
            maxlength="3"
            class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase font-mono focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
        </div>
      </div>

      <div v-if="priceType !== 'QUOTE'">
        <label class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
          {{ $t('admin.services.field.price') }}
        </label>
        <input
          v-model="priceUnits"
          type="text"
          inputmode="decimal"
          class="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2"
          :class="priceError
            ? 'border-danger-300 focus:ring-danger-500'
            : 'border-slate-200 focus:ring-primary-500'"
        >
        <p class="text-[11px] mt-1" :class="priceError ? 'text-danger-600' : 'text-slate-500'">
          {{ priceError ? $t('admin.services.field.priceError') : $t('admin.services.field.priceHint') }}
        </p>
      </div>

      <div class="flex items-center gap-4">
        <label class="flex items-center gap-2 text-sm text-slate-700">
          <input v-model="showPrice" type="checkbox" class="rounded border-slate-300">
          {{ $t('admin.services.field.showPrice') }}
        </label>
        <label class="flex items-center gap-2 text-sm text-slate-700">
          <input v-model="isActive" type="checkbox" class="rounded border-slate-300">
          {{ $t('common.active') }}
        </label>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
            {{ $t('admin.services.field.durationMinutes') }}
          </label>
          <div class="flex items-center gap-2">
            <input
              v-model.number="durationMinutes"
              type="number"
              min="5"
              max="480"
              step="5"
              class="w-24 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
            <span class="text-xs text-slate-500">min</span>
          </div>
          <p class="text-[11px] text-slate-500 mt-1">
            {{ $t('admin.services.field.durationMinutesHint') }}
          </p>
        </div>
        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
            {{ $t('admin.services.field.sortOrder') }}
          </label>
          <input
            v-model.number="sortOrder"
            type="number"
            min="0"
            class="w-24 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
        </div>
      </div>
    </div>

    <div
      v-show="activeTab === 'promotion'"
      id="service-panel-promotion"
      role="tabpanel"
      aria-labelledby="service-tab-promotion"
      class="space-y-5"
    >
      <p v-if="!promotionAllowed" class="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
        {{ $t('admin.services.promotion.unavailable') }}
      </p>

      <template v-else>
        <div
          class="flex items-start justify-between gap-4 rounded-xl border p-4 transition"
          :class="promoEnabled ? 'border-primary-200 bg-primary-50/50' : 'border-slate-200 bg-slate-50'"
        >
          <div>
            <p class="text-sm font-medium text-slate-800">
              {{ promoEnabled
                ? $t('admin.services.promotion.enabled')
                : $t('admin.services.promotion.disabled') }}
            </p>
            <p class="text-[11px] text-slate-500 mt-0.5">
              {{ promoEnabled
                ? $t('admin.services.promotion.hint')
                : $t('admin.services.promotion.disabledHint') }}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="promoEnabled"
            :aria-label="$t('admin.services.promotion.switchLabel')"
            class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
            :class="promoEnabled ? 'bg-primary-600' : 'bg-slate-300'"
            @click="promoEnabled = !promoEnabled"
          >
            <span
              class="inline-block h-5 w-5 transform rounded-full bg-white shadow transition"
              :class="promoEnabled ? 'translate-x-5' : 'translate-x-0.5'"
            />
          </button>
        </div>

        <div class="space-y-5 transition" :class="promoEnabled ? '' : 'opacity-60'">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                for="service-promo-price"
                class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                {{ $t('admin.services.promotion.price') }}
              </label>
              <input
                id="service-promo-price"
                v-model="promoPriceUnits"
                type="text"
                inputmode="decimal"
                :disabled="!promoEnabled"
                class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
              >
              <p class="text-[11px] text-slate-500 mt-1">
                {{ $t('admin.services.promotion.regularPrice', { price: priceUnits, currency }) }}
              </p>
            </div>
            <div>
              <label
                for="service-promo-start"
                class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                {{ $t('admin.services.promotion.startDate') }}
              </label>
              <input
                id="service-promo-start"
                v-model="promoStartDate"
                type="date"
                :max="promoEndDate || undefined"
                :disabled="!promoEnabled"
                class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
              >
            </div>
            <div>
              <label
                for="service-promo-end"
                class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                {{ $t('admin.services.promotion.endDate') }}
              </label>
              <input
                id="service-promo-end"
                v-model="promoEndDate"
                type="date"
                :min="promoStartDate || undefined"
                :disabled="!promoEnabled"
                class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
              >
              <p class="text-[11px] text-slate-500 mt-1">
                {{ $t('admin.services.promotion.endDateHint') }}
              </p>
            </div>
          </div>

          <div>
            <label
              for="service-promo-description"
              class="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
            >
              {{ $t('admin.services.promotion.description') }}
            </label>
            <textarea
              id="service-promo-description"
              v-model="promoDescription"
              rows="2"
              maxlength="500"
              :placeholder="$t('admin.services.promotion.descriptionPlaceholder')"
              :disabled="!promoEnabled"
              class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
            />
          </div>

          <p v-if="promotionError" class="text-xs text-danger-600" role="alert">
            {{ $t(`admin.services.promotion.error.${promotionError}`) }}
          </p>

          <div
            v-if="promotionPreview"
            class="rounded-xl border border-success-200 bg-success-50/60 p-3"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label
                for="service-promo-message"
                class="text-[11px] font-semibold uppercase tracking-wider text-success-700"
              >
                {{ $t('admin.services.promotion.previewTitle') }}
              </label>
              <span
                class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                :class="hasCustomPromoMessage
                  ? 'bg-primary-100 text-primary-700'
                  : 'bg-white/80 text-slate-600 ring-1 ring-slate-200'"
              >
                {{ hasCustomPromoMessage
                  ? $t('admin.services.promotion.messageCustom')
                  : $t('admin.services.promotion.messageAutomatic') }}
              </span>
            </div>
            <p class="mt-2 text-sm text-slate-800">{{ promotionPreview.regular }}</p>
            <textarea
              id="service-promo-message"
              v-model="promoMessageText"
              rows="3"
              maxlength="600"
              aria-describedby="service-promo-message-hint"
              class="mt-2 w-full rounded-xl border border-success-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <div class="mt-1 flex flex-wrap items-start justify-between gap-2">
              <p id="service-promo-message-hint" class="flex-1 text-[11px] text-slate-500">
                {{ hasCustomPromoMessage
                  ? $t('admin.services.promotion.messageCustomHint')
                  : $t('admin.services.promotion.previewHint') }}
              </p>
              <button
                v-if="hasCustomPromoMessage"
                type="button"
                class="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary-700 hover:bg-primary-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                @click="restoreAutomaticPromoMessage"
              >
                {{ $t('admin.services.promotion.messageRestore') }}
              </button>
            </div>
          </div>

          <slot name="promotion-media" :enabled="promoEnabled" />
        </div>
      </template>
    </div>


    <div class="flex items-center justify-end gap-3">
      <p
        v-if="promotionError && activeTab !== 'promotion'"
        class="text-xs text-danger-600"
        role="alert"
      >
        {{ $t('admin.services.tabs.reviewPromotion') }}
      </p>
      <button
        type="submit"
        class="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed shadow-glass transition"
        :disabled="!canSubmit"
      >
        {{ $t('common.save') }}
      </button>
    </div>
  </form>
</template>
