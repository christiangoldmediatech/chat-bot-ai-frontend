<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { Service } from '~/types/service'

definePageMeta({ layout: 'admin', middleware: 'auth' })

const activeBot = useActiveBotStore()
const services = useServices()
const mediaAssets = useMediaAssets()

const botId = computed(() => activeBot.botId)
const items = ref<Service[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const toggling = ref<string | null>(null)
const confirmingDelete = ref<Service | null>(null)
const imageUrls = reactive<Record<string, string>>({})

async function loadImages(id: string, list: Service[]): Promise<void> {
  const withImage = list.filter(s => s.mediaAssetId)
  await Promise.all(
    withImage.map(async (s) => {
      if (!s.mediaAssetId || imageUrls[s.mediaAssetId]) return
      try {
        const { url } = await mediaAssets.getDownloadUrl(id, s.mediaAssetId)
        if (url) imageUrls[s.mediaAssetId] = url
      } catch {
        // Fallbacks to placeholder image.
      }
    }),
  )
}

async function load(): Promise<void> {
  const id = botId.value
  if (!id) {
    items.value = []
    loading.value = false
    return
  }
  loading.value = true
  error.value = null
  try {
    items.value = await services.list(id)
    loadImages(id, items.value)
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    loading.value = false
  }
}

async function onToggleActive(svc: Service): Promise<void> {
  const id = botId.value
  if (!id) return
  toggling.value = svc.id
  try {
    const updated = await services.update(id, svc.id, { isActive: !svc.isActive })
    Object.assign(svc, updated)
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    toggling.value = null
  }
}

async function onConfirmDelete(): Promise<void> {
  const target = confirmingDelete.value
  const id = botId.value
  if (!target || !id) return
  try {
    await services.remove(id, target.id)
    items.value = items.value.filter(s => s.id !== target.id)
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    confirmingDelete.value = null
  }
}

watch(botId, () => {
  for (const key of Object.keys(imageUrls)) {
    Reflect.deleteProperty(imageUrls, key)
  }
  load()
}, { immediate: true })
</script>

<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">{{ $t('nav.services') }}</h1>
        <p class="text-slate-500 text-sm mt-1 max-w-2xl">
          {{ $t('admin.services.subtitle') }}
          <span v-if="activeBot.bot"> — {{ activeBot.bot.name }}</span>
        </p>
      </div>
      <NuxtLink
        v-if="botId"
        to="/admin/services/create"
        class="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 shadow-glass transition"
      >
        {{ $t('admin.services.createButton') }}
      </NuxtLink>
    </div>

    <p v-if="error" class="mt-4 rounded-2xl border border-danger-200 bg-danger-50/80 p-3 text-sm text-danger-700">
      {{ error }}
    </p>

    <EmptyState
      v-if="!activeBot.loading && !botId"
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

    <EmptyState
      v-else-if="items.length === 0"
      :title="$t('admin.services.emptyTitle')"
      :description="$t('admin.services.emptyDescription')"
      class="mt-6"
    />

    <div v-else class="mt-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      <div
        v-for="svc in items"
        :key="svc.id"
        class="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col gap-3"
      >
        <div class="relative -mx-4 -mt-4 aspect-[16/9] bg-slate-100 border-b border-slate-200 overflow-hidden rounded-t-2xl">
          <img
            v-if="svc.mediaAssetId && imageUrls[svc.mediaAssetId]"
            :src="imageUrls[svc.mediaAssetId]"
            :alt="svc.name"
            class="size-full object-cover"
            loading="lazy"
          >
          <div v-else class="size-full flex flex-col items-center justify-center gap-1 text-slate-300">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="size-8" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <circle cx="8.5" cy="10.5" r="1.5" />
              <path d="M21 15l-5-5-11 11" />
            </svg>
            <span class="text-[10px] uppercase tracking-wider text-slate-400">
              {{ $t('admin.services.noImage') }}
            </span>
          </div>
          <span
            v-if="svc.mediaAssetId"
            class="absolute top-2 right-2 rounded-full bg-emerald-50/95 backdrop-blur px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200"
            :title="$t('admin.services.willBeSent')"
          >
            {{ $t('admin.services.attachedShort') }}
          </span>
        </div>

        <div class="flex items-start justify-between gap-2">
          <div>
            <h3 class="text-base font-semibold text-slate-900">{{ svc.name }}</h3>
            <p class="text-xs font-mono text-slate-500">{{ svc.slug }}</p>
          </div>
          <span
            class="text-[10px] font-semibold uppercase tracking-wider rounded-full px-2 py-0.5 ring-1"
            :class="svc.isActive
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
              : 'bg-slate-100 text-slate-500 ring-slate-200'"
          >
            {{ svc.isActive ? $t('common.active') : $t('common.inactive') }}
          </span>
        </div>

        <p class="text-sm text-slate-600 line-clamp-3 min-h-[3rem]">
          {{ svc.shortDescription || svc.description }}
        </p>

        <ServicePromotionBadge :service="svc" />

        <div class="flex items-center justify-between mt-auto pt-2 border-t border-slate-100">
          <div>
            <p class="text-xs uppercase tracking-wider text-slate-400 font-semibold">
              {{ $t('admin.services.priceLabel') }}
            </p>
            <p class="text-lg font-semibold text-slate-900">{{ svc.priceFormatted }}</p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40"
              :disabled="toggling === svc.id"
              @click="onToggleActive(svc)"
            >
              {{ svc.isActive ? $t('common.deactivate') : $t('common.activate') }}
            </button>
            <NuxtLink
              :to="`/admin/services/${svc.id}/edit`"
              class="text-xs font-medium text-primary-700 hover:text-primary-800"
            >
              {{ $t('common.edit') }}
            </NuxtLink>
            <button
              type="button"
              class="text-xs font-medium text-danger-600 hover:text-danger-800"
              @click="confirmingDelete = svc"
            >
              {{ $t('common.delete') }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <ConfirmDialog
      :open="!!confirmingDelete"
      :title="$t('admin.services.deleteTitle')"
      :message="$t('admin.services.deleteDescription', { name: confirmingDelete?.name ?? '' })"
      :confirm-label="$t('common.delete')"
      tone="danger"
      @cancel="confirmingDelete = null"
      @confirm="onConfirmDelete"
    />
  </div>
</template>
