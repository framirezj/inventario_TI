export class ApiError extends Error {
  status: number
  detail: string
  raw: unknown

  constructor(status: number, detail: string, raw?: unknown) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
    this.raw = raw
  }
}

interface PydanticErrorItem {
  loc?: (string | number)[]
  msg?: string
  type?: string
}

export function parseApiErrorDetail(status: number, body: unknown): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail
    if (typeof detail === 'string' && detail.trim().length > 0) {
      return detail
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const messages = detail.map((item: PydanticErrorItem) => {
        const field = item.loc
          ? item.loc
              .filter((p) => p !== 'body' && p !== 'query' && p !== 'path')
              .join('.')
          : ''
        return field ? `${field}: ${item.msg ?? 'Valor inválido'}` : (item.msg ?? 'Valor inválido')
      })
      return messages.join(' · ')
    }
  }

  switch (status) {
    case 400:
      return 'Solicitud inválida. Revisa los datos enviados.'
    case 401:
      return 'Sesión expirada o credenciales incorrectas.'
    case 403:
      return 'No tienes permisos para realizar esta acción.'
    case 404:
      return 'El recurso solicitado no existe.'
    case 409:
      return 'Conflicto con el estado actual de los datos.'
    case 422:
      return 'Error de validación en los campos enviados.'
    default:
      return `Error del servidor (${status}).`
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.detail
  if (error instanceof Error) return error.message
  return 'Ocurrió un error inesperado.'
}
