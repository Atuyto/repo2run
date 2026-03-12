import { apiClient } from './client'
import { User } from '../types'

interface LoginResponse {
  token: string
  user: User
}

export async function apiLogin(username: string, password: string): Promise<LoginResponse> {
  const { data } = await apiClient.post<LoginResponse>('/auth/login', { username, password })
  return data
}
