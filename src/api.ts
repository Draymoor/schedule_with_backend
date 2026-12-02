interface JsonRequestOptions {
  signal?: AbortSignal
  method?: 'GET' | 'POST' | 'PATCH'
  json?: unknown
  onNetworkError?: () => void
}

export class ApiError extends Error {
  readonly status: number

  constructor (status: number) {
    super('Не удалось выполнить запрос. Попробуйте ещё раз.')
    this.status = status
  }
}

export async function requestJson<T> (path: string, options: JsonRequestOptions): Promise<T> {
  const { signal, method, json, onNetworkError } = options
  const body = JSON.stringify(json)
  const headers = body === undefined ? undefined : { 'Content-Type': 'application/json' }

  try {
    const response = await fetch(`/api${path}`, { method, signal, headers, body })
    if (!response.ok) throw new ApiError(response.status)

    return await response.json()
  } catch (error) {
    signal?.throwIfAborted()
    if (!(error instanceof TypeError)) throw error

    onNetworkError?.()
    throw new Error('Не удалось связаться с сервером. Попробуйте ещё раз.', { cause: error })
  }
}
