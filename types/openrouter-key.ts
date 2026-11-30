export interface OpenRouterKeyResponse {
  botId: string
  hasKey: boolean
  hashPreview: string | null
  budgetUsd: number | null
  usageUsd: number | null
  usagePercent: number | null
  provisionedAt: string | null
}

export interface ProvisionOpenRouterKeyInput {
  limitUsd?: number
}

export interface UpdateOpenRouterKeyBudgetInput {
  limitUsd: number | null
}

export interface BotBudgetUsage {
  botId: string
  botName: string
  botActive: boolean
  tenantId: string
  tenantName: string
  budgetUsd: number | null
  usageUsd: number | null
  usagePercent: number | null
  billingCycleStartsAt: string | null
  billingCycleEndsAt: string | null
}
