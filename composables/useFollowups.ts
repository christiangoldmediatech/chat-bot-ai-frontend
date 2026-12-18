import type { FollowupList, FollowupQuery } from '~/types/followup'

export const FOLLOWUPS_PAGE_SIZE = 20

export function useFollowups(tenantId?: string) {
  const api = useApi()
  const path = tenantId
    ? `/superadmin/companies/${tenantId}/conversation-followups`
    : '/conversation-followups'

  return {
    list: (query: FollowupQuery): Promise<FollowupList> => {
      const params: Record<string, unknown> = { botId: query.botId }
      if (query.status) params.status = query.status
      if (query.dateFrom) params.dateFrom = query.dateFrom
      if (query.dateTo) params.dateTo = query.dateTo
      if (query.page) params.page = query.page
      if (query.limit) params.limit = query.limit
      return api.get<FollowupList>(path, { query: params })
    },
  }
}
