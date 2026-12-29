import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  FileSpreadsheet,
  PackagePlus,
  Plus,
  Wrench,
} from 'lucide-react'
import { api } from '@/shared/api/client'
import type { FacturaResumen, ProductoBajoMinimoRead, UnidadRead } from '@/shared/api/types'
import { useAuth } from '@/features/auth/AuthContext'
import { PageHeader } from '@/shared/components/PageHeader'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Badge } from '@/shared/components/ui/badge'
import { formatDate, formatMoney } from '@/shared/lib/format'

export function DashboardPage() {
  const { isAdmin } = useAuth()

  const bajoMinimo = useQuery({
    queryKey: ['stock', 'bajo-minimo'],
    queryFn: () => api.get<ProductoBajoMinimoRead[]>('/stock/bajo-minimo'),
  })

  const facturasAbiertas = useQuery({
    queryKey: ['facturas', { estado: 'abierta' }],
    queryFn: () => api.get<FacturaResumen[]>('/facturas', { estado: 'abierta' }),
  })

  const enReparo = useQuery({
    queryKey: ['unidades', { estado: 'en_reparo' }],
    queryFn: () => api.get<UnidadRead[]>('/unidades', { estado: 'en_reparo' }),
  })

  const asignados = useQuery({
    queryKey: ['unidades', { estado: 'asignado' }],
    queryFn: () => api.get<UnidadRead[]>('/unidades', { estado: 'asignado' }),
  })

  const stats = [
    {
      label: 'Stock bajo mínimo',
      value: bajoMinimo.data?.length ?? '—',
      icon: AlertTriangle,
      to: '/stock/bajo-minimo',
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-500/10',
    },
    {
      label: 'Facturas abiertas',
      value: facturasAbiertas.data?.length ?? '—',
      icon: FileSpreadsheet,
      to: '/facturas',
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      label: 'Equipos en reparo',
      value: enReparo.data?.length ?? '—',
      icon: Wrench,
      to: '/unidades',
      color: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-500/10',
    },
    {
      label: 'Equipos asignados',
      value: asignados.data?.length ?? '—',
      icon: Cpu,
      to: '/unidades',
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Resumen operativo del inventario de bodega TI"
        actions={
          isAdmin && (
            <>
              <Button asChild variant="outline" size="sm">
                <Link to="/inventario-inicial">
                  <PackagePlus className="h-4 w-4" />
                  Carga inicial
                </Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/facturas/nueva">
                  <Plus className="h-4 w-4" />
                  Nueva factura
                </Link>
              </Button>
            </>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon
          return (
            <Link key={s.label} to={s.to} className="group">
              <Card className="transition-colors group-hover:border-primary/40">
                <CardContent className="p-5 flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">{s.label}</p>
                    <p className="text-3xl font-semibold tabular-nums">{s.value}</p>
                  </div>
                  <div className={`flex h-11 w-11 items-center justify-center rounded-lg ${s.bg} ${s.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          )
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">Consumibles bajo mínimo</CardTitle>
              <CardDescription>Productos que requieren reposición</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/stock/bajo-minimo">
                Ver todo
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {bajoMinimo.isLoading ? (
              <p className="text-sm text-muted-foreground">Cargando...</p>
            ) : !bajoMinimo.data?.length ? (
              <p className="text-sm text-muted-foreground">Todo el stock está sobre el mínimo.</p>
            ) : (
              <div className="divide-y">
                {bajoMinimo.data.slice(0, 6).map((item) => (
                  <Link
                    key={item.producto_id}
                    to={`/productos/${item.producto_id}/kardex`}
                    className="flex items-center justify-between py-2.5 hover:bg-muted/40 px-2 -mx-2 rounded-md transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{item.nombre}</p>
                      <p className="text-xs text-muted-foreground">{item.sku}</p>
                    </div>
                    <Badge variant="warning" className="tabular-nums">
                      {item.stock_total} / {item.stock_minimo}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">Facturas abiertas</CardTitle>
              <CardDescription>Pendientes de completar o cerrar</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/facturas">
                Ver todas
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {facturasAbiertas.isLoading ? (
              <p className="text-sm text-muted-foreground">Cargando...</p>
            ) : !facturasAbiertas.data?.length ? (
              <p className="text-sm text-muted-foreground">No hay facturas abiertas pendientes.</p>
            ) : (
              <div className="divide-y">
                {facturasAbiertas.data.slice(0, 6).map((f) => (
                  <Link
                    key={f.id}
                    to={`/facturas/${f.id}`}
                    className="flex items-center justify-between py-2.5 hover:bg-muted/40 px-2 -mx-2 rounded-md transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {f.numero_factura} · {f.proveedor_nombre}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Fecha: {formatDate(f.fecha_factura)}
                      </p>
                    </div>
                    <span className="text-sm font-medium tabular-nums">
                      {formatMoney(f.total, f.moneda)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
