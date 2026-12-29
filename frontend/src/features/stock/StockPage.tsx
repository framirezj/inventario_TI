import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { ColumnDef } from '@tanstack/react-table'
import { ArrowLeftRight, ArrowUpFromLine, History, Loader2, SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { useAjusteStock, useSalidaStock, useStock, useTransferirStock } from './api'
import { useProductos, useUbicaciones } from '@/features/catalogo/api'
import { useAuth } from '@/features/auth/AuthContext'
import type { ExistenciaRead } from '@/shared/api/types'
import { getErrorMessage } from '@/shared/api/errors'
import { formatDateTime } from '@/shared/lib/format'
import { PageHeader } from '@/shared/components/PageHeader'
import { DataTable } from '@/shared/components/DataTable'
import { UbicacionSelect } from '@/shared/components/UbicacionSelect'
import { TipoSeguimientoBadge } from '@/shared/components/StatusBadge'
import { FormFieldError } from '@/shared/components/FormFieldError'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Textarea } from '@/shared/components/ui/textarea'
import { Switch } from '@/shared/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'

const transferSchema = z.object({
  producto_id: z.string().min(1, 'Requerido'),
  ubicacion_origen_id: z.string().min(1, 'Requerido'),
  ubicacion_destino_id: z.string().min(1, 'Requerido'),
  cantidad: z.coerce.number().int().min(1, 'Debe ser >= 1'),
  motivo: z.string().trim().optional(),
})

const salidaSchema = z.object({
  producto_id: z.string().min(1, 'Requerido'),
  ubicacion_id: z.string().min(1, 'Requerido'),
  cantidad: z.coerce.number().int().min(1, 'Debe ser >= 1'),
  asignado_a: z.string().trim().optional(),
  motivo: z.string().trim().optional(),
})

const ajusteSchema = z.object({
  producto_id: z.string().min(1, 'Requerido'),
  ubicacion_id: z.string().min(1, 'Requerido'),
  delta: z.coerce
    .number()
    .int()
    .refine((v) => v !== 0, 'Delta debe ser distinto de 0'),
  motivo: z.string().trim().min(1, 'El motivo es obligatorio'),
})

type ActiveOp = 'transferir' | 'salida' | 'ajuste' | null

export function StockPage() {
  const { isAdmin } = useAuth()
  const [filterUbicacion, setFilterUbicacion] = useState('all')
  const [filterProducto, setFilterProducto] = useState('all')
  const [soloConStock, setSoloConStock] = useState(true)
  const [activeOp, setActiveOp] = useState<ActiveOp>(null)

  const { data: productos = [] } = useProductos()
  const consumibles = useMemo(
    () => productos.filter((p) => p.activo && p.tipo_seguimiento === 'cantidad'),
    [productos],
  )
  const { data: ubicaciones = [] } = useUbicaciones()

  const { data: stock = [], isLoading } = useStock({
    producto_id: filterProducto === 'all' ? undefined : Number(filterProducto),
    ubicacion_id: filterUbicacion === 'all' ? undefined : Number(filterUbicacion),
    solo_con_stock: soloConStock,
  })

  const transferirMut = useTransferirStock()
  const salidaMut = useSalidaStock()
  const ajusteMut = useAjusteStock()

  const transferForm = useForm<z.infer<typeof transferSchema>>({
    resolver: zodResolver(transferSchema),
    defaultValues: { producto_id: '', ubicacion_origen_id: '', ubicacion_destino_id: '', cantidad: 1, motivo: '' },
  })
  const salidaForm = useForm<z.infer<typeof salidaSchema>>({
    resolver: zodResolver(salidaSchema),
    defaultValues: { producto_id: '', ubicacion_id: '', cantidad: 1, asignado_a: '', motivo: '' },
  })
  const ajusteForm = useForm<z.infer<typeof ajusteSchema>>({
    resolver: zodResolver(ajusteSchema),
    defaultValues: { producto_id: '', ubicacion_id: '', delta: 1, motivo: '' },
  })

  const handleTransfer = async (v: z.infer<typeof transferSchema>) => {
    try {
      await transferirMut.mutateAsync({
        producto_id: Number(v.producto_id),
        ubicacion_origen_id: Number(v.ubicacion_origen_id),
        ubicacion_destino_id: Number(v.ubicacion_destino_id),
        cantidad: v.cantidad,
        motivo: v.motivo || null,
      })
      toast.success('Transferencia registrada')
      setActiveOp(null)
      transferForm.reset()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleSalida = async (v: z.infer<typeof salidaSchema>) => {
    try {
      await salidaMut.mutateAsync({
        producto_id: Number(v.producto_id),
        ubicacion_id: Number(v.ubicacion_id),
        cantidad: v.cantidad,
        asignado_a: v.asignado_a || null,
        motivo: v.motivo || null,
      })
      toast.success('Salida registrada')
      setActiveOp(null)
      salidaForm.reset()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleAjuste = async (v: z.infer<typeof ajusteSchema>) => {
    try {
      await ajusteMut.mutateAsync({
        producto_id: Number(v.producto_id),
        ubicacion_id: Number(v.ubicacion_id),
        delta: v.delta,
        motivo: v.motivo,
      })
      toast.success('Ajuste registrado')
      setActiveOp(null)
      ajusteForm.reset()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const columns = useMemo<ColumnDef<ExistenciaRead>[]>(
    () => [
      {
        accessorKey: 'producto_sku',
        header: 'SKU',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.producto_sku}</span>,
      },
      {
        accessorKey: 'producto_nombre',
        header: 'Producto',
        cell: ({ row }) => <span className="font-medium">{row.original.producto_nombre}</span>,
      },
      {
        accessorKey: 'tipo_seguimiento',
        header: 'Tipo',
        cell: ({ row }) => <TipoSeguimientoBadge tipo={row.original.tipo_seguimiento} />,
      },
      { accessorKey: 'ubicacion_nombre', header: 'Ubicación' },
      {
        accessorKey: 'cantidad',
        header: 'Cantidad',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">{row.original.cantidad}</span>
        ),
      },
      {
        accessorKey: 'actualizado_en',
        header: 'Actualizado',
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.actualizado_en)}</span>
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
        title="Stock y existencias"
        description="Saldos calculados por movimientos. Las operaciones de stock aplican solo a consumibles."
        actions={
          isAdmin && (
            <>
              <Button variant="outline" size="sm" onClick={() => setActiveOp('transferir')}>
                <ArrowLeftRight className="h-4 w-4" />
                Transferir
              </Button>
              <Button variant="outline" size="sm" onClick={() => setActiveOp('salida')}>
                <ArrowUpFromLine className="h-4 w-4" />
                Salida
              </Button>
              <Button size="sm" onClick={() => setActiveOp('ajuste')}>
                <SlidersHorizontal className="h-4 w-4" />
                Ajuste
              </Button>
            </>
          )
        }
      />

      <DataTable
        columns={columns}
        data={stock}
        isLoading={isLoading}
        searchPlaceholder="Buscar producto o ubicación..."
        toolbar={
          <>
            <Select value={filterProducto} onValueChange={setFilterProducto}>
              <SelectTrigger className="w-[190px]">
                <SelectValue placeholder="Producto" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los productos</SelectItem>
                {productos.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="w-[200px]">
              <UbicacionSelect
                ubicaciones={ubicaciones}
                value={filterUbicacion}
                onValueChange={setFilterUbicacion}
                includeAllOption
                onlyActive={false}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer pl-1">
              <Switch checked={soloConStock} onCheckedChange={setSoloConStock} />
              Solo con stock
            </label>
          </>
        }
      />

      {/* Modal Transferir */}
      <Dialog open={activeOp === 'transferir'} onOpenChange={(o) => !o && setActiveOp(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Transferir consumible</DialogTitle>
            <DialogDescription>Mueve existencias entre dos ubicaciones activas.</DialogDescription>
          </DialogHeader>
          <form onSubmit={transferForm.handleSubmit(handleTransfer)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Producto (solo cantidad)</Label>
              <Controller
                control={transferForm.control}
                name="producto_id"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un consumible" />
                    </SelectTrigger>
                    <SelectContent>
                      {consumibles.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>
                          {p.nombre} ({p.sku})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FormFieldError message={transferForm.formState.errors.producto_id?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>Ubicación origen</Label>
              <Controller
                control={transferForm.control}
                name="ubicacion_origen_id"
                render={({ field }) => (
                  <UbicacionSelect ubicaciones={ubicaciones} value={field.value} onValueChange={field.onChange} />
                )}
              />
              <FormFieldError message={transferForm.formState.errors.ubicacion_origen_id?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>Ubicación destino</Label>
              <Controller
                control={transferForm.control}
                name="ubicacion_destino_id"
                render={({ field }) => (
                  <UbicacionSelect ubicaciones={ubicaciones} value={field.value} onValueChange={field.onChange} />
                )}
              />
              <FormFieldError message={transferForm.formState.errors.ubicacion_destino_id?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>Cantidad</Label>
              <Input type="number" min={1} {...transferForm.register('cantidad')} />
              <FormFieldError message={transferForm.formState.errors.cantidad?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>Motivo (opcional)</Label>
              <Input {...transferForm.register('motivo')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActiveOp(null)}>Cancelar</Button>
              <Button type="submit" disabled={transferirMut.isPending}>
                {transferirMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Transferir
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Salida */}
      <Dialog open={activeOp === 'salida'} onOpenChange={(o) => !o && setActiveOp(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Salida / consumo</DialogTitle>
            <DialogDescription>Descuenta existencias por consumo o entrega.</DialogDescription>
          </DialogHeader>
          <form onSubmit={salidaForm.handleSubmit(handleSalida)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Producto (solo cantidad)</Label>
              <Controller
                control={salidaForm.control}
                name="producto_id"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un consumible" />
                    </SelectTrigger>
                    <SelectContent>
                      {consumibles.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>
                          {p.nombre} ({p.sku})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FormFieldError message={salidaForm.formState.errors.producto_id?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>Ubicación origen</Label>
              <Controller
                control={salidaForm.control}
                name="ubicacion_id"
                render={({ field }) => (
                  <UbicacionSelect ubicaciones={ubicaciones} value={field.value} onValueChange={field.onChange} />
                )}
              />
              <FormFieldError message={salidaForm.formState.errors.ubicacion_id?.message} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Cantidad</Label>
                <Input type="number" min={1} {...salidaForm.register('cantidad')} />
                <FormFieldError message={salidaForm.formState.errors.cantidad?.message} />
              </div>
              <div className="space-y-1.5">
                <Label>Asignado a (opcional)</Label>
                <Input placeholder="María López" {...salidaForm.register('asignado_a')} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Motivo (opcional)</Label>
              <Input {...salidaForm.register('motivo')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActiveOp(null)}>Cancelar</Button>
              <Button type="submit" disabled={salidaMut.isPending}>
                {salidaMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Registrar salida
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Ajuste */}
      <Dialog open={activeOp === 'ajuste'} onOpenChange={(o) => !o && setActiveOp(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ajuste de inventario (±)</DialogTitle>
            <DialogDescription>Usa valores positivos para sumar y negativos para restar.</DialogDescription>
          </DialogHeader>
          <form onSubmit={ajusteForm.handleSubmit(handleAjuste)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Producto (solo cantidad)</Label>
              <Controller
                control={ajusteForm.control}
                name="producto_id"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un consumible" />
                    </SelectTrigger>
                    <SelectContent>
                      {consumibles.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>
                          {p.nombre} ({p.sku})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FormFieldError message={ajusteForm.formState.errors.producto_id?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>Ubicación</Label>
              <Controller
                control={ajusteForm.control}
                name="ubicacion_id"
                render={({ field }) => (
                  <UbicacionSelect ubicaciones={ubicaciones} value={field.value} onValueChange={field.onChange} />
                )}
              />
              <FormFieldError message={ajusteForm.formState.errors.ubicacion_id?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>Delta (≠ 0)</Label>
              <Input type="number" {...ajusteForm.register('delta')} />
              <FormFieldError message={ajusteForm.formState.errors.delta?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>Motivo (obligatorio)</Label>
              <Textarea rows={2} {...ajusteForm.register('motivo')} />
              <FormFieldError message={ajusteForm.formState.errors.motivo?.message} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActiveOp(null)}>Cancelar</Button>
              <Button type="submit" disabled={ajusteMut.isPending}>
                {ajusteMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Aplicar ajuste
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
