import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { z } from 'zod'

import { useSessionStore } from '../stores/session.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { ApiError } from '../api.ts'

import type { LoginCredentials } from '../types/session.ts'

const loginSchema = z.object({
  login: z.string().trim().min(1, 'Введите логин'),
  password: z.string().min(1, 'Введите пароль'),
})

export function useLoginForm () {
  const session = useSessionStore()
  const { pending, loginError } = storeToRefs(session)
  const { offline } = storeToRefs(useConnectionStore())

  if (!pending.value) session.resetLogin()

  const username = ref('')
  const password = ref('')

  const fieldErrors = ref<Partial<Record<keyof LoginCredentials, string>>>({})
  const credentialsInvalid = computed(() =>
    loginError.value instanceof ApiError && loginError.value.status === 401
  )
  const error = computed(() => {
    if (credentialsInvalid.value) return 'Неверный логин или пароль'
    return loginError.value?.message ?? ''
  })

  function clearErrors () {
    session.resetLogin()
    fieldErrors.value = {}
  }

  async function submit (): Promise<boolean> {
    if (pending.value || offline.value) return false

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
    pending,
    offline,
    disabled: computed(() => pending.value || offline.value),
    error,
    fieldErrors,
    credentialsInvalid,
    clearErrors,
    submit,
  }
}
