import { computed } from 'vue'
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import type { LoginCredentials, SessionResponse } from '../types/session.ts'

export class SessionError extends Error {
  status: number

  constructor (status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function requestSession (path: string, options?: RequestInit): Promise<SessionResponse> {
  const response = await fetch(`/api/${path}`, options).catch(() => {
    throw new Error('Не удалось связаться с сервером. Попробуйте ещё раз.')
  })
  if (!response.ok) {
    throw new SessionError(response.status, response.status === 401
      ? 'Неверный логин или пароль'
      : 'Не удалось выполнить запрос. Попробуйте ещё раз.')
  }
  return response.json()
}

export function useSession () {
  const client = useQueryClient()
  const changing = useIsMutating({ mutationKey: ['session'] })

  async function clearSchedule () {
    await client.cancelQueries({ queryKey: ['schedule'] })
    client.removeQueries({ queryKey: ['schedule'] })
  }

  const session = useQuery({
    queryKey: ['session'],
    queryFn: async ({ signal }) => {
      const result = await requestSession('session', { signal })
      const previous = client.getQueryData<SessionResponse>(['session'])
      if (previous?.user?.id !== result.user?.id) await clearSchedule()
      return result
    },
    enabled: computed(() => changing.value === 0),
    retry: false,
    networkMode: 'always',
  })

  const mutationOptions = {
    mutationKey: ['session'],
    networkMode: 'always' as const,
    onMutate: async () => {
      await Promise.all([
        client.cancelQueries({ queryKey: ['session'] }),
        client.cancelQueries({ queryKey: ['schedule'] }),
      ])
    },
    onSuccess: async (result: SessionResponse) => {
      await clearSchedule()
      client.setQueryData(['session'], result)
    },
  }

  const login = useMutation({
    ...mutationOptions,
    mutationFn: (credentials: LoginCredentials) => requestSession('login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    }),
  })

  const logout = useMutation({
    ...mutationOptions,
    mutationFn: () => requestSession('logout', { method: 'POST' }),
  })

  return {
    user: computed(() => session.data.value?.user ?? null),
    loading: session.isPending,
    error: session.error,
    refresh: session.refetch,
    ready: computed(() => session.isSuccess.value && !session.isFetching.value && changing.value === 0),
    pending: computed(() => changing.value > 0),
    login: login.mutateAsync,
    loginError: login.error,
    resetLogin: login.reset,
    logout: logout.mutate,
    logoutError: logout.error,
  }
}
