export type UserRole = 'admin' | 'user' | 'organizer'

export interface User {
  id: string
  login: string
  name: string
  role: UserRole
}

export interface LoginCredentials {
  login: string
  password: string
}

export interface SessionResponse {
  user: User | null
}
