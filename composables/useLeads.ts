import type {
  Lead,
  LeadDetail,
  LeadFilters,
  ListLeadsOptions,
  PaginatedLeads,
  UpdateLeadPayload,
} from '~/types/lead'

/**
 * Tenant-aware leads API.
 *
 * Without `tenantId` → owner / tenant admin (`/leads`).
 * With `tenantId` → superadmin per-company drill-down
 *   (`/superadmin/companies/:tenantId/leads`).
 */
export function useLeads(tenantId?: string) {
  const api = useApi()
  const base = tenantId
    ? `/superadmin/companies/${tenantId}/leads`
    : '/leads'

  function buildQuery(filters?: LeadFilters): Record<string, unknown> {
    const query: Record<string, unknown> = {}
    if (filters?.status) query.status = filters.status
    if (filters?.interest) query.interest = filters.interest
    if (filters?.botId) query.botId = filters.botId
    if (filters?.customerPhone) query.customerPhone = filters.customerPhone
    if (filters?.hasCrm !== undefined) query.hasCrm = filters.hasCrm
    if (filters?.dateFrom) query.dateFrom = filters.dateFrom
    if (filters?.dateTo) query.dateTo = filters.dateTo
    return query
  }

  return {
    /** Flat list used by the superadmin per-company page (no pagination). */
    list: (filters?: LeadFilters): Promise<Lead[]> => {
      const query = buildQuery(filters)
      return api.get<Lead[]>(
        base,
        Object.keys(query).length > 0 ? { query } : undefined,
      )
    },

    /** Paginated list — admin (tenant owner) UI. */
    listPaginated: (opts: ListLeadsOptions = {}): Promise<PaginatedLeads> => {
      const query = buildQuery(opts)
      if (opts.search) query.search = opts.search
      if (opts.page !== undefined) query.page = opts.page
      if (opts.pageSize !== undefined) query.pageSize = opts.pageSize
      return api.get<PaginatedLeads>(
        base,
        Object.keys(query).length > 0 ? { query } : undefined,
      )
    },

    /**
     * Funnel summary: counts by status across the filtered universe (not the
     * current page). Bug fix 2026-09-17: replaces the previous UI logic that
     * derived card counts from 4 separate paginated queries and skipped
     * CONTACTED / PROPOSAL_SENT / NEGOTIATION.
     */
    summary: (opts: Omit<ListLeadsOptions, 'status' | 'search' | 'page' | 'pageSize'> = {}): Promise<{
      total: number
      byStatus: Record<string, number>
      unknown: number
    }> => {
      const query = buildQuery({ ...opts, status: undefined })
      return api.get<{
        total: number
        byStatus: Record<string, number>
        unknown: number
      }>(`${base}/summary`, Object.keys(query).length > 0 ? { query } : undefined)
    },

    get: (id: string): Promise<LeadDetail> =>
      api.get<LeadDetail>(`${base}/${id}`),

    update: (id: string, payload: UpdateLeadPayload): Promise<Lead> =>
      api.patch<Lead>(`${base}/${id}`, payload),

    /**
     * Enqueue a manual CRM sync retry. Returns void — the backend responds
     * 202 Accepted; poll `get()` for the updated `crmSyncStatus`.
     */
    syncCrm: (id: string): Promise<void> =>
      api.post(`${base}/${id}/sync-crm`, {}),

    /**
     * Build the public URL for the CSV export endpoint. Returns a fully-
     * qualified URL the browser can use as `<a href>` — we deliberately
     * skip going through `useApi` here because file downloads need a
     * direct request the browser controls (so the Content-Disposition
     * header triggers the save dialog).
     */
    exportCsvUrl: (filters?: ListLeadsOptions): string => {
      const config = useRuntimeConfig()
      const apiBase = config.public.apiBaseUrl as string
      const query = new URLSearchParams()
      if (filters?.status) query.set('status', filters.status)
      if (filters?.interest) query.set('interest', filters.interest)
      if (filters?.botId) query.set('botId', filters.botId)
      if (filters?.customerPhone) query.set('customerPhone', filters.customerPhone)
      if (filters?.hasCrm !== undefined) query.set('hasCrm', String(filters.hasCrm))
      if (filters?.dateFrom) query.set('dateFrom', filters.dateFrom)
      if (filters?.dateTo) query.set('dateTo', filters.dateTo)
      const qs = query.toString()
      return `${apiBase}${base}/export${qs ? `?${qs}` : ''}`
    },

    /**
     * Trigger the CSV download programmatically. Uses fetch with the bearer
     * token (export endpoint is JWT-protected) and streams the response to
     * a Blob, then triggers an `<a download>` click.
     */
    downloadCsv: async (filters?: ListLeadsOptions): Promise<void> => {
      if (!import.meta.client) return
      const config = useRuntimeConfig()
      const apiBase = config.public.apiBaseUrl as string
      const query = new URLSearchParams()
      if (filters?.status) query.set('status', filters.status)
      if (filters?.interest) query.set('interest', filters.interest)
      if (filters?.botId) query.set('botId', filters.botId)
      if (filters?.customerPhone) query.set('customerPhone', filters.customerPhone)
      if (filters?.hasCrm !== undefined) query.set('hasCrm', String(filters.hasCrm))
      if (filters?.dateFrom) query.set('dateFrom', filters.dateFrom)
      if (filters?.dateTo) query.set('dateTo', filters.dateTo)
      const qs = query.toString()
      const url = `${apiBase}${base}/export${qs ? `?${qs}` : ''}`

      // Pick the right auth store based on whether this is a tenant or
      // superadmin call — useApi() does this automatically, but here we
      // need raw fetch to keep the response as a Blob.
      const token = tenantId
        ? useSuperadminAuthStore().token
        : useAuthStore().token
      const response = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      })
      if (!response.ok) {
        throw new Error(`Export failed: ${response.status}`)
      }
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(objectUrl)
    },

    /**
     * Trigger the CRM backfill — enqueues a sync job for every Lead that
     * is currently NOT_CONFIGURED (optionally filtered by bot). Returns
     * the number of jobs enqueued. Useful after connecting a CRM that
     * was inactive when leads were originally created.
     */
    backfillCrm: (botId?: string): Promise<{ enqueued: number }> =>
      api.post<{ enqueued: number }>(
        `${base}/backfill-crm${botId ? `?botId=${botId}` : ''}`,
        {},
      ),
  }
}
