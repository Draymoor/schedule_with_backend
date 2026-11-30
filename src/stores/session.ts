import { computed, ref, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { useConnectionStore } from './connection.ts'

import type { LoginCredentials, SessionResponse } from '../types/session.ts'

export class SessionError extends Error {
  status: number

  constructor (status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const useSessionStore = defineStore('session', () => {
  const client = useQueryClient()
  const connection = useConnectionStore()
  const { offline } = storeToRefs(connection)
  const { markOffline } = connection
  const verified = ref(false)
  const changing = useIsMutating({ mutationKey: ['session'] })
  let authRequest: AbortController | undefined

  async function requestSession (path: string, options?: RequestInit): Promise<SessionResponse> {
    const response = await fetch(`/api/${path}`, options).catch(error => {
      if (options?.signal?.aborted) throw error
      markOffline()
      throw new Error('Не удалось связаться с сервером. Попробуйте ещё раз.')
    })
    if (!response.ok) {
      throw new SessionError(response.status, response.status === 401
        ? 'Неверный логин или пароль'
        : 'Не удалось выполнить запрос. Попробуйте ещё раз.')
    }
    return response.json()
  }

  async function clearSchedule () {
    await client.cancelQueries({ queryKey: ['schedule'] })
    client.removeQueries({ queryKey: ['schedule'] })
  }

  const session = useQuery({
    queryKey: ['session'],
    queryFn: async ({ signal }) => {
      const result = await requestSession('session', { signal })
      signal.throwIfAborted()
      const previous = client.getQueryData<SessionResponse>(['session'])
      if (previous?.user?.id !== result.user?.id) await clearSchedule()
      signal.throwIfAborted()
      verified.value = true
      return result
    },
    enabled: computed(() => !offline.value && changing.value === 0),
    retry: false,
    networkMode: 'always',
  })

  async function changeSession (path: 'login' | 'logout', credentials?: LoginCredentials) {
    if (offline.value) throw new Error('Для входа и выхода нужно подключение к сети.')
    const controller = new AbortController()
    authRequest = controller
    try {
      const result = await requestSession(path, {
        method: 'POST',
        signal: controller.signal,
        ...(credentials && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(credentials),
        }),
      })
      controller.signal.throwIfAborted()
      return result
    } finally {
      if (authRequest === controller) authRequest = undefined
    }
  }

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
      client.setQueryData(['session'], offline.value ? { user: null } : result)
    },
  }

  const login = useMutation({
    ...mutationOptions,
    mutationFn: (credentials: LoginCredentials) => changeSession('login', credentials),
  })

  const logout = useMutation({
    ...mutationOptions,
    mutationFn: () => changeSession('logout'),
  })

  watch(offline, disconnected => {
    if (!disconnected) {
      login.reset()
      logout.reset()
      return
    }
    verified.value = false
    authRequest?.abort()
    client.cancelQueries({ queryKey: ['session'] })
    client.removeQueries({ queryKey: ['schedule'] })
    client.setQueryData<SessionResponse>(['session'], { user: null })
  }, { immediate: true, flush: 'sync' })

  return {
    verified,
    user: computed(() => !offline.value && verified.value ? session.data.value?.user ?? null : null),
    loading: computed(() => !offline.value && (session.isPending.value || (!verified.value && session.isFetching.value))),
    error: computed(() => offline.value ? null : session.error.value),
    refresh: session.refetch,
    ready: computed(() => offline.value || (verified.value && session.isSuccess.value && !session.isFetching.value && changing.value === 0)),
    pending: computed(() => changing.value > 0),
    login: login.mutateAsync,
    loginError: computed(() => offline.value ? null : login.error.value),
    resetLogin: login.reset,
    logout: logout.mutate,
    logoutError: computed(() => offline.value ? null : logout.error.value),
  }
})
