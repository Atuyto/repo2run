import { apiClient } from './client'
import { DockerNetwork } from '../types'

export const networksApi = {
  list: async (): Promise<DockerNetwork[]> => {
    const { data } = await apiClient.get<DockerNetwork[]>('/networks')
    return data
  },

  create: async (name: string): Promise<DockerNetwork> => {
    const { data } = await apiClient.post<DockerNetwork>('/networks', { name })
    return data
  },
}
