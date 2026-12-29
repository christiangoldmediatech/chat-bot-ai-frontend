import type { AutomaticMessageList, AutomaticMessageQuery } from '~/types/automatic-message'

export const AUTOMATIC_MESSAGES_PAGE_SIZE = 20

export function useAutomaticMessages(tenantId?: string) {
  const api = useApi()
  const path = tenantId
    ? `/superadmin/companies/${tenantId}/automatic-messages`
    : '/automatic-messages'

  return {
    list: (query: AutomaticMessageQuery): Promise<AutomaticMessageList> => {
      const params: Record<string, unknown> = { botId: query.botId }
      if (query.type) params.type = query.type
      if (query.status) params.status = query.status
      if (query.search) params.search = query.search
      if (query.dateFrom) params.dateFrom = query.dateFrom
      if (query.dateTo) params.dateTo = query.dateTo
      if (query.page) params.page = query.page
      if (query.limit) params.limit = query.limit
      return api.get<AutomaticMessageList>(path, { query: params })
    },
  }
}
