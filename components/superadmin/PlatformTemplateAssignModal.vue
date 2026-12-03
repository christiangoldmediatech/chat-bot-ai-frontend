<script setup lang="ts">
import type { BotTemplateCoverage, PlatformTemplate } from '~/types/platform-template'

export type AssignableState = 'assigned' | 'conflict' | 'missing'

const props = defineProps<{
  open: boolean
  template: PlatformTemplate | null
  bots: BotTemplateCoverage[]
  stateOf: (bot: BotTemplateCoverage, template: PlatformTemplate) => AssignableState
  busy: boolean
}>()

const emit = defineEmits<{
  close: []
  assign: [botIds: string[]]
}>()

const { t } = useI18n()
const selected = ref<string[]>([])

const groups = computed(() => {
  const template = props.template
  if (!template) return []
  const byTenant = new Map<string, { tenantId: string, tenantName: string, bots: { bot: BotTemplateCoverage, state: AssignableState }[] }>()
  for (const bot of props.bots) {
    const group = byTenant.get(bot.tenantId) ?? { tenantId: bot.tenantId, tenantName: bot.tenantName, bots: [] }
    group.bots.push({ bot, state: props.stateOf(bot, template) })
    byTenant.set(bot.tenantId, group)
  }
  return [...byTenant.values()]
})

const assignableIds = computed(() =>
  groups.value.flatMap(g => g.bots.filter(b => b.state === 'missing').map(b => b.bot.botId)),
)

const allSelected = computed(() =>
  assignableIds.value.length > 0 && selected.value.length === assignableIds.value.length,
)

watch(() => props.open, (isOpen) => {
  if (isOpen) selected.value = [...assignableIds.value]
})

function toggleAll(): void {
  selected.value = allSelected.value ? [] : [...assignableIds.value]
}
</script>

<template>
  <Modal
    :open="open"
    :title="t('superadmin.templates.assign.title', { name: template?.name ?? '' })"
    :subtitle="t('superadmin.templates.assign.subtitle')"
    size="lg"
    @close="emit('close')"
  >
    <p v-if="assignableIds.length === 0" class="rounded-lg border border-success-200 bg-success-50 px-3 py-2 text-sm text-success-700">
      {{ t('superadmin.templates.assign.nothingToAssign') }}
    </p>
    <label v-else class="flex items-center gap-2 text-sm font-medium text-slate-800">
      <input
        type="checkbox"
        class="size-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
        :checked="allSelected"
        @change="toggleAll"
      >
      {{ t('superadmin.templates.assign.selectAll', { count: assignableIds.length }) }}
    </label>

    <div class="mt-3 space-y-4">
      <section v-for="group in groups" :key="group.tenantId">
        <h4 class="text-xs font-semibold uppercase tracking-wider text-slate-500">{{ group.tenantName }}</h4>
        <ul class="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-200">
          <li v-for="entry in group.bots" :key="entry.bot.botId">
            <label
              class="flex items-center gap-3 px-3 py-2 text-sm"
              :class="entry.state === 'missing' ? 'cursor-pointer hover:bg-slate-50' : 'text-slate-500'"
            >
              <input
                v-model="selected"
                type="checkbox"
                class="size-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 disabled:opacity-40"
                :value="entry.bot.botId"
                :disabled="entry.state !== 'missing'"
              >
              <span class="min-w-0 flex-1 truncate font-medium" :class="entry.state === 'missing' ? 'text-slate-900' : ''">
                {{ entry.bot.botName }}
              </span>
              <span
                v-if="entry.state === 'assigned'"
                class="rounded-full border border-success-200 bg-success-50 px-2 py-0.5 text-xs font-medium text-success-700"
              >
                {{ t('superadmin.templates.state.assigned') }}
              </span>
              <span
                v-else-if="entry.state === 'conflict'"
                class="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700"
              >
                {{ t('superadmin.templates.state.conflict') }}
              </span>
            </label>
          </li>
        </ul>
      </section>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 transition"
          @click="emit('close')"
        >
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          class="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 transition disabled:opacity-60"
          :disabled="busy || selected.length === 0"
          @click="emit('assign', selected)"
        >
          {{ busy ? t('superadmin.templates.assign.assigning') : t('superadmin.templates.assign.confirm', { count: selected.length }) }}
        </button>
      </div>
    </template>
  </Modal>
</template>
