export type JourneyStage = 'STARTED' | 'CONSULTED' | 'BOOKED'

export type JourneyActivityType =
  | 'HOURS_ASKED'
  | 'SERVICES_ASKED'
  | 'PRICE_ASKED'
  | 'BOOKING_REQUESTED'
  | 'ADVISOR_REQUESTED'

export type JourneyAppointmentOutcome = 'PENDING' | 'ATTENDED' | 'NO_SHOW' | 'UNMARKED'

export interface JourneyAppointment {
  id?: string
  startTime: string
  topic: string | null
  outcome: JourneyAppointmentOutcome
}

export interface JourneyCard {
  id: string
  conversationId: string
  personName: string | null
  contactName: string | null
  customerPhone: string
  conversationStatus: 'BOT' | 'HUMAN' | 'CLOSED'
  returning: boolean
  lastActivityAt: string
  lastMessageAt: string | null
  activities: JourneyActivityType[]
  appointment: JourneyAppointment | null
}

export interface JourneyColumn {
  stage: JourneyStage
  total: number
  cards: JourneyCard[]
}

export interface JourneyBoard {
  columns: JourneyColumn[]
}

export interface JourneyBoardQuery {
  botId: string
  dateFrom?: string
  dateTo?: string
  limit?: number
}
