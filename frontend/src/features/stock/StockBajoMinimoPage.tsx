import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { History } from 'lucide-react'
import { useStockBajoMinimo } from './api'
import type { ProductoBajoMinimoRead } from '@/shared/api/types'
import { PageHeader } from '@/shared/components/PageHeader'
import { DataTable } from '@/shared/components/DataTable'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'

export function StockBajoMinimoPage() {
  const { data = [], isLoading } = useStockBajoMinimo()

  const columns = useMemo<ColumnDef<ProductoBajoMinimoRead>[]>(
    () => [
      { accessorKey: 'sku', header: 'SKU', cell: ({ row }) => <span className="font-mono text-xs">{row.original.sku}</span> },
      { accessorKey: 'nombre', header: 'Producto', cell: ({ row }) => <span className="font-medium">{row.original.nombre}</span> },
      {
        accessorKey: 'stock_total',
        header: 'Stock actual',
        cell: ({ row }) => <Badge variant="warning" className="tabular-nums">{row.original.stock_total}</Badge>,
      },
      {
        accessorKey: 'stock_minimo',
        header: 'Stock mínimo',
        cell: ({ row }) => <span className="tabular-nums">{row.original.stock_minimo}</span>,
      },
      {
        id: 'faltante',
        header: 'Faltante',
        cell: ({ row }) => (
          <span className="font-semibold text-destructive tabular-nums">
            -{Math.max(0, row.original.stock_minimo - row.original.stock_total)}
          </span>
        ),
      },
      {
        id: 'kardex',
        header: 'Kardex',
        enableSorting: false,
        cell: ({ row }) => (
          <Button asChild variant="ghost" size="sm">
            <Link to={`/productos/${row.original.producto_id}/kardex`}>
              <History className="h-4 w-4" />
              Ver
            </Link>
          </Button>
        ),
      },
    ],
    [],
  )

  return (
    <div>
      <PageHeader
        title="Stock bajo mínimo"
        description="Consumibles activos cuyo saldo total está por debajo del mínimo configurado"
      />
      <DataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        emptyMessage="No hay productos bajo el stock mínimo."
      />
    </div>
  )
}
