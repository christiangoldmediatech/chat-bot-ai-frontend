<script setup lang="ts">
const props = defineProps<{
  page: number
  limit: number
  total: number
  disabled?: boolean
}>()

const emit = defineEmits<{
  change: [page: number]
}>()

const pages = computed(() => Math.max(1, Math.ceil(props.total / props.limit)))
</script>

<template>
  <div class="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
    <span>{{ $t('superadmin.accounting.pagination.summary', { page, pages, total }) }}</span>
    <div v-if="pages > 1" class="flex items-center gap-2">
      <button
        type="button"
        class="rounded-xl bg-slate-950/25 px-3 py-1.5 font-medium text-white ring-1 ring-white/20 hover:bg-slate-950/40 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        :disabled="disabled || page <= 1"
        @click="emit('change', page - 1)"
      >
        {{ $t('common.previous') }}
      </button>
      <button
        type="button"
        class="rounded-xl bg-slate-950/25 px-3 py-1.5 font-medium text-white ring-1 ring-white/20 hover:bg-slate-950/40 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        :disabled="disabled || page >= pages"
        @click="emit('change', page + 1)"
      >
        {{ $t('common.next') }}
      </button>
    </div>
  </div>
</template>
