import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { ArrowLeft } from 'lucide-react'
import { useKardex } from './api'
import { useProducto } from '@/features/catalogo/api'
import type { MovimientoRead, TipoMovimiento } from '@/shared/api/types'
import { formatDateTime } from '@/shared/lib/format'
import { PageHeader } from '@/shared/components/PageHeader'
import { DataTable } from '@/shared/components/DataTable'
import { MovimientoBadge } from '@/shared/components/StatusBadge'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'

export function KardexPage() {
  const { id } = useParams()
  const productoId = Number(id)

  const [tipo, setTipo] = useState('all')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')

  const { data: producto } = useProducto(productoId)
  const { data: movimientos = [], isLoading } = useKardex(productoId, {
    tipo: tipo === 'all' ? undefined : (tipo as TipoMovimiento),
    desde: desde || undefined,
    hasta: hasta || undefined,
  })

  const columns = useMemo<ColumnDef<MovimientoRead>[]>(
    () => [
      {
        accessorKey: 'fecha',
        header: 'Fecha',
        cell: ({ row }) => <span className="whitespace-nowrap">{formatDateTime(row.original.fecha)}</span>,
      },
      {
        accessorKey: 'tipo',
        header: 'Tipo',
        cell: ({ row }) => <MovimientoBadge tipo={row.original.tipo} />,
      },
      {
        accessorKey: 'cantidad',
        header: 'Cant.',
        cell: ({ row }) => <span className="font-semibold tabular-nums">{row.original.cantidad}</span>,
      },
      {
        accessorKey: 'unidad_numero_serie',
        header: 'Serie',
        cell: ({ row }) =>
          row.original.unidad_numero_serie ? (
            <Link
              to={`/unidades/${row.original.unidad_id}`}
              className="font-mono text-xs text-primary hover:underline"
            >
              {row.original.unidad_numero_serie}
            </Link>
          ) : (
            '—'
          ),
      },
      {
        id: 'ruta',
        header: 'Origen → Destino',
        cell: ({ row }) => (
          <span className="text-xs">
            {row.original.ubicacion_origen_nombre ?? '—'} → {row.original.ubicacion_destino_nombre ?? '—'}
          </span>
        ),
      },
      {
        accessorKey: 'factura_numero',
        header: 'Factura',
        cell: ({ row }) =>
          row.original.factura_id ? (
            <Link
              to={`/facturas/${row.original.factura_id}`}
              className="font-mono text-xs text-primary hover:underline"
            >
              {row.original.factura_numero}
            </Link>
          ) : (
            '—'
          ),
      },
      {
        accessorKey: 'asignado_a',
        header: 'Responsable',
        cell: ({ row }) => row.original.asignado_a || '—',
      },
      {
        accessorKey: 'motivo',
        header: 'Motivo',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">{row.original.motivo || '—'}</span>
        ),
      },
      { accessorKey: 'usuario_username', header: 'Usuario' },
    ],
    [],
  )

  return (
    <div>
      <PageHeader
        title={`Kardex: ${producto?.nombre ?? `Producto #${productoId}`}`}
        description={producto ? `SKU: ${producto.sku} · Historial inmutable de movimientos` : 'Historial inmutable de movimientos'}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/stock">
              <ArrowLeft className="h-4 w-4" />
              Volver a stock
            </Link>
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={movimientos}
        isLoading={isLoading}
        searchPlaceholder="Buscar en movimientos..."
        emptyMessage="No hay movimientos para los filtros seleccionados."
        toolbar={
          <>
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los tipos</SelectItem>
                <SelectItem value="entrada">Entrada</SelectItem>
                <SelectItem value="salida">Salida</SelectItem>
                <SelectItem value="transferencia">Transferencia</SelectItem>
                <SelectItem value="ajuste">Ajuste</SelectItem>
                <SelectItem value="carga_inicial">Carga inicial</SelectItem>
              </SelectContent>
            </Select>
            <Input
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              className="w-[150px]"
              aria-label="Desde"
            />
            <Input
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              className="w-[150px]"
              aria-label="Hasta"
            />
          </>
        }
      />
    </div>
  )
}
