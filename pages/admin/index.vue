<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' })

const activeBot = useActiveBotStore()
</script>

<template>
  <TenantDashboardView :bot-id="activeBot.botId" :bots-loaded="activeBot.loaded">
    <template #empty>
      <EmptyState
        :title="activeBot.lastError ? $t('activeBot.loadErrorTitle') : $t('activeBot.noBots')"
        :description="activeBot.lastError ? $t('activeBot.loadErrorHint', { error: activeBot.lastError }) : $t('activeBot.noBotsHint')"
        class="mt-6"
      >
        <div class="flex items-center justify-center gap-2">
          <button
            type="button"
            class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
            @click="activeBot.refreshList()"
          >
            {{ $t('common.reload') }}
          </button>
          <NuxtLink
            to="/admin/bots/create"
            class="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition"
          >
            {{ $t('activeBot.noBotsCta') }}
          </NuxtLink>
        </div>
      </EmptyState>
    </template>
  </TenantDashboardView>
</template>
