import { apiClient } from './client'
import { StackTemplate, DeployStackPayload } from '../types'

export const stacksApi = {
  templates: async (): Promise<StackTemplate[]> => {
    const { data } = await apiClient.get<StackTemplate[]>('/stacks/templates')
    return data
  },

  deploy: async (payload: DeployStackPayload) => {
    const { data } = await apiClient.post('/stacks/deploy', payload)
    return data
  },
}
