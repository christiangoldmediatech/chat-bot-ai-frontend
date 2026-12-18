export type FollowupStatus = 'PENDING' | 'SENT' | 'SKIPPED'

export type FollowupStage = 'INTEREST_SHOWN' | 'SLOTS_OFFERED' | 'SUMMARY_SENT'

export const FOLLOWUP_SKIP_REASONS = [
  'DISABLED',
  'CONVERSATION_NOT_FOUND',
  'NOT_BOT_CONTROLLED',
  'BOT_UNAVAILABLE',
  'ALREADY_BOOKED',
  'BOOKED',
  'ALREADY_FOLLOWED_UP',
  'PENDING_CASE',
  'CUSTOMER_BLOCKED',
  'HAS_UPCOMING_APPOINTMENT',
  'NO_INTEREST_SHOWN',
  'NO_CUSTOMER_MESSAGE',
  'CUSTOMER_REPLIED',
  'WINDOW_CLOSED',
  'WINDOW_CLOSES_BEFORE_OPENING',
  'NOTHING_TO_FOLLOW_UP',
  'CONVERSATION_CHANGED',
] as const

export type FollowupSkipReason = typeof FOLLOWUP_SKIP_REASONS[number]

export interface Followup {
  id: string
  conversationId: string
  botId: string
  customerName: string | null
  customerPhone: string
  conversationStatus: 'BOT' | 'HUMAN' | 'CLOSED'
  stage: FollowupStage
  delayHours: 1 | 3
  status: FollowupStatus
  scheduledFor: string
  sentAt: string | null
  skipReason: string | null
  createdAt: string
  updatedAt: string
}

export type FollowupCounts = Record<FollowupStatus, number>

export interface FollowupList {
  items: Followup[]
  total: number
  page: number
  limit: number
  counts: FollowupCounts
}

export interface FollowupQuery {
  botId: string
  status?: FollowupStatus
  dateFrom?: string
  dateTo?: string
  page?: number
  limit?: number
}
