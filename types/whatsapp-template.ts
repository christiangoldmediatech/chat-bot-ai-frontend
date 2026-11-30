export type WhatsappTemplateCategory = 'UTILITY' | 'MARKETING' | 'AUTHENTICATION'
export type WhatsappTemplateStatus = 'ACTIVE' | 'PAUSED'
export type WhatsappTemplateUsage = 'MANUAL' | 'AUTOMATIC'
export type WhatsappTemplateTrigger = 'APPOINTMENT_REMINDER' | 'ADVISOR_APPOINTMENT_NOTIFICATION'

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

export type TemplateVariableKey = ReminderVariableKey | AdvisorNotificationVariableKey

export function variableKeysForTrigger(
  trigger: WhatsappTemplateTrigger | null | undefined,
): readonly TemplateVariableKey[] {
  return trigger === 'ADVISOR_APPOINTMENT_NOTIFICATION'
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
