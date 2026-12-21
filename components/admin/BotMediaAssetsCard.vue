<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type {
  LocationReference,
  LocationReferenceKind,
  MediaAsset,
  MediaType,
} from '~/types/media-asset'

const props = defineProps<{
  botId: string
  tenantId?: string
}>()

const { t } = useI18n()
const assets = useMediaAssets(props.tenantId)

const items = ref<MediaAsset[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const removing = ref<string | null>(null)
const confirmingRemove = ref<MediaAsset | null>(null)

// File upload form
const uploadOpen = ref(false)
const uploading = ref(false)
const uploadError = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const file = ref<File | null>(null)
const fileKey = ref('')
const fileDescription = ref('')

// Location form
const locationOpen = ref(false)
const creatingLocation = ref(false)
const locationError = ref<string | null>(null)
const locKey = ref('')
const locDescription = ref('')
const locLatitude = ref<number | null>(null)
const locLongitude = ref<number | null>(null)
const locName = ref('')
const locAddress = ref('')
const editingLocation = ref<MediaAsset | null>(null)

const REFERENCE_KINDS: LocationReferenceKind[] = ['image', 'video']
const REFERENCE_RULES: Record<
  LocationReferenceKind,
  { field: string; accept: string; mimeTypes: string[]; maxBytes: number }
> = {
  image: {
    field: 'referenceImage',
    accept: 'image/jpeg,image/png',
    mimeTypes: ['image/jpeg', 'image/png'],
    maxBytes: 5 * 1024 * 1024,
  },
  video: {
    field: 'referenceVideo',
    accept: 'video/mp4',
    mimeTypes: ['video/mp4'],
    maxBytes: 16 * 1024 * 1024,
  },
}
const referenceFiles = reactive<Record<LocationReferenceKind, File | null>>({
  image: null,
  video: null,
})
const referenceRemovals = reactive<Record<LocationReferenceKind, boolean>>({
  image: false,
  video: false,
})
const referenceInputs = reactive<Record<LocationReferenceKind, HTMLInputElement | null>>({
  image: null,
  video: null,
})

const isSuperadmin = computed(() => Boolean(props.tenantId))

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    items.value = await assets.listForBot(props.botId)
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    loading.value = false
  }
}

function suggestKeyFromFilename(name: string): string {
  // lowercase, replace non-allowed chars with dash, collapse repeats.
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
}

function onFilePick(ev: Event): void {
  const target = ev.target as HTMLInputElement
  const picked = target.files?.[0] ?? null
  file.value = picked
  if (picked && !fileKey.value) {
    fileKey.value = suggestKeyFromFilename(picked.name)
  }
}

function resetUploadForm(): void {
  file.value = null
  fileKey.value = ''
  fileDescription.value = ''
  uploadError.value = null
  if (fileInput.value) fileInput.value.value = ''
}

function resetLocationForm(): void {
  locKey.value = ''
  locDescription.value = ''
  locLatitude.value = null
  locLongitude.value = null
  locName.value = ''
  locAddress.value = ''
  locationError.value = null
  editingLocation.value = null
  for (const kind of REFERENCE_KINDS) {
    clearReferenceFile(kind)
    referenceRemovals[kind] = false
  }
}

function locationReference(
  asset: MediaAsset | null,
  kind: LocationReferenceKind,
): LocationReference | null {
  const raw = (asset?.metadata ?? {})[REFERENCE_RULES[kind].field]
  if (!raw || typeof raw !== 'object') return null
  const { assetId, filename } = raw as { assetId?: unknown; filename?: unknown }
  if (typeof assetId !== 'string' || !assetId) return null
  return { assetId, filename: typeof filename === 'string' ? filename : '' }
}

function setReferenceInput(kind: LocationReferenceKind, el: unknown): void {
  referenceInputs[kind] = el instanceof HTMLInputElement ? el : null
}

function clearReferenceFile(kind: LocationReferenceKind): void {
  referenceFiles[kind] = null
  const input = referenceInputs[kind]
  if (input) input.value = ''
}

function onReferencePick(kind: LocationReferenceKind, ev: Event): void {
  const picked = (ev.target as HTMLInputElement).files?.[0] ?? null
  locationError.value = null
  if (!picked) {
    clearReferenceFile(kind)
    return
  }
  const rules = REFERENCE_RULES[kind]
  if (!rules.mimeTypes.includes(picked.type)) {
    clearReferenceFile(kind)
    locationError.value = t(
      kind === 'image'
        ? 'admin.media.form.referenceImageInvalid'
        : 'admin.media.form.referenceVideoInvalid',
    )
    return
  }
  if (picked.size > rules.maxBytes) {
    clearReferenceFile(kind)
    locationError.value = t(
      kind === 'image'
        ? 'admin.media.form.referenceImageTooLarge'
        : 'admin.media.form.referenceVideoTooLarge',
    )
    return
  }
  referenceFiles[kind] = picked
  referenceRemovals[kind] = false
}

async function openReference(reference: LocationReference): Promise<void> {
  try {
    const { url } = await assets.getDownloadUrl(props.botId, reference.assetId)
    if (url) window.open(url, '_blank', 'noopener')
  } catch (err) {
    locationError.value = (err as ApiError).message
  }
}

function replaceItem(asset: MediaAsset): void {
  items.value = items.value.map((a) => (a.id === asset.id ? asset : a))
}

async function syncLocationReferences(saved: MediaAsset): Promise<void> {
  let current = saved
  for (const kind of REFERENCE_KINDS) {
    const picked = referenceFiles[kind]
    if (picked) {
      current = await assets.setLocationReference(props.botId, current.id, kind, picked)
      clearReferenceFile(kind)
    } else if (referenceRemovals[kind] && locationReference(current, kind)) {
      current = await assets.removeLocationReference(props.botId, current.id, kind)
      referenceRemovals[kind] = false
    } else {
      continue
    }
    editingLocation.value = current
    replaceItem(current)
  }
}

function closeLocationForm(): void {
  locationOpen.value = false
  resetLocationForm()
}

function openEditLocation(asset: MediaAsset): void {
  const m = asset.metadata as {
    latitude?: unknown
    longitude?: unknown
    name?: unknown
    address?: unknown
  }
  resetLocationForm()
  editingLocation.value = asset
  locKey.value = asset.key
  locDescription.value = asset.description
  locLatitude.value = typeof m.latitude === 'number' ? m.latitude : null
  locLongitude.value = typeof m.longitude === 'number' ? m.longitude : null
  locName.value = typeof m.name === 'string' ? m.name : ''
  locAddress.value = typeof m.address === 'string' ? m.address : ''
  locationOpen.value = true
}

async function onUpload(): Promise<void> {
  if (!file.value) {
    uploadError.value = t('admin.media.form.fileRequired')
    return
  }
  if (!fileKey.value.trim() || !fileDescription.value.trim()) {
    uploadError.value = t('admin.media.form.keyAndDescriptionRequired')
    return
  }
  uploading.value = true
  uploadError.value = null
  try {
    const created = await assets.uploadFile(props.botId, file.value, {
      key: fileKey.value.trim(),
      description: fileDescription.value.trim(),
    })
    items.value = [created, ...items.value]
    resetUploadForm()
    uploadOpen.value = false
  } catch (err) {
    uploadError.value = (err as ApiError).message
  } finally {
    uploading.value = false
  }
}

async function onSaveLocation(): Promise<void> {
  const editing = editingLocation.value
  const description = locDescription.value.trim()
  const latitude = locLatitude.value
  const longitude = locLongitude.value
  if ((!editing && !locKey.value.trim()) || !description) {
    locationError.value = t('admin.media.form.keyAndDescriptionRequired')
    return
  }
  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    locationError.value = t('admin.media.form.latLngRequired')
    return
  }
  const name = locName.value.trim()
  const address = locAddress.value.trim()
  creatingLocation.value = true
  locationError.value = null
  let saved: MediaAsset
  try {
    if (editing) {
      saved = await assets.updateLocation(props.botId, editing.id, {
        description,
        latitude,
        longitude,
        name,
        address,
      })
      replaceItem(saved)
    } else {
      saved = await assets.createLocation(props.botId, {
        key: locKey.value.trim(),
        description,
        latitude,
        longitude,
        ...(name ? { name } : {}),
        ...(address ? { address } : {}),
      })
      items.value = [saved, ...items.value]
    }
    editingLocation.value = saved
  } catch (err) {
    locationError.value = (err as ApiError).message
    creatingLocation.value = false
    return
  }
  try {
    await syncLocationReferences(saved)
    closeLocationForm()
  } catch (err) {
    locationError.value = t('admin.media.form.referenceUploadFailed', {
      error: (err as ApiError).message,
    })
  } finally {
    creatingLocation.value = false
  }
}

function askRemove(asset: MediaAsset): void {
  confirmingRemove.value = asset
}

async function onConfirmRemove(): Promise<void> {
  const asset = confirmingRemove.value
  if (!asset) return
  confirmingRemove.value = null
  removing.value = asset.id
  try {
    await assets.remove(props.botId, asset.id)
    items.value = items.value.filter((a) => a.id !== asset.id)
  } catch (err) {
    error.value = (err as ApiError).message
  } finally {
    removing.value = null
  }
}

function formatBytes(b: number): string {
  if (b === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(b) / Math.log(1024)))
  return `${(b / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

function typePill(mediaType: MediaType): { label: string; classes: string } {
  switch (mediaType) {
    case 'IMAGE':
      return { label: t('admin.media.type.image'), classes: 'bg-sky-50 text-sky-700 ring-sky-200' }
    case 'DOCUMENT':
      return { label: t('admin.media.type.document'), classes: 'bg-amber-50 text-amber-700 ring-amber-200' }
    case 'VIDEO':
      return { label: t('admin.media.type.video'), classes: 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200' }
    case 'AUDIO':
      return { label: t('admin.media.type.audio'), classes: 'bg-teal-50 text-teal-700 ring-teal-200' }
    case 'VOICE':
      return { label: t('admin.media.type.voice'), classes: 'bg-teal-50 text-teal-700 ring-teal-200' }
    case 'STICKER':
      return { label: t('admin.media.type.sticker'), classes: 'bg-pink-50 text-pink-700 ring-pink-200' }
    case 'LOCATION':
      return { label: t('admin.media.type.location'), classes: 'bg-emerald-50 text-emerald-700 ring-emerald-200' }
  }
}

function locationCoords(asset: MediaAsset): string | null {
  const m = asset.metadata ?? {}
  const lat = (m as { latitude?: number }).latitude
  const lng = (m as { longitude?: number }).longitude
  if (typeof lat !== 'number' || typeof lng !== 'number') return null
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}

onMounted(() => {
  void load()
})
</script>

<template>
  <section class="rounded-2xl bg-white ring-1 ring-slate-200 shadow-glass p-5">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-sm font-semibold text-slate-900">{{ $t('admin.media.cardTitle') }}</h2>
        <p class="text-xs text-slate-500 mt-1">
          <i18n-t keypath="admin.media.cardDescription" tag="span">
            <template #key>
              <code class="font-mono bg-slate-100 px-1 rounded">key</code>
            </template>
          </i18n-t>
        </p>
      </div>
      <button
        v-if="!loading"
        type="button"
        class="shrink-0 text-xs text-slate-500 hover:text-slate-700"
        @click="load"
      >
        {{ $t('common.reload') }}
      </button>
    </div>

    <p v-if="error" class="mt-3 rounded-md border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700">
      {{ error }}
    </p>

    <!-- Action buttons -->
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 transition shadow-glass"
        @click="uploadOpen = true"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true">
          <path d="M12 5v14" /><path d="M5 12h14" />
        </svg>
        {{ $t('admin.media.actions.uploadFile') }}
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white/80 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
        @click="locationOpen = true"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true">
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
        {{ $t('admin.media.actions.addLocation') }}
      </button>
      <span class="text-xs text-slate-500 ml-auto">
        {{ $t('admin.media.sizeHint') }}
      </span>
    </div>

    <!-- Upload file modal -->
    <Modal
      :open="uploadOpen"
      :title="$t('admin.media.form.newFile')"
      :subtitle="$t('admin.media.actions.uploadFile')"
      size="lg"
      @close="uploadOpen = false; resetUploadForm()"
    >
      <div class="space-y-4">
        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1">{{ $t('admin.media.form.file') }}</label>
          <input
            ref="fileInput"
            type="file"
            class="block w-full text-sm text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-slate-900 file:text-white hover:file:bg-slate-800 file:cursor-pointer"
            accept="image/*,video/*,audio/*,application/pdf,.pdf"
            @change="onFilePick"
          >
          <p v-if="file" class="mt-1.5 text-xs text-slate-500 truncate">
            {{ file.name }} · {{ file.type || $t('admin.media.form.unknownType') }} · {{ formatBytes(file.size) }}
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">{{ $t('admin.media.form.keyLabel') }}</label>
            <input
              v-model="fileKey"
              type="text"
              :placeholder="$t('admin.media.form.keyPlaceholder')"
              class="block w-full rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            >
            <p class="mt-1 text-[11px] text-slate-500">{{ $t('admin.media.form.keyHelp') }}</p>
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">{{ $t('admin.media.form.descriptionLabel') }}</label>
            <input
              v-model="fileDescription"
              type="text"
              :placeholder="$t('admin.media.form.descriptionPlaceholder')"
              class="block w-full rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            >
            <p class="mt-1 text-[11px] text-slate-500">{{ $t('admin.media.form.descriptionHelp') }}</p>
          </div>
        </div>

        <p v-if="uploadError" class="rounded-md border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700">
          {{ uploadError }}
        </p>
      </div>

      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <button
            type="button"
            class="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
            :disabled="uploading"
            @click="uploadOpen = false; resetUploadForm()"
          >
            {{ $t('common.cancel') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed transition"
            :disabled="uploading || !file"
            @click="onUpload"
          >
            <SpinnerInline v-if="uploading" class="!size-4" />
            {{ uploading ? $t('common.uploading') : $t('common.upload') }}
          </button>
        </div>
      </template>
    </Modal>

    <!-- Location modal -->
    <Modal
      :open="locationOpen"
      :title="editingLocation ? $t('admin.media.form.editLocation') : $t('admin.media.form.newLocation')"
      :subtitle="editingLocation ? editingLocation.key : $t('admin.media.actions.addLocation')"
      size="lg"
      @close="closeLocationForm"
    >
      <div class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="media-loc-key" class="block text-xs font-medium text-slate-600 mb-1">{{ $t('admin.media.form.keyLabel') }}</label>
            <input
              id="media-loc-key"
              v-model="locKey"
              type="text"
              :placeholder="$t('admin.media.form.locationKeyPlaceholder')"
              :disabled="!!editingLocation"
              :aria-describedby="editingLocation ? 'media-loc-key-help' : undefined"
              class="block w-full rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
            >
            <p v-if="editingLocation" id="media-loc-key-help" class="mt-1 text-xs text-slate-500">
              {{ $t('admin.media.form.keyLockedHelp') }}
            </p>
          </div>
          <div>
            <label for="media-loc-description" class="block text-xs font-medium text-slate-600 mb-1">{{ $t('admin.media.form.descriptionLabel') }}</label>
            <input
              id="media-loc-description"
              v-model="locDescription"
              type="text"
              :placeholder="$t('admin.media.form.locationDescriptionPlaceholder')"
              class="block w-full rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            >
          </div>
          <div>
            <label for="media-loc-latitude" class="block text-xs font-medium text-slate-600 mb-1">{{ $t('admin.media.form.latitudeLabel') }}</label>
            <input
              id="media-loc-latitude"
              v-model.number="locLatitude"
              type="number"
              step="any"
              placeholder="-2.90055"
              class="block w-full rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 px-3 py-2 text-sm font-mono focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            >
          </div>
          <div>
            <label for="media-loc-longitude" class="block text-xs font-medium text-slate-600 mb-1">{{ $t('admin.media.form.longitudeLabel') }}</label>
            <input
              id="media-loc-longitude"
              v-model.number="locLongitude"
              type="number"
              step="any"
              placeholder="-79.00453"
              class="block w-full rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 px-3 py-2 text-sm font-mono focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            >
          </div>
          <div>
            <label for="media-loc-name" class="block text-xs font-medium text-slate-600 mb-1">{{ $t('admin.media.form.placeNameLabel') }}</label>
            <input
              id="media-loc-name"
              v-model="locName"
              type="text"
              :placeholder="$t('admin.media.form.placeNamePlaceholder')"
              class="block w-full rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            >
          </div>
          <div>
            <label for="media-loc-address" class="block text-xs font-medium text-slate-600 mb-1">{{ $t('admin.media.form.addressLabel') }}</label>
            <input
              id="media-loc-address"
              v-model="locAddress"
              type="text"
              :placeholder="$t('admin.media.form.addressPlaceholder')"
              class="block w-full rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            >
          </div>
        </div>

        <fieldset class="rounded-xl bg-slate-50/80 ring-1 ring-slate-200/70 p-3">
          <legend class="px-1 text-xs font-semibold text-slate-700">
            {{ $t('admin.media.form.referenceTitle') }}
          </legend>
          <p class="text-xs text-slate-500">{{ $t('admin.media.form.referenceHelp') }}</p>
          <div class="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div v-for="kind in REFERENCE_KINDS" :key="kind">
              <label :for="`media-loc-reference-${kind}`" class="block text-xs font-medium text-slate-600 mb-1">
                {{ kind === 'image' ? $t('admin.media.form.referenceImageLabel') : $t('admin.media.form.referenceVideoLabel') }}
              </label>
              <input
                :id="`media-loc-reference-${kind}`"
                :ref="(el) => setReferenceInput(kind, el)"
                type="file"
                :accept="REFERENCE_RULES[kind].accept"
                :aria-describedby="`media-loc-reference-${kind}-help`"
                class="block w-full text-sm text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-slate-900 file:text-white hover:file:bg-slate-800 file:cursor-pointer"
                @change="onReferencePick(kind, $event)"
              >
              <p :id="`media-loc-reference-${kind}-help`" class="mt-1 text-[11px] text-slate-500">
                {{ kind === 'image' ? $t('admin.media.form.referenceImageHelp') : $t('admin.media.form.referenceVideoHelp') }}
              </p>
              <p v-if="referenceFiles[kind]" class="mt-1 text-xs text-slate-600 truncate">
                {{ referenceFiles[kind]?.name }} · {{ formatBytes(referenceFiles[kind]?.size ?? 0) }}
              </p>
              <div
                v-else-if="locationReference(editingLocation, kind)"
                class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
              >
                <template v-if="referenceRemovals[kind]">
                  <span class="text-danger-700">{{ $t('admin.media.form.referenceWillRemove') }}</span>
                  <button
                    type="button"
                    class="font-medium text-primary-600 hover:text-primary-700"
                    @click="referenceRemovals[kind] = false"
                  >
                    {{ $t('admin.media.form.referenceUndoRemove') }}
                  </button>
                </template>
                <template v-else>
                  <span class="min-w-0 truncate text-slate-600">
                    {{ $t('admin.media.form.referenceCurrent', { name: locationReference(editingLocation, kind)?.filename || '—' }) }}
                  </span>
                  <button
                    type="button"
                    class="font-medium text-primary-600 hover:text-primary-700"
                    @click="openReference(locationReference(editingLocation, kind)!)"
                  >
                    {{ $t('common.view') }}
                  </button>
                  <button
                    type="button"
                    class="font-medium text-danger-600 hover:text-danger-700"
                    @click="referenceRemovals[kind] = true"
                  >
                    {{ $t('admin.media.form.referenceRemove') }}
                  </button>
                </template>
              </div>
            </div>
          </div>
        </fieldset>

        <p v-if="locationError" role="alert" class="rounded-md border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700">
          {{ locationError }}
        </p>
      </div>

      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <button
            type="button"
            class="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
            :disabled="creatingLocation"
            @click="closeLocationForm"
          >
            {{ $t('common.cancel') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed transition"
            :disabled="creatingLocation"
            @click="onSaveLocation"
          >
            <SpinnerInline v-if="creatingLocation" class="!size-4" />
            {{ creatingLocation ? $t('common.saving') : $t('admin.media.form.saveLocation') }}
          </button>
        </div>
      </template>
    </Modal>

    <!-- List -->
    <SpinnerInline v-if="loading" class="mt-5" />

    <div v-else-if="items.length === 0" class="mt-5 rounded-2xl bg-slate-50/80 ring-1 ring-slate-200/70 p-6 text-center">
      <div class="mx-auto flex size-10 items-center justify-center rounded-xl bg-white ring-1 ring-slate-200">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5 text-slate-400" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </svg>
      </div>
      <p class="mt-3 text-sm font-medium text-slate-700">{{ $t('admin.media.list.emptyTitle') }}</p>
      <p class="mt-1 text-xs text-slate-500">{{ $t('admin.media.list.emptyBody') }}</p>
    </div>

    <ul v-else class="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
      <li
        v-for="a in items"
        :key="a.id"
        class="rounded-xl bg-white/90 ring-1 ring-slate-200/70 p-3 flex items-start gap-3 hover:ring-slate-300 transition"
      >
        <!-- Type chip with mini icon -->
        <div
          class="flex size-10 shrink-0 items-center justify-center rounded-lg ring-1"
          :class="typePill(a.mediaType).classes"
        >
          <!-- Icon switcher -->
          <svg v-if="a.mediaType === 'IMAGE' || a.mediaType === 'STICKER'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
          <svg v-else-if="a.mediaType === 'DOCUMENT'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
          <svg v-else-if="a.mediaType === 'VIDEO'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5" aria-hidden="true"><polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" /></svg>
          <svg v-else-if="a.mediaType === 'AUDIO' || a.mediaType === 'VOICE'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" /></svg>
          <svg v-else-if="a.mediaType === 'LOCATION'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
        </div>

        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <code class="text-sm font-mono font-medium text-slate-900 truncate">{{ a.key }}</code>
            <span
              class="inline-flex items-center rounded-full ring-1 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider"
              :class="typePill(a.mediaType).classes"
            >
              {{ typePill(a.mediaType).label }}
            </span>
            <span
              v-if="a.hasMetaCache"
              class="inline-flex items-center gap-1 rounded-full bg-success-50 ring-1 ring-success-200 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-success-700"
              :title="$t('admin.media.list.cachedAtMetaTooltip')"
            >
              <span class="size-1.5 rounded-full bg-success-500" />
              {{ $t('admin.media.list.cachedAtMeta') }}
            </span>
          </div>
          <p class="mt-1 text-xs text-slate-600 line-clamp-2">{{ a.description }}</p>
          <p class="mt-1 text-[11px] text-slate-400">
            <template v-if="a.mediaType === 'LOCATION'">
              {{ locationCoords(a) ?? '—' }}
              <span v-if="locationReference(a, 'image')"> · {{ $t('admin.media.list.hasReferenceImage') }}</span>
              <span v-if="locationReference(a, 'video')"> · {{ $t('admin.media.list.hasReferenceVideo') }}</span>
            </template>
            <template v-else>
              {{ a.mimeType }} · {{ formatBytes(a.sizeBytes) }}
              <span v-if="a.originalFilename"> · {{ a.originalFilename }}</span>
            </template>
          </p>
        </div>

        <div class="shrink-0 flex flex-col items-end gap-1.5">
          <button
            v-if="a.mediaType === 'LOCATION'"
            type="button"
            class="text-xs font-medium text-primary-600 hover:text-primary-700"
            :aria-label="$t('admin.media.list.editLocationAria', { key: a.key })"
            @click="openEditLocation(a)"
          >
            {{ $t('common.edit') }}
          </button>
          <button
            type="button"
            class="text-xs font-medium text-danger-600 hover:text-danger-700 disabled:opacity-50"
            :disabled="removing === a.id"
            @click="askRemove(a)"
          >
            {{ removing === a.id ? $t('common.deleting') : $t('common.delete') }}
          </button>
        </div>
      </li>
    </ul>

    <p v-if="isSuperadmin" class="mt-4 text-[11px] text-slate-400">
      {{ $t('admin.media.superadminNotice') }}
    </p>

    <ConfirmDialog
      :open="!!confirmingRemove"
      :title="$t('admin.media.deleteConfirmTitle')"
      :message="$t('admin.media.deleteConfirmMessage', { key: confirmingRemove?.key ?? '' })"
      :confirm-label="$t('common.delete')"
      tone="danger"
      @cancel="confirmingRemove = null"
      @confirm="onConfirmRemove"
    />
  </section>
</template>
