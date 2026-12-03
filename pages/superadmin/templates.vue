<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type {
  AssignmentResult,
  BotTemplateCoverage,
  BotTemplateSummary,
  PlatformTemplate,
  TemplateCoverage,
} from '~/types/platform-template'

definePageMeta({
  layout: 'superadmin',
  middleware: 'superadmin-auth',
})

type CellState = 'assigned' | 'conflict' | 'missing'
type Tab = 'coverage' | 'catalog'
type PendingAction =
  | { kind: 'assignAll' }
  | { kind: 'assignColumn', template: PlatformTemplate }
  | { kind: 'removeFromBot', bot: BotTemplateCoverage, summary: BotTemplateSummary }
  | { kind: 'deleteCatalog', template: PlatformTemplate }

interface Assignment {
  template: PlatformTemplate
  botIds: string[]
}

const { t } = useI18n()
const api = usePlatformTemplates()

const coverage = ref<TemplateCoverage | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const feedback = ref<string | null>(null)
const busy = ref(false)

const tab = ref<Tab>('coverage')
const tenantFilter = ref('')
const search = ref('')
const onlyMissing = ref(false)

const formOpen = ref(false)
const editing = ref<PlatformTemplate | null>(null)
const assigning = ref<PlatformTemplate | null>(null)
const pending = ref<PendingAction | null>(null)

const templates = computed(() => coverage.value?.templates ?? [])
const bots = computed(() => coverage.value?.bots ?? [])

function templateKey(row: { name: string, language: string }): string {
  return `${row.name}::${row.language}`
}

const catalogKeys = computed(() => new Set(templates.value.map(templateKey)))

function ownedCopy(bot: BotTemplateCoverage, template: PlatformTemplate): BotTemplateSummary | undefined {
  const key = templateKey(template)
  return bot.templates.find(owned => templateKey(owned) === key)
}

function conflictingTemplate(bot: BotTemplateCoverage, template: PlatformTemplate): BotTemplateSummary | undefined {
  if (template.usage !== 'AUTOMATIC' || !template.trigger) return undefined
  return bot.templates.find(owned =>
    owned.usage === 'AUTOMATIC'
    && owned.status === 'ACTIVE'
    && owned.trigger === template.trigger,
  )
}

function cellState(bot: BotTemplateCoverage, template: PlatformTemplate): CellState {
  if (ownedCopy(bot, template)) return 'assigned'
  if (conflictingTemplate(bot, template)) return 'conflict'
  return 'missing'
}

function missingTemplates(bot: BotTemplateCoverage): PlatformTemplate[] {
  return templates.value.filter(template => cellState(bot, template) === 'missing')
}

function ownTemplatesCount(bot: BotTemplateCoverage): number {
  return bot.templates.filter(owned => !catalogKeys.value.has(templateKey(owned))).length
}

function assignedCount(template: PlatformTemplate): number {
  return bots.value.filter(bot => cellState(bot, template) === 'assigned').length
}

function missingBotIds(template: PlatformTemplate): string[] {
  return bots.value.filter(bot => cellState(bot, template) === 'missing').map(bot => bot.botId)
}

const tenants = computed(() => {
  const byId = new Map<string, string>()
  for (const bot of bots.value) byId.set(bot.tenantId, bot.tenantName)
  return [...byId.entries()].map(([id, name]) => ({ id, name }))
})

const visibleGroups = computed(() => {
  const term = search.value.trim().toLowerCase()
  const groups = new Map<string, { tenantId: string, tenantName: string, bots: BotTemplateCoverage[] }>()
  for (const bot of bots.value) {
    if (tenantFilter.value && bot.tenantId !== tenantFilter.value) continue
    if (term && !`${bot.botName} ${bot.tenantName}`.toLowerCase().includes(term)) continue
    if (onlyMissing.value && missingTemplates(bot).length === 0) continue
    const group = groups.get(bot.tenantId) ?? { tenantId: bot.tenantId, tenantName: bot.tenantName, bots: [] }
    group.bots.push(bot)
    groups.set(bot.tenantId, group)
  }
  return [...groups.values()]
})

const totalMissing = computed(() =>
  bots.value.reduce((sum, bot) => sum + missingTemplates(bot).length, 0),
)

const filtersActive = computed(() =>
  tenantFilter.value !== '' || search.value.trim() !== '' || onlyMissing.value,
)

function clearFilters(): void {
  tenantFilter.value = ''
  search.value = ''
  onlyMissing.value = false
}

async function load(silent = false): Promise<void> {
  if (!silent) loading.value = true
  try {
    coverage.value = await api.coverage()
    if (!silent) error.value = null
  }
  catch (err) {
    error.value = (err as ApiError).message
  }
  finally {
    loading.value = false
  }
}

function summarize(results: AssignmentResult[]): string {
  const count = (outcome: AssignmentResult['outcome']): number =>
    results.filter(result => result.outcome === outcome).length
  const parts = [t('superadmin.templates.feedback.assigned', { count: count('ASSIGNED') })]
  const already = count('ALREADY_ASSIGNED')
  const conflicts = count('TRIGGER_CONFLICT')
  const notFound = count('BOT_NOT_FOUND')
  if (already) parts.push(t('superadmin.templates.feedback.already', { count: already }))
  if (conflicts) parts.push(t('superadmin.templates.feedback.conflicts', { count: conflicts }))
  if (notFound) parts.push(t('superadmin.templates.feedback.notFound', { count: notFound }))
  return parts.join(' · ')
}

async function runAssignments(assignments: Assignment[]): Promise<void> {
  const work = assignments.filter(assignment => assignment.botIds.length > 0)
  if (work.length === 0 || busy.value) return
  busy.value = true
  error.value = null
  feedback.value = null
  const results: AssignmentResult[] = []
  try {
    for (const assignment of work) {
      results.push(...await api.assign(assignment.template.id, assignment.botIds))
    }
  }
  catch (err) {
    error.value = (err as ApiError).message
  }
  finally {
    if (results.length > 0) feedback.value = summarize(results)
    await load(true)
    busy.value = false
  }
}

function assignCell(bot: BotTemplateCoverage, template: PlatformTemplate): Promise<void> {
  return runAssignments([{ template, botIds: [bot.botId] }])
}

function assignMissingForBot(bot: BotTemplateCoverage): Promise<void> {
  return runAssignments(missingTemplates(bot).map(template => ({ template, botIds: [bot.botId] })))
}

async function onAssignFromModal(botIds: string[]): Promise<void> {
  const template = assigning.value
  if (!template) return
  await runAssignments([{ template, botIds }])
  assigning.value = null
}

function openCreate(): void {
  editing.value = null
  formOpen.value = true
}

function openEdit(template: PlatformTemplate): void {
  editing.value = template
  formOpen.value = true
}

async function onSaved(): Promise<void> {
  formOpen.value = false
  feedback.value = t('superadmin.templates.feedback.saved')
  await load(true)
}

const confirmTitle = computed(() => {
  const action = pending.value
  if (!action) return ''
  if (action.kind === 'assignAll') return t('superadmin.templates.confirm.assignAllTitle')
  if (action.kind === 'assignColumn') return t('superadmin.templates.confirm.assignColumnTitle', { name: action.template.name })
  if (action.kind === 'removeFromBot') return t('superadmin.templates.confirm.removeTitle')
  return t('superadmin.templates.confirm.deleteTitle')
})

const confirmMessage = computed(() => {
  const action = pending.value
  if (!action) return ''
  if (action.kind === 'assignAll') return t('superadmin.templates.confirm.assignAllMessage', { count: totalMissing.value })
  if (action.kind === 'assignColumn') {
    return t('superadmin.templates.confirm.assignColumnMessage', { count: missingBotIds(action.template).length })
  }
  if (action.kind === 'removeFromBot') {
    return t('superadmin.templates.confirm.removeMessage', { name: action.summary.name, bot: action.bot.botName })
  }
  return t('superadmin.templates.confirm.deleteMessage', { name: action.template.name })
})

const confirmIsDestructive = computed(() =>
  pending.value?.kind === 'removeFromBot' || pending.value?.kind === 'deleteCatalog',
)

async function runDestructive(work: () => Promise<void>, successMessage: string): Promise<void> {
  busy.value = true
  error.value = null
  feedback.value = null
  try {
    await work()
    feedback.value = successMessage
  }
  catch (err) {
    error.value = (err as ApiError).message
  }
  finally {
    await load(true)
    busy.value = false
  }
}

async function onConfirm(): Promise<void> {
  const action = pending.value
  pending.value = null
  if (!action) return
  if (action.kind === 'assignAll') {
    await runAssignments(templates.value.map(template => ({ template, botIds: missingBotIds(template) })))
    return
  }
  if (action.kind === 'assignColumn') {
    await runAssignments([{ template: action.template, botIds: missingBotIds(action.template) }])
    return
  }
  if (action.kind === 'removeFromBot') {
    await runDestructive(
      () => api.removeFromBot(action.bot.tenantId, action.bot.botId, action.summary.id),
      t('superadmin.templates.feedback.removed'),
    )
    return
  }
  await runDestructive(() => api.remove(action.template.id), t('superadmin.templates.feedback.deleted'))
}

function requestRemove(bot: BotTemplateCoverage, template: PlatformTemplate): void {
  const summary = ownedCopy(bot, template)
  if (summary) pending.value = { kind: 'removeFromBot', bot, summary }
}

await load()
</script>

<template>
  <div>
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <h1 class="text-2xl font-semibold tracking-tight text-slate-100">{{ $t('superadmin.templates.title') }}</h1>
        <p class="mt-1 max-w-2xl text-sm text-slate-200/85">{{ $t('superadmin.templates.subtitle') }}</p>
      </div>
      <button
        type="button"
        class="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        @click="openCreate"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true">
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
        {{ $t('superadmin.templates.newTemplate') }}
      </button>
    </header>

    <p class="mt-4 flex items-start gap-2 rounded-xl bg-slate-950/30 px-3 py-2 text-xs text-slate-200 ring-1 ring-white/15">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mt-0.5 size-3.5 shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="16" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12.01" y2="8" />
      </svg>
      {{ $t('superadmin.templates.metaNotice') }}
    </p>

    <p v-if="error" class="mt-3 rounded-md border border-danger-800 bg-danger-950 p-3 text-sm text-danger-300" role="alert">
      {{ error }}
    </p>
    <p v-if="feedback" class="mt-3 rounded-md border border-success-800 bg-success-950 p-3 text-sm text-success-300" role="status">
      {{ feedback }}
    </p>

    <SpinnerInline v-if="loading" class="mt-6" tone="dark" />

    <template v-else-if="coverage">
      <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-white/10 p-2 ring-1 ring-white/20 backdrop-blur-xl">
        <div class="inline-flex rounded-xl bg-slate-950/25 p-1 text-xs ring-1 ring-white/20" role="group" :aria-label="$t('superadmin.templates.viewLabel')">
          <button
            v-for="option in (['coverage', 'catalog'] as Tab[])"
            :key="option"
            type="button"
            class="rounded-lg px-3 py-1.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            :class="tab === option ? 'bg-white text-slate-900 shadow-sm' : 'text-white/85 hover:bg-white/15 hover:text-white'"
            :aria-pressed="tab === option"
            @click="tab = option"
          >
            {{ $t(`superadmin.templates.tabs.${option}`) }}
          </button>
        </div>

        <template v-if="tab === 'coverage'">
          <span class="hidden h-6 w-px bg-white/20 md:block" aria-hidden="true" />
          <select
            v-model="tenantFilter"
            class="rounded-xl bg-slate-950/25 px-2.5 py-2 text-xs font-medium text-white ring-1 ring-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white [color-scheme:dark]"
            :aria-label="$t('superadmin.templates.filters.tenant')"
          >
            <option value="">{{ $t('superadmin.templates.filters.allTenants') }}</option>
            <option v-for="tenant in tenants" :key="tenant.id" :value="tenant.id">{{ tenant.name }}</option>
          </select>
          <input
            v-model="search"
            type="search"
            class="w-44 rounded-xl bg-slate-950/25 px-2.5 py-2 text-xs font-medium text-white placeholder:text-white/60 ring-1 ring-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            :placeholder="$t('superadmin.templates.filters.search')"
            :aria-label="$t('superadmin.templates.filters.search')"
          >
          <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-white/90">
            <input v-model="onlyMissing" type="checkbox" class="size-4 rounded border-white/40 bg-transparent text-slate-900 focus:ring-white">
            {{ $t('superadmin.templates.filters.onlyMissing') }}
          </label>
          <button
            v-if="filtersActive"
            type="button"
            class="rounded-xl px-2.5 py-1.5 text-xs font-medium text-white/90 hover:bg-white/15 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            @click="clearFilters"
          >
            {{ $t('superadmin.dashboard.clearFilters') }}
          </button>
          <button
            type="button"
            class="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:bg-white/20 disabled:text-white/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            :disabled="busy || totalMissing === 0"
            @click="pending = { kind: 'assignAll' }"
          >
            {{ $t('superadmin.templates.assignAllMissing', { count: totalMissing }) }}
          </button>
        </template>
      </div>

      <div
        v-if="templates.length === 0"
        class="mt-4 rounded-2xl border border-dashed border-slate-700/60 bg-slate-900/40 p-12 text-center backdrop-blur-xl"
      >
        <h2 class="text-base font-medium text-slate-200">{{ $t('superadmin.templates.empty.title') }}</h2>
        <p class="mt-1 text-sm text-slate-400">{{ $t('superadmin.templates.empty.description') }}</p>
        <button
          type="button"
          class="mt-4 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 transition-colors"
          @click="openCreate"
        >
          {{ $t('superadmin.templates.newTemplate') }}
        </button>
      </div>

      <template v-else-if="tab === 'coverage'">
        <div
          v-if="visibleGroups.length === 0"
          class="mt-4 rounded-2xl border border-dashed border-slate-700/60 bg-slate-900/40 p-10 text-center backdrop-blur-xl"
        >
          <h2 class="text-base font-medium text-slate-200">{{ $t('superadmin.templates.noBots.title') }}</h2>
          <p class="mt-1 text-sm text-slate-400">{{ $t('superadmin.templates.noBots.description') }}</p>
        </div>

        <div v-else class="mt-4 overflow-x-auto rounded-2xl bg-slate-900/70 shadow-glass-lg ring-1 ring-slate-700/50 backdrop-blur-xl">
          <table class="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr class="bg-slate-950 text-slate-400">
                <th scope="col" class="sticky left-0 z-10 min-w-56 bg-slate-950 px-4 py-3 text-left font-medium">
                  {{ $t('superadmin.templates.columns.bot') }}
                </th>
                <th
                  v-for="template in templates"
                  :key="template.id"
                  scope="col"
                  class="min-w-40 px-3 py-3 text-left align-top font-medium"
                >
                  <span class="block font-mono text-xs text-slate-100">{{ template.name }}</span>
                  <span class="mt-0.5 block text-[11px] text-slate-500">
                    {{ template.language }} · {{ template.usage }}
                  </span>
                  <button
                    type="button"
                    class="mt-1.5 text-[11px] font-medium text-primary-300 hover:text-white disabled:text-slate-600 disabled:hover:text-slate-600 transition-colors"
                    :disabled="busy || missingBotIds(template).length === 0"
                    @click="pending = { kind: 'assignColumn', template }"
                  >
                    {{ $t('superadmin.templates.assignToAll') }}
                  </button>
                </th>
                <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('common.actions') }}</th>
              </tr>
            </thead>
            <tbody v-for="group in visibleGroups" :key="group.tenantId">
              <tr>
                <th
                  scope="colgroup"
                  :colspan="templates.length + 2"
                  class="border-t border-slate-800 bg-slate-950/60 px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  {{ group.tenantName }}
                </th>
              </tr>
              <tr v-for="bot in group.bots" :key="bot.botId">
                <th scope="row" class="sticky left-0 z-10 border-t border-slate-800 bg-slate-900 px-4 py-2.5 text-left font-normal">
                  <NuxtLink
                    :to="`/superadmin/companies/${bot.tenantId}/bots/${bot.botId}`"
                    class="font-medium text-slate-100 hover:text-white"
                  >
                    {{ bot.botName }}
                  </NuxtLink>
                  <span class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span v-if="!bot.isActive" class="rounded-full border border-amber-800 bg-amber-950 px-1.5 py-px font-medium text-amber-300">
                      {{ $t('superadmin.templates.botInactive') }}
                    </span>
                    <span v-if="ownTemplatesCount(bot) > 0" :title="$t('superadmin.templates.ownTemplatesHint')">
                      {{ $t('superadmin.templates.ownTemplates', { count: ownTemplatesCount(bot) }) }}
                    </span>
                  </span>
                </th>
                <td
                  v-for="template in templates"
                  :key="template.id"
                  class="border-t border-slate-800 px-3 py-2.5"
                >
                  <button
                    v-if="cellState(bot, template) === 'assigned'"
                    type="button"
                    class="group inline-flex items-center gap-1.5 rounded-full border border-success-800 bg-success-950 px-2 py-1 text-xs font-medium text-success-300 hover:border-danger-800 hover:bg-danger-950 hover:text-danger-300 focus-visible:border-danger-800 focus-visible:bg-danger-950 focus-visible:text-danger-300 focus-visible:outline-none disabled:opacity-60 transition-colors"
                    :disabled="busy"
                    :aria-label="$t('superadmin.templates.cell.removeAria', { name: template.name, bot: bot.botName })"
                    @click="requestRemove(bot, template)"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="size-3 group-hover:hidden group-focus-visible:hidden" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="hidden size-3 group-hover:block group-focus-visible:block" aria-hidden="true">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                    <span class="group-hover:hidden group-focus-visible:hidden">{{ $t('superadmin.templates.state.assigned') }}</span>
                    <span class="hidden group-hover:inline group-focus-visible:inline">{{ $t('superadmin.templates.cell.remove') }}</span>
                  </button>
                  <span
                    v-else-if="cellState(bot, template) === 'conflict'"
                    class="inline-flex items-center gap-1.5 rounded-full border border-amber-800 bg-amber-950 px-2 py-1 text-xs font-medium text-amber-300"
                    :title="$t('superadmin.templates.cell.conflictHint', { name: conflictingTemplate(bot, template)?.name ?? '' })"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3" aria-hidden="true">
                      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                    {{ $t('superadmin.templates.state.conflict') }}
                  </span>
                  <button
                    v-else
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-full border border-dashed border-slate-600 px-2 py-1 text-xs font-medium text-slate-300 hover:border-white hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60 transition-colors"
                    :disabled="busy"
                    :aria-label="$t('superadmin.templates.cell.assignAria', { name: template.name, bot: bot.botName })"
                    @click="assignCell(bot, template)"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="size-3" aria-hidden="true">
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                    {{ $t('superadmin.templates.cell.assign') }}
                  </button>
                </td>
                <td class="border-t border-slate-800 px-4 py-2.5 text-right">
                  <button
                    v-if="missingTemplates(bot).length > 0"
                    type="button"
                    class="whitespace-nowrap rounded-lg border border-slate-600 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-white hover:bg-white hover:text-slate-900 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    :disabled="busy"
                    @click="assignMissingForBot(bot)"
                  >
                    {{ $t('superadmin.templates.assignMissing', { count: missingTemplates(bot).length }) }}
                  </button>
                  <span v-else class="text-xs text-slate-500">{{ $t('superadmin.templates.complete') }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <div v-else class="mt-4 overflow-x-auto rounded-2xl bg-slate-900/70 shadow-glass-lg ring-1 ring-slate-700/50 backdrop-blur-xl">
        <table class="w-full text-sm">
          <thead class="bg-slate-950 text-slate-400">
            <tr>
              <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.templates.columns.template') }}</th>
              <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('admin.templates.form.category') }}</th>
              <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('admin.templates.form.usage') }}</th>
              <th scope="col" class="px-4 py-3 text-left font-medium">{{ $t('superadmin.templates.columns.assigned') }}</th>
              <th scope="col" class="px-4 py-3 text-right font-medium">{{ $t('common.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="template in templates" :key="template.id" class="border-t border-slate-800">
              <td class="px-4 py-3">
                <span class="font-mono text-sm font-medium text-slate-100">{{ template.name }}</span>
                <span class="ml-2 text-xs text-slate-500">{{ template.language }}</span>
                <p class="mt-1 max-w-xl truncate text-xs text-slate-400">{{ template.bodyPreview }}</p>
              </td>
              <td class="px-4 py-3 text-slate-300">{{ template.category }}</td>
              <td class="px-4 py-3 text-slate-300">
                {{ template.usage }}
                <span v-if="template.trigger" class="block text-xs text-slate-500">{{ template.trigger }}</span>
              </td>
              <td class="px-4 py-3 text-slate-300 tabular-nums">
                {{ $t('superadmin.templates.assignedOf', { assigned: assignedCount(template), total: bots.length }) }}
              </td>
              <td class="space-x-3 whitespace-nowrap px-4 py-3 text-right text-sm">
                <button type="button" class="text-brand-300 hover:text-white" @click="assigning = template">
                  {{ $t('superadmin.templates.assignToBots') }}
                </button>
                <button type="button" class="text-brand-300 hover:text-white" @click="openEdit(template)">
                  {{ $t('common.edit') }}
                </button>
                <button type="button" class="text-danger-300 hover:text-danger-200" @click="pending = { kind: 'deleteCatalog', template }">
                  {{ $t('common.delete') }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <PlatformTemplateFormModal
      :open="formOpen"
      :template="editing"
      @close="formOpen = false"
      @saved="onSaved"
    />

    <PlatformTemplateAssignModal
      :open="assigning !== null"
      :template="assigning"
      :bots="bots"
      :state-of="cellState"
      :busy="busy"
      @close="assigning = null"
      @assign="onAssignFromModal"
    />

    <ConfirmDialog
      :open="pending !== null"
      :title="confirmTitle"
      :message="confirmMessage"
      :tone="confirmIsDestructive ? 'danger' : 'default'"
      :confirm-label="confirmIsDestructive ? $t('common.delete') : $t('superadmin.templates.confirm.assign')"
      @cancel="pending = null"
      @confirm="onConfirm"
    />
  </div>
</template>
