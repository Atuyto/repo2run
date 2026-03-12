import { apiClient } from './client'
import { User } from '../types'

export const usersApi = {
  list: async (): Promise<User[]> => {
    const { data } = await apiClient.get<User[]>('/users')
    return data
  },

  create: async (payload: { username: string; password: string; role: 'admin' | 'viewer' }): Promise<User> => {
    const { data } = await apiClient.post<User>('/users', payload)
    return data
  },

  updateRole: async (id: number, role: 'admin' | 'viewer'): Promise<User> => {
    const { data } = await apiClient.patch<User>(`/users/${id}`, { role })
    return data
  },

  updatePassword: async (id: number, password: string): Promise<User> => {
    const { data } = await apiClient.patch<User>(`/users/${id}`, { password })
    return data
  },

  remove: async (id: number) => {
    await apiClient.delete(`/users/${id}`)
  },
}
