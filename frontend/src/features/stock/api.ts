import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import type {
  AjusteRequest,
  ExistenciaRead,
  MovimientoRead,
  ProductoBajoMinimoRead,
  SalidaRequest,
  TipoMovimiento,
  TransferenciaRequest,
} from '@/shared/api/types'

export function useStock(params?: {
  producto_id?: number
  ubicacion_id?: number
  solo_con_stock?: boolean
}) {
  return useQuery({
    queryKey: ['stock', 'list', params ?? {}],
    queryFn: () => api.get<ExistenciaRead[]>('/stock', params),
  })
}

export function useStockBajoMinimo() {
  return useQuery({
    queryKey: ['stock', 'bajo-minimo'],
    queryFn: () => api.get<ProductoBajoMinimoRead[]>('/stock/bajo-minimo'),
  })
}

export function useKardex(
  productoId: number | undefined,
  params?: { tipo?: TipoMovimiento; desde?: string; hasta?: string },
) {
  return useQuery({
    queryKey: ['kardex', productoId, params ?? {}],
    queryFn: () => api.get<MovimientoRead[]>(`/productos/${productoId}/kardex`, params),
    enabled: Boolean(productoId),
  })
}

export function useTransferirStock() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: TransferenciaRequest) => api.post<MovimientoRead>('/stock/transferir', data),
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: ['stock'] })
      qc.invalidateQueries({ queryKey: ['kardex', vars.producto_id] })
    },
  })
}

export function useSalidaStock() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: SalidaRequest) => api.post<MovimientoRead>('/stock/salidas', data),
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: ['stock'] })
      qc.invalidateQueries({ queryKey: ['kardex', vars.producto_id] })
    },
  })
}

export function useAjusteStock() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: AjusteRequest) => api.post<MovimientoRead>('/stock/ajustes', data),
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: ['stock'] })
      qc.invalidateQueries({ queryKey: ['kardex', vars.producto_id] })
    },
  })
}
