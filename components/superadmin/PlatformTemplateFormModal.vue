<script setup lang="ts">
import type { ApiError } from '~/types/api'
import type { CreatePlatformTemplateInput, PlatformTemplate } from '~/types/platform-template'
import type {
  TemplateAutomation,
  TemplateVariableKey,
  WhatsappTemplateCategory,
  WhatsappTemplateTrigger,
  WhatsappTemplateUsage,
} from '~/types/whatsapp-template'
import { defaultReminderOffsetMinutes, isAdvisorTrigger, variableKeysForTrigger } from '~/types/whatsapp-template'

const props = defineProps<{
  open: boolean
  template: PlatformTemplate | null
}>()

const emit = defineEmits<{
  close: []
  saved: []
}>()

const { t } = useI18n()
const api = usePlatformTemplates()

const DEFAULT_LANGUAGE = 'es_MX'
const DEFAULT_OFFSET_MINUTES = 120
const MIN_OFFSET_MINUTES = 15

const categoryOptions: WhatsappTemplateCategory[] = ['UTILITY', 'MARKETING', 'AUTHENTICATION']
const usageOptions: WhatsappTemplateUsage[] = ['MANUAL', 'AUTOMATIC']
const triggerOptions: WhatsappTemplateTrigger[] = [
  'APPOINTMENT_REMINDER',
  'APPOINTMENT_REMINDER_EARLY',
  'ADVISOR_APPOINTMENT_NOTIFICATION',
  'ADVISOR_APPOINTMENT_CANCELLATION',
  'ADVISOR_CASE_NOTIFICATION',
]

const form = reactive<CreatePlatformTemplateInput>({
  name: '',
  language: DEFAULT_LANGUAGE,
  category: 'UTILITY',
  bodyPreview: '',
  variables: [],
  usage: 'MANUAL',
  trigger: null,
  automation: { reminderOffsetMinutes: DEFAULT_OFFSET_MINUTES, variableMapping: {} },
})
const formError = ref<string | null>(null)
const saving = ref(false)

const reminderVariableKeys = computed(() => variableKeysForTrigger(form.trigger))
const showReminderOffset = computed(() => !isAdvisorTrigger(form.trigger))

function resetForm(row: PlatformTemplate | null): void {
  form.name = row?.name ?? ''
  form.language = row?.language ?? DEFAULT_LANGUAGE
  form.category = row?.category ?? 'UTILITY'
  form.bodyPreview = row?.bodyPreview ?? ''
  form.variables = row?.variables.map(v => ({ ...v })) ?? []
  form.usage = row?.usage ?? 'MANUAL'
  form.trigger = row?.trigger ?? null
  form.automation = {
    reminderOffsetMinutes: row?.automation?.reminderOffsetMinutes ?? defaultReminderOffsetMinutes(row?.trigger),
    variableMapping: { ...(row?.automation?.variableMapping ?? {}) },
  }
  formError.value = null
}

watch(() => props.open, (isOpen) => {
  if (isOpen) resetForm(props.template)
})

function ensureAutomation(): TemplateAutomation {
  if (!form.automation) form.automation = { reminderOffsetMinutes: defaultReminderOffsetMinutes(form.trigger), variableMapping: {} }
  if (!form.automation.variableMapping) form.automation.variableMapping = {}
  if (form.automation.reminderOffsetMinutes == null) form.automation.reminderOffsetMinutes = defaultReminderOffsetMinutes(form.trigger)
  return form.automation
}

function onTriggerChange(): void {
  const automation = ensureAutomation()
  automation.variableMapping = {}
  automation.reminderOffsetMinutes = defaultReminderOffsetMinutes(form.trigger)
}

function onUsageChange(): void {
  if (form.usage === 'AUTOMATIC') {
    if (!form.trigger) form.trigger = 'APPOINTMENT_REMINDER'
    ensureAutomation()
    form.category = 'UTILITY'
    return
  }
  form.trigger = null
  form.automation = { reminderOffsetMinutes: DEFAULT_OFFSET_MINUTES, variableMapping: {} }
}

function mappingValue(index: number): TemplateVariableKey | '' {
  return ensureAutomation().variableMapping?.[String(index)] ?? ''
}

function setMappingValue(index: number, value: string): void {
  const automation = ensureAutomation()
  const mapping: Record<string, TemplateVariableKey> = { ...(automation.variableMapping ?? {}) }
  const key = String(index)
  if (!value) {
    const { [key]: _removed, ...rest } = mapping
    automation.variableMapping = rest
    return
  }
  mapping[key] = value as TemplateVariableKey
  automation.variableMapping = mapping
}

function reminderOffsetHours(): number {
  const minutes = ensureAutomation().reminderOffsetMinutes ?? defaultReminderOffsetMinutes(form.trigger)
  return Math.round((minutes / 60) * 10) / 10
}

function setReminderOffsetHours(hours: number): void {
  ensureAutomation().reminderOffsetMinutes = Math.max(MIN_OFFSET_MINUTES, Math.round(hours * 60))
}

function isMappingValueUsedElsewhere(index: number, key: TemplateVariableKey): boolean {
  const mapping = form.automation?.variableMapping ?? {}
  if (mapping[String(index)] === key) return false
  return Object.values(mapping).includes(key)
}

function variablePlaceholder(index: number): string {
  return `{{${index}}}`
}

function addVariable(): void {
  if (!form.variables) form.variables = []
  form.variables.push({ index: form.variables.length + 1, label: '', example: '' })
}

function removeVariable(position: number): void {
  if (!form.variables) return
  form.variables.splice(position, 1)
  form.variables.forEach((variable, i) => {
    variable.index = i + 1
  })
}

function buildPayload(): CreatePlatformTemplateInput {
  const isAutomatic = form.usage === 'AUTOMATIC'
  return {
    name: form.name.trim(),
    language: form.language.trim(),
    category: form.category,
    bodyPreview: form.bodyPreview,
    variables: form.variables?.map(v => ({
      index: v.index,
      label: v.label.trim(),
      example: v.example?.trim() || undefined,
    })) ?? [],
    usage: form.usage,
    trigger: isAutomatic ? form.trigger : null,
    automation: isAutomatic
      ? {
          reminderOffsetMinutes: form.automation?.reminderOffsetMinutes ?? defaultReminderOffsetMinutes(form.trigger),
          variableMapping: { ...(form.automation?.variableMapping ?? {}) },
        }
      : { reminderOffsetMinutes: DEFAULT_OFFSET_MINUTES, variableMapping: {} },
  }
}

async function onSave(): Promise<void> {
  saving.value = true
  formError.value = null
  try {
    if (props.template) await api.update(props.template.id, buildPayload())
    else await api.create(buildPayload())
    emit('saved')
  }
  catch (err) {
    formError.value = (err as ApiError).message || t('admin.templates.errors.generic')
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <Modal
    :open="open"
    :title="template ? t('admin.templates.form.title.edit') : t('admin.templates.form.title.create')"
    :subtitle="t('superadmin.templates.form.subtitle')"
    size="lg"
    @close="emit('close')"
  >
    <form id="platform-template-form" class="space-y-4" @submit.prevent="onSave">
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('admin.templates.form.name') }}</span>
          <input
            v-model="form.name"
            required
            pattern="^[a-z0-9_]+$"
            class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
          >
          <span class="mt-1 block text-xs text-slate-500">{{ t('admin.templates.form.nameHint') }}</span>
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('admin.templates.form.language') }}</span>
          <input
            v-model="form.language"
            required
            class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
          >
          <span class="mt-1 block text-xs text-slate-500">{{ t('admin.templates.form.languageHint') }}</span>
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('admin.templates.form.category') }}</span>
          <select
            v-model="form.category"
            class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
          >
            <option v-for="c in categoryOptions" :key="c" :value="c">{{ t(`admin.templates.list.category.${c}`) }}</option>
          </select>
        </label>
        <label class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('admin.templates.form.usage') }}</span>
          <select
            v-model="form.usage"
            class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
            @change="onUsageChange"
          >
            <option v-for="u in usageOptions" :key="u" :value="u">{{ t(`admin.templates.list.usage.${u}`) }}</option>
          </select>
          <span class="mt-1 block text-xs text-slate-500">{{ t('admin.templates.form.usageHint') }}</span>
        </label>
        <label v-if="form.usage === 'AUTOMATIC'" class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('admin.templates.form.trigger') }}</span>
          <select
            v-model="form.trigger"
            class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
            @change="onTriggerChange"
          >
            <option v-for="tr in triggerOptions" :key="tr" :value="tr">{{ t(`admin.templates.list.trigger.${tr}`) }}</option>
          </select>
          <span class="mt-1 block text-xs text-slate-500">{{ t('admin.templates.form.triggerHint') }}</span>
        </label>
        <label v-if="form.usage === 'AUTOMATIC' && showReminderOffset" class="block text-sm">
          <span class="font-medium text-slate-800">{{ t('admin.templates.form.automationOffset') }}</span>
          <div class="mt-1 flex rounded-lg border border-slate-300 bg-white focus-within:border-slate-900 focus-within:ring-1 focus-within:ring-slate-900">
            <input
              type="number"
              min="0.25"
              step="0.25"
              placeholder="2"
              :value="reminderOffsetHours()"
              class="flex-1 rounded-l-lg bg-transparent px-3 py-2 text-sm text-slate-900 focus:outline-none"
              @input="(e) => setReminderOffsetHours(Number((e.target as HTMLInputElement).value))"
            >
            <span class="inline-flex items-center rounded-r-lg bg-slate-100 px-3 text-sm font-medium text-slate-600">{{ t('superadmin.templates.form.hours') }}</span>
          </div>
          <span class="mt-1 block text-xs text-slate-500">{{ t('admin.templates.form.automationOffsetHint') }}</span>
        </label>
      </div>
      <label class="block text-sm">
        <span class="font-medium text-slate-800">{{ t('admin.templates.form.bodyPreview') }}</span>
        <textarea
          v-model="form.bodyPreview"
          rows="4"
          required
          class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
        />
        <span class="mt-1 block text-xs text-slate-500">{{ t('admin.templates.form.bodyPreviewHint') }}</span>
      </label>

      <div class="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm font-medium text-slate-800">{{ t('admin.templates.form.variables') }}</p>
            <p class="text-xs text-slate-500">{{ t('admin.templates.form.variablesHint') }}</p>
          </div>
          <button
            type="button"
            class="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition"
            @click="addVariable"
          >
            {{ t('admin.templates.form.addVariable') }}
          </button>
        </div>
        <ul v-if="form.variables?.length" class="mt-3 space-y-2">
          <li
            v-for="(v, i) in form.variables"
            :key="i"
            class="grid grid-cols-12 gap-2 items-start"
          >
            <input
              v-model.number="v.index"
              type="number"
              min="1"
              class="col-span-2 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
              :aria-label="t('admin.templates.form.variableIndex')"
            >
            <input
              v-model="v.label"
              required
              :placeholder="t('admin.templates.form.variableLabel')"
              class="col-span-4 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
            >
            <input
              v-model="v.example"
              :placeholder="t('admin.templates.form.variableExample')"
              class="col-span-5 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
            >
            <button
              type="button"
              class="col-span-1 rounded-md border border-danger-200 bg-danger-50 px-2 py-1 text-xs text-danger-700 hover:bg-danger-100 transition"
              :aria-label="t('superadmin.templates.form.removeVariable')"
              @click="removeVariable(i)"
            >
              ×
            </button>
          </li>
        </ul>
      </div>

      <div v-if="form.usage === 'AUTOMATIC'" class="rounded-lg border border-primary-200 bg-primary-50/40 p-3">
        <p class="text-sm font-medium text-slate-800">{{ t('admin.templates.form.automationMapping') }}</p>
        <p class="text-xs text-slate-500">{{ t('admin.templates.form.automationMappingHint') }}</p>
        <ul v-if="form.variables?.length" class="mt-3 space-y-2">
          <li
            v-for="v in form.variables"
            :key="v.index"
            class="grid grid-cols-12 gap-2 items-center"
          >
            <code class="col-span-2 rounded bg-white px-2 py-1 text-xs font-semibold text-slate-800 ring-1 ring-slate-200">{{ variablePlaceholder(v.index) }}</code>
            <select
              :value="mappingValue(v.index)"
              class="col-span-10 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
              @change="(e) => setMappingValue(v.index, (e.target as HTMLSelectElement).value)"
            >
              <option value="">{{ t('admin.templates.form.automationFieldPlaceholder') }}</option>
              <option
                v-for="k in reminderVariableKeys"
                :key="k"
                :value="k"
                :disabled="isMappingValueUsedElsewhere(v.index, k)"
              >
                {{ t(`admin.templates.form.automationFields.${k}`) }}
              </option>
            </select>
          </li>
        </ul>
        <p v-else class="mt-2 text-xs text-slate-500 italic">{{ t('admin.templates.form.variablesHint') }}</p>
      </div>

      <div v-if="formError" class="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
        {{ formError }}
      </div>
    </form>

    <template #footer>
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 transition"
          @click="emit('close')"
        >
          {{ t('admin.templates.actions.cancel') }}
        </button>
        <button
          type="submit"
          form="platform-template-form"
          class="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 transition disabled:opacity-60"
          :disabled="saving"
        >
          {{ saving ? t('admin.templates.actions.saving') : t('admin.templates.actions.save') }}
        </button>
      </div>
    </template>
  </Modal>
</template>
