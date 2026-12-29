export type WhatsappTemplateCategory = 'UTILITY' | 'MARKETING' | 'AUTHENTICATION'
export type WhatsappTemplateStatus = 'ACTIVE' | 'PAUSED'
export type WhatsappTemplateUsage = 'MANUAL' | 'AUTOMATIC'
export type WhatsappTemplateTrigger =
  | 'APPOINTMENT_REMINDER'
  | 'APPOINTMENT_REMINDER_EARLY'
  | 'ADVISOR_APPOINTMENT_NOTIFICATION'
  | 'ADVISOR_APPOINTMENT_CANCELLATION'
  | 'ADVISOR_CASE_NOTIFICATION'

export const ADVISOR_TRIGGERS: readonly WhatsappTemplateTrigger[] = [
  'ADVISOR_APPOINTMENT_NOTIFICATION',
  'ADVISOR_APPOINTMENT_CANCELLATION',
  'ADVISOR_CASE_NOTIFICATION',
]

export function isAdvisorTrigger(
  trigger: WhatsappTemplateTrigger | null | undefined,
): boolean {
  return !!trigger && ADVISOR_TRIGGERS.includes(trigger)
}

export const DEFAULT_REMINDER_OFFSET_MINUTES = 120
export const DEFAULT_EARLY_REMINDER_OFFSET_MINUTES = 24 * 60

export function defaultReminderOffsetMinutes(
  trigger: WhatsappTemplateTrigger | null | undefined,
): number {
  return trigger === 'APPOINTMENT_REMINDER_EARLY'
    ? DEFAULT_EARLY_REMINDER_OFFSET_MINUTES
    : DEFAULT_REMINDER_OFFSET_MINUTES
}

export const REMINDER_VARIABLE_KEYS = [
  'attendeeName',
  'serviceName',
  'appointmentDay',
  'appointmentTime',
  'businessName',
] as const
export type ReminderVariableKey = typeof REMINDER_VARIABLE_KEYS[number]

export const ADVISOR_NOTIFICATION_VARIABLE_KEYS = [
  'customerName',
  'customerPhone',
  'customerEmail',
  'appointmentDay',
  'appointmentTime',
  'appointmentTopic',
  'businessName',
] as const
export type AdvisorNotificationVariableKey = typeof ADVISOR_NOTIFICATION_VARIABLE_KEYS[number]

export const ADVISOR_CASE_VARIABLE_KEYS = [
  'customerName',
  'customerPhone',
  'casePriority',
  'caseSummary',
  'businessName',
] as const
export type AdvisorCaseVariableKey = typeof ADVISOR_CASE_VARIABLE_KEYS[number]

export type TemplateVariableKey =
  | ReminderVariableKey
  | AdvisorNotificationVariableKey
  | AdvisorCaseVariableKey

export function variableKeysForTrigger(
  trigger: WhatsappTemplateTrigger | null | undefined,
): readonly TemplateVariableKey[] {
  if (trigger === 'ADVISOR_CASE_NOTIFICATION') return ADVISOR_CASE_VARIABLE_KEYS
  return isAdvisorTrigger(trigger)
    ? ADVISOR_NOTIFICATION_VARIABLE_KEYS
    : REMINDER_VARIABLE_KEYS
}

export interface TemplateAutomation {
  reminderOffsetMinutes?: number
  variableMapping?: Record<string, TemplateVariableKey>
}

export interface TemplateVariable {
  index: number
  label: string
  example?: string
}

export interface WhatsappTemplate {
  id: string
  botId: string
  name: string
  language: string
  category: WhatsappTemplateCategory
  bodyPreview: string
  variables: TemplateVariable[]
  status: WhatsappTemplateStatus
  usage: WhatsappTemplateUsage
  trigger: WhatsappTemplateTrigger | null
  automation: TemplateAutomation
  createdByUserId: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateTemplateInput {
  name: string
  language: string
  category?: WhatsappTemplateCategory
  bodyPreview: string
  variables?: TemplateVariable[]
  status?: WhatsappTemplateStatus
  usage?: WhatsappTemplateUsage
  trigger?: WhatsappTemplateTrigger | null
  automation?: TemplateAutomation
}

export type UpdateTemplateInput = Partial<CreateTemplateInput>

export interface TestSendTemplateInput {
  to: string
  variables?: string[]
  language?: string
}

export interface TestSendTemplateResponse {
  wamid: string
}

export interface ListTemplatesQuery {
  usage?: WhatsappTemplateUsage
  status?: WhatsappTemplateStatus
}
