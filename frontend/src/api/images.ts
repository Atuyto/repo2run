import { apiClient } from './client'
import { DockerImage } from '../types'

export const imagesApi = {
  list: async (): Promise<DockerImage[]> => {
    const { data } = await apiClient.get<DockerImage[]>('/images')
    return data
  },

  pull: async (image: string): Promise<{ message: string }> => {
    const { data } = await apiClient.post('/images/pull', { image })
    return data
  },

  remove: async (id: string) => {
    await apiClient.delete(`/images/${id}`)
  },
}
