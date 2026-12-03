import type {
  AssignmentResult,
  CreatePlatformTemplateInput,
  ImportResult,
  PlatformTemplate,
  TemplateCoverage,
  UpdatePlatformTemplateInput,
} from '~/types/platform-template'
import { MAX_BOTS_PER_ASSIGNMENT } from '~/types/platform-template'

const BASE = '/superadmin/templates'

export function usePlatformTemplates() {
  const api = useApi()

  async function assign(id: string, botIds: string[]): Promise<AssignmentResult[]> {
    const results: AssignmentResult[] = []
    for (let start = 0; start < botIds.length; start += MAX_BOTS_PER_ASSIGNMENT) {
      const chunk = botIds.slice(start, start + MAX_BOTS_PER_ASSIGNMENT)
      results.push(...await api.post<AssignmentResult[]>(`${BASE}/${id}/assign`, { botIds: chunk }))
    }
    return results
  }

  return {
    coverage: (): Promise<TemplateCoverage> => api.get<TemplateCoverage>(`${BASE}/coverage`),
    create: (input: CreatePlatformTemplateInput): Promise<PlatformTemplate> =>
      api.post<PlatformTemplate>(BASE, input),
    update: (id: string, input: UpdatePlatformTemplateInput): Promise<PlatformTemplate> =>
      api.patch<PlatformTemplate>(`${BASE}/${id}`, input),
    remove: (id: string): Promise<void> => api.delete(`${BASE}/${id}`),
    assign,
    importFromBot: (botId: string, templateIds?: string[]): Promise<ImportResult[]> =>
      api.post<ImportResult[]>(`${BASE}/import`, templateIds ? { botId, templateIds } : { botId }),
    removeFromBot: (tenantId: string, botId: string, templateId: string): Promise<void> =>
      api.delete(`/superadmin/companies/${tenantId}/bots/${botId}/templates/${templateId}`),
  }
}
