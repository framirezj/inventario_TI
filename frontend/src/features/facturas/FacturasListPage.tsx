import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { Plus } from 'lucide-react'
import { useFacturas } from './api'
import { useProveedores } from '@/features/catalogo/api'
import { useAuth } from '@/features/auth/AuthContext'
import type { EstadoFactura, FacturaResumen } from '@/shared/api/types'
import { formatDate, formatMoney } from '@/shared/lib/format'
import { PageHeader } from '@/shared/components/PageHeader'
import { DataTable } from '@/shared/components/DataTable'
import { FacturaStatusBadge } from '@/shared/components/StatusBadge'
import { Button } from '@/shared/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'

export function FacturasListPage() {
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const [estado, setEstado] = useState<string>('all')
  const [proveedorId, setProveedorId] = useState<string>('all')

  const { data: proveedores = [] } = useProveedores()
  const { data: facturas = [], isLoading } = useFacturas({
    estado: estado === 'all' ? undefined : (estado as EstadoFactura),
    proveedor_id: proveedorId === 'all' ? undefined : Number(proveedorId),
  })

  const columns = useMemo<ColumnDef<FacturaResumen>[]>(
    () => [
      {
        accessorKey: 'numero_factura',
        header: 'Número',
        cell: ({ row }) => (
          <span className="font-mono font-medium">{row.original.numero_factura}</span>
        ),
      },
      { accessorKey: 'proveedor_nombre', header: 'Proveedor' },
      {
        accessorKey: 'fecha_factura',
        header: 'Fecha factura',
        cell: ({ row }) => formatDate(row.original.fecha_factura),
      },
      {
        accessorKey: 'fecha_recepcion',
        header: 'Recepción',
        cell: ({ row }) => formatDate(row.original.fecha_recepcion),
      },
      {
        accessorKey: 'estado',
        header: 'Estado',
        cell: ({ row }) => <FacturaStatusBadge estado={row.original.estado} />,
      },
      {
        accessorKey: 'total',
        header: 'Total',
        cell: ({ row }) => (
          <span className="font-medium tabular-nums">
            {formatMoney(row.original.total, row.original.moneda)}
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <div>
      <PageHeader
        title="Facturas"
        description="Compras con flujo abierto → cerrar (ingresa stock) o anular"
        actions={
          isAdmin && (
            <Button asChild size="sm">
              <Link to="/facturas/nueva">
                <Plus className="h-4 w-4" />
                Nueva factura
              </Link>
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        data={facturas}
        isLoading={isLoading}
        searchPlaceholder="Buscar factura o proveedor..."
        onRowClick={(f) => navigate(`/facturas/${f.id}`)}
        toolbar={
          <>
            <Select value={estado} onValueChange={setEstado}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los estados</SelectItem>
                <SelectItem value="abierta">Abierta</SelectItem>
                <SelectItem value="cerrada">Cerrada</SelectItem>
                <SelectItem value="anulada">Anulada</SelectItem>
              </SelectContent>
            </Select>

            <Select value={proveedorId} onValueChange={setProveedorId}>
              <SelectTrigger className="w-[190px]">
                <SelectValue placeholder="Proveedor" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los proveedores</SelectItem>
                {proveedores.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
      />
    </div>
  )
}
