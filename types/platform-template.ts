import type {
  CreateTemplateInput,
  TemplateAutomation,
  TemplateVariable,
  WhatsappTemplateCategory,
  WhatsappTemplateStatus,
  WhatsappTemplateTrigger,
  WhatsappTemplateUsage,
} from '~/types/whatsapp-template'

export interface PlatformTemplate {
  id: string
  name: string
  language: string
  category: WhatsappTemplateCategory
  bodyPreview: string
  variables: TemplateVariable[]
  usage: WhatsappTemplateUsage
  trigger: WhatsappTemplateTrigger | null
  automation: TemplateAutomation
  createdAt: string
  updatedAt: string
}

export type CreatePlatformTemplateInput = Omit<CreateTemplateInput, 'status'>
export type UpdatePlatformTemplateInput = Partial<CreatePlatformTemplateInput>

export type AssignmentOutcome =
  | 'ASSIGNED'
  | 'ALREADY_ASSIGNED'
  | 'TRIGGER_CONFLICT'
  | 'BOT_NOT_FOUND'

export interface AssignmentResult {
  botId: string
  outcome: AssignmentOutcome
  templateId?: string
  conflictingTemplateName?: string
}

export type ImportOutcome = 'IMPORTED' | 'ALREADY_IN_CATALOG'

export interface ImportResult {
  name: string
  language: string
  outcome: ImportOutcome
}

export interface BotTemplateSummary {
  id: string
  name: string
  language: string
  status: WhatsappTemplateStatus
  usage: WhatsappTemplateUsage
  trigger: WhatsappTemplateTrigger | null
}

export interface BotTemplateCoverage {
  botId: string
  botName: string
  isActive: boolean
  tenantId: string
  tenantName: string
  templates: BotTemplateSummary[]
}

export interface TemplateCoverage {
  templates: PlatformTemplate[]
  bots: BotTemplateCoverage[]
}

export const MAX_BOTS_PER_ASSIGNMENT = 200
