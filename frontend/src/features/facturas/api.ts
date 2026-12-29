import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import type {
  EstadoFactura,
  FacturaCreate,
  FacturaDetalle,
  FacturaLineaCreate,
  FacturaLineaRead,
  FacturaLineaSerieRead,
  FacturaLineaUpdate,
  FacturaResumen,
  FacturaUpdate,
} from '@/shared/api/types'

export function useFacturas(params?: { estado?: EstadoFactura; proveedor_id?: number }) {
  return useQuery({
    queryKey: ['facturas', params ?? {}],
    queryFn: () => api.get<FacturaResumen[]>('/facturas', params),
  })
}

export function useFactura(id: number | undefined) {
  return useQuery({
    queryKey: ['facturas', 'detail', id],
    queryFn: () => api.get<FacturaDetalle>(`/facturas/${id}`),
    enabled: Boolean(id),
  })
}

export function useCreateFactura() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: FacturaCreate) => api.post<FacturaDetalle>('/facturas', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['facturas'] }),
  })
}

export function useUpdateFactura(facturaId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: FacturaUpdate) => api.patch<FacturaDetalle>(`/facturas/${facturaId}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['facturas'] })
    },
  })
}

export function useAddFacturaLinea(facturaId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: FacturaLineaCreate) =>
      api.post<FacturaLineaRead>(`/facturas/${facturaId}/lineas`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['facturas'] }),
  })
}

export function useUpdateFacturaLinea(facturaId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ lineaId, data }: { lineaId: number; data: FacturaLineaUpdate }) =>
      api.patch<FacturaLineaRead>(`/facturas/${facturaId}/lineas/${lineaId}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['facturas'] }),
  })
}

export function useDeleteFacturaLinea(facturaId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (lineaId: number) => api.delete(`/facturas/${facturaId}/lineas/${lineaId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['facturas'] }),
  })
}

export function useAddSeries(facturaId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ lineaId, numeros }: { lineaId: number; numeros: string[] }) =>
      api.post<FacturaLineaSerieRead[]>(`/facturas/${facturaId}/lineas/${lineaId}/series`, {
        numeros,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['facturas'] }),
  })
}

export function useDeleteSerie(facturaId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ lineaId, serieId }: { lineaId: number; serieId: number }) =>
      api.delete(`/facturas/${facturaId}/lineas/${lineaId}/series/${serieId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['facturas'] }),
  })
}

export function useCerrarFactura(facturaId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api.post<FacturaDetalle>(`/facturas/${facturaId}/cerrar`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['facturas'] })
      qc.invalidateQueries({ queryKey: ['stock'] })
      qc.invalidateQueries({ queryKey: ['unidades'] })
      qc.invalidateQueries({ queryKey: ['kardex'] })
    },
  })
}

export function useAnularFactura(facturaId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (motivo: string) =>
      api.post<FacturaDetalle>(`/facturas/${facturaId}/anular`, { motivo }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['facturas'] }),
  })
}
