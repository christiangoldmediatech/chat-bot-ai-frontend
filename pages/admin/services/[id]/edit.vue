<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { CreateServiceInput, Service } from '~/types/service'

definePageMeta({ layout: 'admin', middleware: 'auth' })

const route = useRoute()
const router = useRouter()
const serviceId = computed(() => String(route.params.id))
const activeBot = useActiveBotStore()
const services = useServices()
const mediaAssets = useMediaAssets()

const service = ref<Service | null>(null)
const imageUrl = ref<string | null>(null)
const loading = ref(true)
const saving = ref(false)
const uploading = ref(false)
const error = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const confirmingDelete = ref(false)
const confirmingImageDelete = ref(false)
const deletingImage = ref(false)

async function refreshImagePreview(): Promise<void> {
  const id = activeBot.botId
  if (!id || !service.value?.mediaAssetId) {
    imageUrl.value = null
    return
  }
  try {
    const { url } = await mediaAssets.getDownloadUrl(id, service.value.mediaAssetId)
    imageUrl.value = url
  } catch {
    imageUrl.value = null
  }
}

async function load(): Promise<void> {
  const id = activeBot.botId
  if (!id) {
    loading.value = false
    return
  }
  loading.value = true
  error.value = null
  try {
    service.value = await services.get(id, serviceId.value)
    await refreshImagePreview()
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    loading.value = false
  }
}

async function onSubmit(input: CreateServiceInput): Promise<void> {
  const id = activeBot.botId
  if (!id || !service.value) return
  saving.value = true
  error.value = null
  try {
    await services.update(id, service.value.id, input)
    await router.push('/admin/services')
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    saving.value = false
  }
}

function onPickImage(): void {
  fileInput.value?.click()
}

async function onFileChange(evt: Event): Promise<void> {
  const target = evt.target as HTMLInputElement
  const file = target.files?.[0]
  const id = activeBot.botId
  if (!file || !service.value || !id) return
  uploading.value = true
  error.value = null
  try {
    service.value = await services.uploadImage(id, service.value.id, file)
    await refreshImagePreview()
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    uploading.value = false
    target.value = ''
  }
}

async function onDelete(): Promise<void> {
  const id = activeBot.botId
  if (!id || !service.value) return
  try {
    await services.remove(id, service.value.id)
    await router.push('/admin/services')
  } catch (err) {
    error.value = (err as ApiError).message
  }
}

async function onDeleteImage(): Promise<void> {
  const id = activeBot.botId
  if (!id || !service.value) return
  deletingImage.value = true
  error.value = null
  try {
    service.value = await services.deleteImage(id, service.value.id)
    await refreshImagePreview()
    confirmingImageDelete.value = false
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    deletingImage.value = false
  }
}

watch([() => activeBot.botId, serviceId], ([id, sid]) => {
  if (id && sid) load()
}, { immediate: true })
</script>

<template>
  <div class="max-w-2xl">
    <NuxtLink to="/admin/services" class="text-xs text-slate-500 hover:text-slate-900">
      ← {{ $t('admin.services.title') }}
    </NuxtLink>

    <EmptyState
      v-if="!activeBot.loading && !activeBot.botId"
      :title="$t('activeBot.noBots')"
      :description="$t('activeBot.noBotsHint')"
      class="mt-6"
    >
      <NuxtLink
        to="/admin/bots/create"
        class="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition"
      >
        {{ $t('activeBot.noBotsCta') }}
      </NuxtLink>
    </EmptyState>

    <div v-else-if="loading" class="mt-6 text-slate-500 text-sm">{{ $t('common.loading') }}…</div>

    <template v-else-if="service">
      <div class="mt-2 flex items-start justify-between gap-3">
        <div>
          <h1 class="text-2xl font-semibold tracking-tight">{{ service.name }}</h1>
          <p class="text-xs font-mono text-slate-500 mt-1">{{ service.slug }}</p>
        </div>
        <button
          type="button"
          class="text-xs font-medium text-danger-600 hover:text-danger-800"
          @click="confirmingDelete = true"
        >
          {{ $t('common.delete') }}
        </button>
      </div>

      <p v-if="error" class="mt-4 rounded-2xl border border-danger-200 bg-danger-50/80 p-3 text-sm text-danger-700">
        {{ error }}
      </p>

      <ConfirmDialog
        :open="confirmingImageDelete"
        :title="$t('admin.services.deleteImageTitle')"
        :message="$t('admin.services.deleteImageDescription')"
        :confirm-label="$t('admin.services.deleteImage')"
        tone="danger"
        @cancel="confirmingImageDelete = false"
        @confirm="onDeleteImage"
      />

      <div class="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <ServiceForm :initial="service" :saving="saving" @submit="onSubmit">
          <template #service-media>
            <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h2 class="text-sm font-semibold text-slate-700 uppercase tracking-wider">
                {{ $t('admin.services.imageSection') }}
              </h2>
              <p class="text-xs text-slate-500 mt-1">{{ $t('admin.services.imageHint') }}</p>
              <div class="mt-3 flex items-center gap-3">
                <div class="size-24 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden border border-slate-200">
                  <img
                    v-if="imageUrl"
                    :src="imageUrl"
                    :alt="service.name"
                    class="size-full object-cover"
                  >
                  <span
                    v-else-if="!service.mediaAssetId"
                    class="text-[10px] text-slate-400 uppercase tracking-wider text-center px-1"
                  >
                    {{ $t('admin.services.noImage') }}
                  </span>
                  <span
                    v-else
                    class="text-[10px] text-emerald-700 uppercase tracking-wider text-center px-1"
                  >
                    {{ $t('admin.services.imageSet') }}
                  </span>
                </div>
                <div class="flex flex-col gap-1">
                  <button
                    type="button"
                    class="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    :disabled="uploading"
                    @click="onPickImage"
                  >
                    {{ uploading ? $t('common.uploading') : (service.mediaAssetId ? $t('admin.services.replaceImage') : $t('admin.services.chooseImage')) }}
                  </button>
                  <input
                    ref="fileInput"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    class="hidden"
                    @change="onFileChange"
                  >
                  <span class="text-[10px] text-slate-400">{{ $t('admin.services.imageSupportedHint') }}</span>
                  <span v-if="service.mediaAssetId" class="text-[10px] text-emerald-700">
                    {{ $t('admin.services.willBeSent') }}
                  </span>
                  <button
                    v-if="service.mediaAssetId"
                    type="button"
                    class="mt-1 self-start text-[11px] font-medium text-danger-600 hover:text-danger-800 disabled:opacity-50"
                    :disabled="deletingImage || uploading"
                    @click="confirmingImageDelete = true"
                  >
                    {{ $t('admin.services.deleteImage') }}
                  </button>
                </div>
              </div>
            </div>
          </template>
          <template #promotion-media="{ enabled }">
            <ServicePromoImageCard
              v-if="activeBot.botId"
              :service="service"
              :bot-id="activeBot.botId"
              :disabled="!enabled"
              @updated="service = $event"
            />
          </template>
        </ServiceForm>
      </div>

      <ConfirmDialog
        :open="confirmingDelete"
        :title="$t('admin.services.deleteTitle')"
        :message="$t('admin.services.deleteDescription', { name: service.name })"
        :confirm-label="$t('common.delete')"
        tone="danger"
        @cancel="confirmingDelete = false"
        @confirm="onDelete"
      />
    </template>
  </div>
</template>
