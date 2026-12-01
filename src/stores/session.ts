import { computed, ref, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import { mutationOptions, useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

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

  const sessionChecked = ref(false)
  const changing = useIsMutating({ mutationKey: ['session'] }) // кому это нужно?
  let authRequest: AbortController | undefined // зачем?

  async function requestSession (path: string, options?: RequestInit): Promise<SessionResponse> {
    const response = await fetch(`/api/${path}`, options).catch(error => {
      // упростить бы - нужно заняться вынесением API клиента
      if (options?.signal?.aborted) throw error
      markOffline()
      throw new Error('Не удалось связаться с сервером. Попробуйте ещё раз.')
    })

    if (!response.ok) {
      throw new SessionError(response.status, 'Не удалось выполнить запрос. Попробуйте ещё раз.')
    }
    return response.json()
  }

  const session = useQuery({
    queryKey: ['session'],
    queryFn: async ({ signal }) => {
      const result = await requestSession('session', { signal })
      signal.throwIfAborted()

      sessionChecked.value = true
      return result
    },
    enabled: computed(() => !offline.value && changing.value === 0),
    retry: false,
    networkMode: 'always',
  })

  function login (signal: AbortSignal, credentials: LoginCredentials) {
    return requestSession('login', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    })
  }

  function logout (signal: AbortSignal) {
    return requestSession('logout', { method: 'POST', signal })
  }

  function sessionMutationOptions<TVariables = void> (
    request: (signal: AbortSignal, variables: TVariables) => Promise<SessionResponse>
  ) {
    return mutationOptions({
      mutationKey: ['session'],
      networkMode: 'always',
      mutationFn: async (variables: TVariables) => {
        if (offline.value) throw new Error('Для входа и выхода нужно подключение к сети.')

        const controller = new AbortController()
        authRequest = controller
        try {
          const result = await request(controller.signal, variables)
          controller.signal.throwIfAborted()
          return result
        } finally {
          if (authRequest === controller) authRequest = undefined
        }
      },
      onMutate: async () => {
        await Promise.all([
          client.cancelQueries({ queryKey: ['session'] }),
          client.cancelQueries({ queryKey: ['bookings'] }),
        ])
      },
      onSuccess: (result) => {
        client.setQueryData(['session'], offline.value ? { user: null } : result)
      },
    })
  }

  const loginMutation = useMutation(sessionMutationOptions(login))
  const logoutMutation = useMutation(sessionMutationOptions(logout))

  watch(offline, disconnected => {
    if (!disconnected) {
      loginMutation.reset()
      logoutMutation.reset()
      return
    }

    sessionChecked.value = false
    authRequest?.abort()

    client.cancelQueries({ queryKey: ['session'] })
    client.cancelQueries({ queryKey: ['bookings'] })
    client.removeQueries({ queryKey: ['schedule'] })

    client.setQueryData<SessionResponse>(['session'], { user: null })
  }, { immediate: true, flush: 'sync' })

  // очень много computed со сложными тернарками
  return {
    sessionChecked,
    user: computed(() => !offline.value && sessionChecked.value ? session.data.value?.user ?? null : null),
    loading: computed(() => !offline.value && (session.isPending.value || (!sessionChecked.value && session.isFetching.value))),
    error: computed(() => offline.value ? null : session.error.value),
    refresh: session.refetch,
    pending: computed(() => changing.value > 0),
    login: loginMutation.mutateAsync,
    loginError: computed(() => offline.value ? null : loginMutation.error.value),
    resetLogin: loginMutation.reset,
    logout: logoutMutation.mutate,
    logoutError: computed(() => offline.value ? null : logoutMutation.error.value),
  }
})
