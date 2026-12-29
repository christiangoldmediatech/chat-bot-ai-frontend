export const AUTOMATIC_MESSAGE_TYPES = [
  'APPOINTMENT_REMINDER',
  'APPOINTMENT_REMINDER_EARLY',
  'ADVISOR_APPOINTMENT_NOTIFICATION',
  'ADVISOR_APPOINTMENT_CANCELLATION',
  'ADVISOR_CASE_NOTIFICATION',
  'CASE_FOLLOWUP',
  'BOOKING_FOLLOWUP',
] as const

export type AutomaticMessageType = typeof AUTOMATIC_MESSAGE_TYPES[number]

export type AutomaticMessageStatus = 'SENT' | 'FAILED'

export type AutomaticMessageRecipient = 'CUSTOMER' | 'ADVISOR'

export type AutomaticMessageChannel = 'TEMPLATE' | 'TEXT'

export interface AutomaticMessage {
  id: string
  type: AutomaticMessageType
  recipientType: AutomaticMessageRecipient
  recipientPhone: string
  recipientName: string | null
  channel: AutomaticMessageChannel
  templateName: string | null
  body: string
  status: AutomaticMessageStatus
  error: string | null
  conversationId: string | null
  calendarEventId: string | null
  caseId: string | null
  sentAt: string
}

export interface AutomaticMessageList {
  items: AutomaticMessage[]
  total: number
  page: number
  limit: number
  countsByType: Record<AutomaticMessageType, number>
}

export interface AutomaticMessageQuery {
  botId: string
  type?: AutomaticMessageType
  status?: AutomaticMessageStatus
  search?: string
  dateFrom?: string
  dateTo?: string
  page?: number
  limit?: number
}
