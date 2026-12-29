import { ApiError, parseApiErrorDetail } from './errors'

export const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')
export const TOKEN_STORAGE_KEY = 'inventario_access_token'

type UnauthorizedHandler = () => void
let unauthorizedHandler: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token)
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

type QueryValue = string | number | boolean | null | undefined

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  params?: Record<string, QueryValue>
  body?: unknown
  formUrlEncoded?: Record<string, string>
  skipAuth?: boolean
  skipUnauthorizedRedirect?: boolean
}

function buildUrl(path: string, params?: Record<string, QueryValue>): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const raw = `${API_URL}${normalizedPath}`
  const url = /^https?:\/\//i.test(raw) ? new URL(raw) : new URL(raw, window.location.origin)
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value))
      }
    }
  }
  return url.toString()
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    params,
    body,
    formUrlEncoded,
    skipAuth = false,
    skipUnauthorizedRedirect = false,
    headers: customHeaders,
    ...rest
  } = options

  const headers = new Headers(customHeaders)
  if (!skipAuth) {
    const token = getStoredToken()
    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }
  }

  let fetchBody: BodyInit | undefined
  if (formUrlEncoded) {
    headers.set('Content-Type', 'application/x-www-form-urlencoded')
    fetchBody = new URLSearchParams(formUrlEncoded).toString()
  } else if (body !== undefined) {
    headers.set('Content-Type', 'application/json')
    fetchBody = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch(buildUrl(path, params), {
      ...rest,
      headers,
      body: fetchBody,
    })
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor. Verifica que el backend esté activo.')
  }

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  const data = isJson ? await response.json().catch(() => null) : await response.text().catch(() => null)

  if (!response.ok) {
    const detail = parseApiErrorDetail(response.status, data)
    if (response.status === 401 && !skipUnauthorizedRedirect && unauthorizedHandler) {
      unauthorizedHandler()
    }
    throw new ApiError(response.status, detail, data)
  }

  return data as T
}

export const api = {
  get: <T>(path: string, params?: Record<string, QueryValue>, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'GET', params }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T = void>(path: string, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),
  postForm: <T>(path: string, formUrlEncoded: Record<string, string>, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'POST', formUrlEncoded }),
}
