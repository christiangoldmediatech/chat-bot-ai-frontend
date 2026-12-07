import type { JourneyBoard, JourneyBoardQuery } from '~/types/journey'

export const JOURNEY_BOARD_PAGE_SIZE = 30
export const JOURNEY_BOARD_MAX_LIMIT = 200

export function useJourneyBoard(tenantId?: string) {
  const api = useApi()
  const path = tenantId
    ? `/superadmin/companies/${tenantId}/journey-board`
    : '/admin/journey-board'

  return {
    get: (query: JourneyBoardQuery): Promise<JourneyBoard> => {
      const params: Record<string, unknown> = { botId: query.botId }
      if (query.dateFrom) params.dateFrom = query.dateFrom
      if (query.dateTo) params.dateTo = query.dateTo
      if (query.limit) params.limit = query.limit
      return api.get<JourneyBoard>(path, { query: params })
    },
  }
}
