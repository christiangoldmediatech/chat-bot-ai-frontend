<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { Service } from '~/types/service'

const props = defineProps<{
  service: Service
  botId: string
  tenantId?: string
  disabled?: boolean
}>()

const emit = defineEmits<{
  updated: [service: Service]
}>()

const { t } = useI18n()
const services = useServices(props.tenantId)
const mediaAssets = useMediaAssets(props.tenantId)

const SUPPORTED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_BYTES = 5 * 1024 * 1024

const previewUrl = ref<string | null>(null)
const uploading = ref(false)
const removing = ref(false)
const confirmingRemove = ref(false)
const error = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

async function refreshPreview(assetId: string | null): Promise<void> {
  if (!assetId) {
    previewUrl.value = null
    return
  }
  try {
    const { url } = await mediaAssets.getDownloadUrl(props.botId, assetId)
    previewUrl.value = url
  } catch {
    previewUrl.value = null
  }
}

async function onFileChange(evt: Event): Promise<void> {
  const target = evt.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return
  if (!SUPPORTED_MIMES.has(file.type)) {
    error.value = t('admin.services.errorFormat')
    return
  }
  if (file.size > MAX_BYTES) {
    error.value = t('admin.services.errorSize')
    return
  }
  uploading.value = true
  error.value = null
  try {
    emit('updated', await services.uploadPromoImage(props.botId, props.service.id, file))
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    uploading.value = false
  }
}

async function onRemove(): Promise<void> {
  removing.value = true
  error.value = null
  try {
    emit('updated', await services.deletePromoImage(props.botId, props.service.id))
    confirmingRemove.value = false
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    removing.value = false
  }
}

watch(() => props.service.promoMediaAssetId, refreshPreview, { immediate: true })
</script>

<template>
  <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
    <h2 class="text-sm font-semibold text-slate-700 uppercase tracking-wider">
      {{ $t('admin.services.promotion.imageSection') }}
    </h2>
    <p class="text-xs text-slate-500 mt-1">{{ $t('admin.services.promotion.imageHint') }}</p>

    <p
      v-if="error"
      class="mt-3 rounded-xl border border-danger-200 bg-danger-50/80 p-2 text-xs text-danger-700"
      role="alert"
    >
      {{ error }}
    </p>

    <div class="mt-3 flex items-center gap-3">
      <div class="size-24 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden border border-slate-200">
        <img
          v-if="previewUrl"
          :src="previewUrl"
          :alt="$t('admin.services.promotion.imageAlt', { name: service.name })"
          class="size-full object-cover"
        >
        <span
          v-else-if="!service.promoMediaAssetId"
          class="text-[10px] text-slate-400 uppercase tracking-wider text-center px-1"
        >
          {{ $t('admin.services.noImage') }}
        </span>
        <span v-else class="text-[10px] text-emerald-700 uppercase tracking-wider text-center px-1">
          {{ $t('admin.services.imageSet') }}
        </span>
      </div>
      <div class="flex flex-col gap-1">
        <button
          type="button"
          class="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          :disabled="disabled || uploading || removing"
          @click="fileInput?.click()"
        >
          {{ uploading
            ? $t('common.uploading')
            : (service.promoMediaAssetId ? $t('admin.services.replaceImage') : $t('admin.services.chooseImage')) }}
        </button>
        <input
          ref="fileInput"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          class="hidden"
          @change="onFileChange"
        >
        <span class="text-[10px] text-slate-400">{{ $t('admin.services.imageSupportedHint') }}</span>
        <span v-if="disabled" class="text-[10px] text-slate-500">
          {{ $t('admin.services.promotion.imageDisabled') }}
        </span>
        <span v-else-if="service.promoMediaAssetId" class="text-[10px] text-emerald-700">
          {{ service.promotionStatus === 'ACTIVE'
            ? $t('admin.services.promotion.imageSendingNow')
            : $t('admin.services.promotion.imageSentWhenActive') }}
        </span>
        <button
          v-if="service.promoMediaAssetId"
          type="button"
          class="mt-1 self-start text-[11px] font-medium text-danger-600 hover:text-danger-800 disabled:opacity-50"
          :disabled="disabled || uploading || removing"
          @click="confirmingRemove = true"
        >
          {{ $t('admin.services.promotion.imageRemove') }}
        </button>
      </div>
    </div>

    <ConfirmDialog
      :open="confirmingRemove"
      :title="$t('admin.services.promotion.imageRemoveTitle')"
      :message="$t('admin.services.promotion.imageRemoveDescription')"
      :confirm-label="$t('admin.services.promotion.imageRemove')"
      tone="danger"
      @cancel="confirmingRemove = false"
      @confirm="onRemove"
    />
  </div>
</template>
