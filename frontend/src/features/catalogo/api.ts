import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import type {
  CategoriaCreate,
  CategoriaRead,
  CategoriaUpdate,
  ProductoCreate,
  ProductoRead,
  ProductoUpdate,
  ProveedorCreate,
  ProveedorRead,
  ProveedorUpdate,
  TipoSeguimiento,
  UbicacionCreate,
  UbicacionRead,
  UbicacionUpdate,
} from '@/shared/api/types'

export const catalogoKeys = {
  categorias: (activo?: boolean) => ['categorias', { activo }] as const,
  proveedores: (params?: { activo?: boolean; q?: string }) => ['proveedores', params ?? {}] as const,
  productos: (params?: {
    activo?: boolean
    q?: string
    categoria_id?: number
    tipo_seguimiento?: TipoSeguimiento
  }) => ['productos', params ?? {}] as const,
  ubicaciones: (params?: { activo?: boolean; tipo?: string; parent_id?: number }) =>
    ['ubicaciones', params ?? {}] as const,
}

// Categorías
export function useCategorias(activo?: boolean) {
  return useQuery({
    queryKey: catalogoKeys.categorias(activo),
    queryFn: () => api.get<CategoriaRead[]>('/categorias', { activo }),
  })
}

export function useCreateCategoria() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: CategoriaCreate) => api.post<CategoriaRead>('/categorias', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['categorias'] }),
  })
}

export function useUpdateCategoria() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: CategoriaUpdate }) =>
      api.patch<CategoriaRead>(`/categorias/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['categorias'] }),
  })
}

// Proveedores
export function useProveedores(params?: { activo?: boolean; q?: string }) {
  return useQuery({
    queryKey: catalogoKeys.proveedores(params),
    queryFn: () => api.get<ProveedorRead[]>('/proveedores', params),
  })
}

export function useCreateProveedor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: ProveedorCreate) => api.post<ProveedorRead>('/proveedores', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['proveedores'] }),
  })
}

export function useUpdateProveedor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: ProveedorUpdate }) =>
      api.patch<ProveedorRead>(`/proveedores/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['proveedores'] }),
  })
}

// Productos
export function useProductos(params?: {
  activo?: boolean
  q?: string
  categoria_id?: number
  tipo_seguimiento?: TipoSeguimiento
}) {
  return useQuery({
    queryKey: catalogoKeys.productos(params),
    queryFn: () => api.get<ProductoRead[]>('/productos', params),
  })
}

export function useProducto(id: number | undefined) {
  return useQuery({
    queryKey: ['productos', 'detail', id],
    queryFn: () => api.get<ProductoRead>(`/productos/${id}`),
    enabled: Boolean(id),
  })
}

export function useCreateProducto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: ProductoCreate) => api.post<ProductoRead>('/productos', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['productos'] }),
  })
}

export function useUpdateProducto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: ProductoUpdate }) =>
      api.patch<ProductoRead>(`/productos/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['productos'] })
      qc.invalidateQueries({ queryKey: ['stock'] })
    },
  })
}

// Ubicaciones
export function useUbicaciones(params?: { activo?: boolean; tipo?: string; parent_id?: number }) {
  return useQuery({
    queryKey: catalogoKeys.ubicaciones(params),
    queryFn: () => api.get<UbicacionRead[]>('/ubicaciones', params),
  })
}

export function useCreateUbicacion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: UbicacionCreate) => api.post<UbicacionRead>('/ubicaciones', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ubicaciones'] }),
  })
}

export function useUpdateUbicacion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UbicacionUpdate }) =>
      api.patch<UbicacionRead>(`/ubicaciones/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ubicaciones'] }),
  })
}
