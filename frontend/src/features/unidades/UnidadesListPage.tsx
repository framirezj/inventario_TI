import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { useUnidades } from './api'
import { useProductos, useUbicaciones } from '@/features/catalogo/api'
import type { EstadoUnidad, UnidadRead } from '@/shared/api/types'
import { formatDate } from '@/shared/lib/format'
import { PageHeader } from '@/shared/components/PageHeader'
import { DataTable } from '@/shared/components/DataTable'
import { UnidadStatusBadge } from '@/shared/components/StatusBadge'
import { UbicacionSelect } from '@/shared/components/UbicacionSelect'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'

export function UnidadesListPage() {
  const navigate = useNavigate()
  const [estado, setEstado] = useState('all')
  const [ubicacionId, setUbicacionId] = useState('all')
  const [productoId, setProductoId] = useState('all')

  const { data: productos = [] } = useProductos({ tipo_seguimiento: 'serializado' })
  const { data: ubicaciones = [] } = useUbicaciones()
  const { data: unidades = [], isLoading } = useUnidades({
    estado: estado === 'all' ? undefined : (estado as EstadoUnidad),
    ubicacion_id: ubicacionId === 'all' ? undefined : Number(ubicacionId),
    producto_id: productoId === 'all' ? undefined : Number(productoId),
  })

  const columns = useMemo<ColumnDef<UnidadRead>[]>(
    () => [
      {
        accessorKey: 'numero_serie',
        header: 'N° Serie',
        cell: ({ row }) => <span className="font-mono font-medium text-xs">{row.original.numero_serie}</span>,
      },
      {
        accessorKey: 'codigo_activo',
        header: 'Cód. activo',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.codigo_activo || '—'}</span>,
      },
      { accessorKey: 'producto_nombre', header: 'Equipo' },
      {
        accessorKey: 'estado',
        header: 'Estado',
        cell: ({ row }) => <UnidadStatusBadge estado={row.original.estado} />,
      },
      {
        accessorKey: 'ubicacion_actual_nombre',
        header: 'Ubicación',
        cell: ({ row }) => row.original.ubicacion_actual_nombre || '—',
      },
      {
        accessorKey: 'asignado_a',
        header: 'Asignado a',
        cell: ({ row }) => row.original.asignado_a || '—',
      },
      {
        accessorKey: 'fecha_ingreso',
        header: 'Ingreso',
        cell: ({ row }) => formatDate(row.original.fecha_ingreso),
      },
    ],
    [],
  )

  return (
    <div>
      <PageHeader
        title="Unidades (equipos serializados)"
        description="Seguimiento individual por número de serie, estado y responsable"
      />

      <DataTable
        columns={columns}
        data={unidades}
        isLoading={isLoading}
        searchPlaceholder="Buscar por serie, código o responsable..."
        onRowClick={(u) => navigate(`/unidades/${u.id}`)}
        toolbar={
          <>
            <Select value={estado} onValueChange={setEstado}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los estados</SelectItem>
                <SelectItem value="en_bodega">En bodega</SelectItem>
                <SelectItem value="asignado">Asignado</SelectItem>
                <SelectItem value="en_reparo">En reparo</SelectItem>
                <SelectItem value="dado_de_baja">Dado de baja</SelectItem>
                <SelectItem value="perdido">Perdido</SelectItem>
              </SelectContent>
            </Select>

            <Select value={productoId} onValueChange={setProductoId}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Producto" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los equipos</SelectItem>
                {productos.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="w-[190px]">
              <UbicacionSelect
                ubicaciones={ubicaciones}
                value={ubicacionId}
                onValueChange={setUbicacionId}
                includeAllOption
                onlyActive={false}
              />
            </div>
          </>
        }
      />
    </div>
  )
}
