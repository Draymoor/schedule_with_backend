import { computed, ref, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import { mutationOptions, useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { useConnectionStore } from './connection.ts'
import { useOrganizerMovesStore } from './organizer-moves.ts'
import { requestJson } from '../api.ts'

import type { LoginCredentials, SessionResponse } from '../types/session.ts'

export const useSessionStore = defineStore('session', () => {
  const client = useQueryClient()

  const connection = useConnectionStore()
  const { offline } = storeToRefs(connection)
  const { markOffline } = connection

  const sessionChecked = ref(false)

  const authMutationCount = useIsMutating({ mutationKey: ['session'] })
  const authPending = computed(() => authMutationCount.value > 0)
  let authAbortController: AbortController | undefined

  const session = useQuery({
    queryKey: ['session'],
    queryFn: async ({ signal }) => {
      const result = await requestJson<SessionResponse>('/session', { signal, onNetworkError: markOffline })
      signal.throwIfAborted()

      sessionChecked.value = true
      return result
    },
    enabled: computed(() => !offline.value && !authPending.value),
    retry: false,
    networkMode: 'always',
  })

  function login (signal: AbortSignal, credentials: LoginCredentials) {
    return requestJson<SessionResponse>('/login', {
      method: 'POST',
      signal,
      json: credentials,
      onNetworkError: markOffline,
    })
  }

  async function logout (signal: AbortSignal) {
    const organizer = session.data.value?.user
    const moves = useOrganizerMovesStore()
    const result = await requestJson<SessionResponse>('/logout', { method: 'POST', signal, onNetworkError: markOffline })

    if (organizer?.role === 'organizer' && !result.user) {
      moves.clear(organizer.id, 'review')
      moves.clear(organizer.id, 'events')
    }
    return result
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
        authAbortController = controller
        try {
          const result = await request(controller.signal, variables)
          controller.signal.throwIfAborted()
          return result
        } finally {
          if (authAbortController === controller) authAbortController = undefined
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
    authAbortController?.abort()

    client.cancelQueries({ queryKey: ['session'] })
    client.cancelQueries({ queryKey: ['bookings'] })
    client.removeQueries({ queryKey: ['schedule'] })

    client.setQueryData<SessionResponse>(['session'], { user: null })
  }, { immediate: true, flush: 'sync' })

  const user = computed(() => {
    if (offline.value || !sessionChecked.value) return null
    return session.data.value?.user ?? null
  })

  const loading = computed(() => {
    if (offline.value) return false
    if (session.isPending.value) return true
    return !sessionChecked.value && session.isFetching.value
  })

  const error = computed(() => offline.value ? null : session.error.value)
  const loginError = computed(() => offline.value ? null : loginMutation.error.value)
  const logoutError = computed(() => offline.value ? null : logoutMutation.error.value)

  return {
    sessionChecked,
    user,
    loading,
    error,
    refresh: session.refetch,
    pending: authPending,
    login: loginMutation.mutateAsync,
    loginError,
    resetLogin: loginMutation.reset,
    logout: logoutMutation.mutate,
    logoutError,
  }
})
