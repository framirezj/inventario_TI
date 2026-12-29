import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import type {
  AsignarRequest,
  DevolverRequest,
  EstadoUnidad,
  MotivoRequest,
  MovimientoRead,
  ReactivarRequest,
  RepararRequest,
  UnidadRead,
  UnidadUpdate,
} from '@/shared/api/types'

export function useUnidades(params?: {
  estado?: EstadoUnidad
  ubicacion_id?: number
  producto_id?: number
  q?: string
}) {
  return useQuery({
    queryKey: ['unidades', params ?? {}],
    queryFn: () => api.get<UnidadRead[]>('/unidades', params),
  })
}

export function useUnidad(id: number | undefined) {
  return useQuery({
    queryKey: ['unidades', 'detail', id],
    queryFn: () => api.get<UnidadRead>(`/unidades/${id}`),
    enabled: Boolean(id),
  })
}

export function useUnidadHistorial(id: number | undefined) {
  return useQuery({
    queryKey: ['unidades', 'historial', id],
    queryFn: () => api.get<MovimientoRead[]>(`/unidades/${id}/historial`),
    enabled: Boolean(id),
  })
}

export function useUpdateUnidad(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: UnidadUpdate) => api.patch<UnidadRead>(`/unidades/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['unidades'] }),
  })
}

function useUnidadTransition<TPayload>(id: number, action: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: TPayload) => api.post<UnidadRead>(`/unidades/${id}/${action}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['unidades'] })
      qc.invalidateQueries({ queryKey: ['stock'] })
      qc.invalidateQueries({ queryKey: ['kardex'] })
    },
  })
}

export const useAsignarUnidad = (id: number) => useUnidadTransition<AsignarRequest>(id, 'asignar')
export const useDevolverUnidad = (id: number) => useUnidadTransition<DevolverRequest>(id, 'devolver')
export const useRepararUnidad = (id: number) => useUnidadTransition<RepararRequest>(id, 'reparar')
export const useBajaUnidad = (id: number) => useUnidadTransition<MotivoRequest>(id, 'baja')
export const usePerdidaUnidad = (id: number) => useUnidadTransition<MotivoRequest>(id, 'perdida')
export const useReactivarUnidad = (id: number) => useUnidadTransition<ReactivarRequest>(id, 'reactivar')
