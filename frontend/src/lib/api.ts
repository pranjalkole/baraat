import { clearAuth, getToken } from './auth'

export class ApiClientError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true
  }
  if (err instanceof ApiClientError) {
    return false
  }
  return err instanceof TypeError
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean; skipAuthRedirect?: boolean } = {},
): Promise<T> {
  const { skipAuth, skipAuthRedirect, headers, ...rest } = options
  const token = getToken()

  const reqHeaders = new Headers(headers)
  if (rest.body && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json')
  }
  if (!skipAuth && token) {
    reqHeaders.set('Authorization', `Bearer ${token}`)
  }

  const res = await fetch(`/api${path}`, {
    ...rest,
    headers: reqHeaders,
  })

  if (res.status === 401 && !skipAuth) {
    if (!skipAuthRedirect) {
      clearAuth()
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    throw new ApiClientError('Session expired. Please sign in again.', 401)
  }

  if (res.status === 204) {
    return undefined as T
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiClientError(data.error || `Request failed (${res.status})`, res.status)
  }
  return data as T
}
