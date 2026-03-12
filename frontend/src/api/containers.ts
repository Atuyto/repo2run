import { apiClient } from './client'
import { DockerContainer, ContainerTemplate, CreateContainerPayload } from '../types'

export const containersApi = {
  list: async (): Promise<DockerContainer[]> => {
    const { data } = await apiClient.get<DockerContainer[]>('/containers')
    return data
  },

  inspect: async (id: string) => {
    const { data } = await apiClient.get(`/containers/${id}`)
    return data
  },

  logs: async (id: string, tail = 200): Promise<string[]> => {
    const { data } = await apiClient.get<{ logs: string[] }>(`/containers/${id}/logs`, {
      params: { tail },
    })
    return data.logs
  },

  create: async (payload: CreateContainerPayload) => {
    const { data } = await apiClient.post('/containers', payload)
    return data
  },

  start: async (id: string) => {
    await apiClient.post(`/containers/${id}/start`)
  },

  stop: async (id: string) => {
    await apiClient.post(`/containers/${id}/stop`)
  },

  restart: async (id: string) => {
    await apiClient.post(`/containers/${id}/restart`)
  },

  remove: async (id: string) => {
    await apiClient.delete(`/containers/${id}`)
  },

  templates: async (): Promise<ContainerTemplate[]> => {
    const { data } = await apiClient.get<ContainerTemplate[]>('/containers/templates')
    return data
  },
}
