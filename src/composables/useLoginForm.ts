import { computed, ref } from 'vue'
import { z } from 'zod'

import { SessionError, useSession } from './useSession.ts'

import type { LoginCredentials } from '../types/session.ts'

const loginSchema = z.object({
  login: z.string().trim().min(1, 'Введите логин'),
  password: z.string().min(1, 'Введите пароль'),
})

export function useLoginForm () {
  const session = useSession()
  const username = ref('')
  const password = ref('')
  const fieldErrors = ref<Partial<Record<keyof LoginCredentials, string>>>({})
  const credentialsInvalid = computed(() =>
    session.loginError.value instanceof SessionError && session.loginError.value.status === 401
  )

  function clearErrors () {
    session.resetLogin()
    fieldErrors.value = {}
  }

  async function submit (): Promise<boolean> {
    if (session.pending.value) return false

    clearErrors()
    const result = loginSchema.safeParse({ login: username.value, password: password.value })
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0] as keyof LoginCredentials
        fieldErrors.value[field] = issue.message
      }
      return false
    }

    try {
      await session.login(result.data)
      password.value = ''
      return true
    } catch {
      return false
    }
  }

  return {
    username,
    password,
    pending: session.pending,
    error: computed(() => session.loginError.value?.message ?? ''),
    fieldErrors,
    credentialsInvalid,
    clearErrors,
    submit,
  }
}
