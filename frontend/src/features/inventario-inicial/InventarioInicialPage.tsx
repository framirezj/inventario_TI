import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/shared/api/client'
import type {
  CargarLoteRequest,
  CargarLoteResponse,
  CargarStockInicialRequest,
  CargarUnidadInicialRequest,
  MovimientoRead,
  UnidadRead,
} from '@/shared/api/types'
import { useProductos, useUbicaciones } from '@/features/catalogo/api'
import { getErrorMessage } from '@/shared/api/errors'
import { todayISO } from '@/shared/lib/format'
import { PageHeader } from '@/shared/components/PageHeader'
import { UbicacionSelect } from '@/shared/components/UbicacionSelect'
import { FormFieldError } from '@/shared/components/FormFieldError'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Textarea } from '@/shared/components/ui/textarea'
import { Badge } from '@/shared/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'

const unidadSchema = z
  .object({
    producto_id: z.string().min(1, 'Selecciona un equipo'),
    numero_serie: z.string().trim().min(1, 'El número de serie es obligatorio'),
    ubicacion_id: z.string().min(1, 'Selecciona una ubicación'),
    estado: z.enum(['en_bodega', 'asignado', 'en_reparo']),
    asignado_a: z.string().trim().optional(),
    codigo_activo: z.string().trim().optional(),
    garantia_hasta: z.string().optional(),
    fecha_ingreso: z.string().optional(),
    observaciones: z.string().trim().optional(),
    motivo: z.string().trim().min(1, 'El motivo es obligatorio'),
  })
  .superRefine((v, ctx) => {
    if (v.estado === 'asignado' && !v.asignado_a) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['asignado_a'],
        message: 'Obligatorio cuando el estado es asignado',
      })
    }
    if (v.estado !== 'asignado' && v.asignado_a) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['asignado_a'],
        message: 'Solo se envía responsable cuando el estado es asignado',
      })
    }
  })

const stockSchema = z.object({
  producto_id: z.string().min(1, 'Selecciona un consumible'),
  ubicacion_id: z.string().min(1, 'Selecciona una ubicación'),
  cantidad: z.coerce.number().int().min(1, 'Debe ser >= 1'),
  motivo: z.string().trim().min(1, 'El motivo es obligatorio'),
})

export function InventarioInicialPage() {
  const qc = useQueryClient()
  const { data: productos = [] } = useProductos({ activo: true })
  const { data: ubicaciones = [] } = useUbicaciones({ activo: true })

  const serializados = useMemo(
    () => productos.filter((p) => p.tipo_seguimiento === 'serializado'),
    [productos],
  )
  const consumibles = useMemo(
    () => productos.filter((p) => p.tipo_seguimiento === 'cantidad'),
    [productos],
  )

  const [loteUnidades, setLoteUnidades] = useState<CargarUnidadInicialRequest[]>([])
  const [loteStock, setLoteStock] = useState<CargarStockInicialRequest[]>([])

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['unidades'] })
    qc.invalidateQueries({ queryKey: ['stock'] })
    qc.invalidateQueries({ queryKey: ['kardex'] })
  }

  const unidadMut = useMutation({
    mutationFn: (data: CargarUnidadInicialRequest) =>
      api.post<UnidadRead>('/inventario-inicial/unidades', data),
    onSuccess: invalidateAll,
  })

  const stockMut = useMutation({
    mutationFn: (data: CargarStockInicialRequest) =>
      api.post<MovimientoRead>('/inventario-inicial/stock', data),
    onSuccess: invalidateAll,
  })

  const loteMut = useMutation({
    mutationFn: (data: CargarLoteRequest) =>
      api.post<CargarLoteResponse>('/inventario-inicial/lote', data),
    onSuccess: invalidateAll,
  })

  const unidadForm = useForm<z.infer<typeof unidadSchema>>({
    resolver: zodResolver(unidadSchema),
    defaultValues: {
      producto_id: '',
      numero_serie: '',
      ubicacion_id: '',
      estado: 'en_bodega',
      asignado_a: '',
      codigo_activo: '',
      garantia_hasta: '',
      fecha_ingreso: todayISO(),
      observaciones: '',
      motivo: 'Inventario físico inicial',
    },
  })

  const stockForm = useForm<z.infer<typeof stockSchema>>({
    resolver: zodResolver(stockSchema),
    defaultValues: {
      producto_id: '',
      ubicacion_id: '',
      cantidad: 1,
      motivo: 'Inventario físico inicial',
    },
  })

  const estadoUnidad = unidadForm.watch('estado')

  const buildUnidadPayload = (v: z.infer<typeof unidadSchema>): CargarUnidadInicialRequest => ({
    producto_id: Number(v.producto_id),
    numero_serie: v.numero_serie,
    ubicacion_id: Number(v.ubicacion_id),
    estado: v.estado,
    asignado_a: v.estado === 'asignado' ? v.asignado_a || null : null,
    codigo_activo: v.codigo_activo || null,
    garantia_hasta: v.garantia_hasta || null,
    fecha_ingreso: v.fecha_ingreso || null,
    observaciones: v.observaciones || null,
    motivo: v.motivo,
  })

  const onSubmitUnidad = async (v: z.infer<typeof unidadSchema>) => {
    try {
      await unidadMut.mutateAsync(buildUnidadPayload(v))
      toast.success(`Equipo ${v.numero_serie} cargado correctamente`)
      unidadForm.reset({
        ...unidadForm.getValues(),
        numero_serie: '',
        codigo_activo: '',
        asignado_a: '',
        observaciones: '',
      })
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const onSubmitStock = async (v: z.infer<typeof stockSchema>) => {
    try {
      await stockMut.mutateAsync({
        producto_id: Number(v.producto_id),
        ubicacion_id: Number(v.ubicacion_id),
        cantidad: v.cantidad,
        motivo: v.motivo,
      })
      toast.success('Stock inicial cargado correctamente')
      stockForm.reset({
        ...stockForm.getValues(),
        cantidad: 1,
      })
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const addUnidadToLote = unidadForm.handleSubmit((v) => {
    setLoteUnidades((prev) => [...prev, buildUnidadPayload(v)])
    toast.success(`Unidad ${v.numero_serie} agregada al lote`)
    unidadForm.reset({
      ...unidadForm.getValues(),
      numero_serie: '',
      codigo_activo: '',
      asignado_a: '',
      observaciones: '',
    })
  })

  const addStockToLote = stockForm.handleSubmit((v) => {
    setLoteStock((prev) => [
      ...prev,
      {
        producto_id: Number(v.producto_id),
        ubicacion_id: Number(v.ubicacion_id),
        cantidad: v.cantidad,
        motivo: v.motivo,
      },
    ])
    toast.success('Consumible agregado al lote')
    stockForm.reset({
      ...stockForm.getValues(),
      cantidad: 1,
    })
  })

  const ejecutarLote = async () => {
    if (loteUnidades.length === 0 && loteStock.length === 0) {
      toast.error('Agrega al menos un equipo o consumible al lote')
      return
    }
    try {
      const res = await loteMut.mutateAsync({
        unidades: loteUnidades,
        stock: loteStock,
      })
      toast.success(
        `Lote cargado: ${res.unidades_creadas.length} unidades, ${res.movimientos_creados.length} movimientos`,
      )
      setLoteUnidades([])
      setLoteStock([])
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const totalLote = loteUnidades.length + loteStock.length

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Inventario inicial"
        description="Carga equipos y consumibles que ya existían en bodega sin factura asociada"
      />

      <Tabs defaultValue="unidad">
        <TabsList>
          <TabsTrigger value="unidad">Unidad (equipo)</TabsTrigger>
          <TabsTrigger value="stock">Stock (consumible)</TabsTrigger>
          <TabsTrigger value="lote">
            Lote ({totalLote})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="unidad">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Cargar equipo sin factura</CardTitle>
              <CardDescription>Solo productos serializados. Motivo obligatorio.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={unidadForm.handleSubmit(onSubmitUnidad)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Equipo (serializado)</Label>
                    <Controller
                      control={unidadForm.control}
                      name="producto_id"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger><SelectValue placeholder="Selecciona..." /></SelectTrigger>
                          <SelectContent>
                            {serializados.map((p) => (
                              <SelectItem key={p.id} value={String(p.id)}>
                                {p.nombre} ({p.sku})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <FormFieldError message={unidadForm.formState.errors.producto_id?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Número de serie</Label>
                    <Input className="font-mono" {...unidadForm.register('numero_serie')} />
                    <FormFieldError message={unidadForm.formState.errors.numero_serie?.message} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Ubicación actual</Label>
                    <Controller
                      control={unidadForm.control}
                      name="ubicacion_id"
                      render={({ field }) => (
                        <UbicacionSelect ubicaciones={ubicaciones} value={field.value} onValueChange={field.onChange} />
                      )}
                    />
                    <FormFieldError message={unidadForm.formState.errors.ubicacion_id?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Estado real</Label>
                    <Controller
                      control={unidadForm.control}
                      name="estado"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="en_bodega">En bodega</SelectItem>
                            <SelectItem value="asignado">Asignado</SelectItem>
                            <SelectItem value="en_reparo">En reparo</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                </div>

                {estadoUnidad === 'asignado' && (
                  <div className="space-y-1.5">
                    <Label>Asignado a (obligatorio)</Label>
                    <Input {...unidadForm.register('asignado_a')} />
                    <FormFieldError message={unidadForm.formState.errors.asignado_a?.message} />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Código de activo</Label>
                    <Input {...unidadForm.register('codigo_activo')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Fecha ingreso</Label>
                    <Input type="date" {...unidadForm.register('fecha_ingreso')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Garantía hasta</Label>
                    <Input type="date" {...unidadForm.register('garantia_hasta')} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Motivo (obligatorio)</Label>
                  <Input {...unidadForm.register('motivo')} />
                  <FormFieldError message={unidadForm.formState.errors.motivo?.message} />
                </div>

                <div className="space-y-1.5">
                  <Label>Observaciones</Label>
                  <Textarea rows={2} {...unidadForm.register('observaciones')} />
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={addUnidadToLote}>
                    <Plus className="h-4 w-4" />
                    Agregar al lote
                  </Button>
                  <Button type="submit" disabled={unidadMut.isPending}>
                    {unidadMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Cargar ahora
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="stock">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Cargar consumible sin factura</CardTitle>
              <CardDescription>Solo productos por cantidad. Motivo obligatorio.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={stockForm.handleSubmit(onSubmitStock)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Producto (cantidad)</Label>
                  <Controller
                    control={stockForm.control}
                    name="producto_id"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger><SelectValue placeholder="Selecciona..." /></SelectTrigger>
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
                  <FormFieldError message={stockForm.formState.errors.producto_id?.message} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Ubicación</Label>
                    <Controller
                      control={stockForm.control}
                      name="ubicacion_id"
                      render={({ field }) => (
                        <UbicacionSelect ubicaciones={ubicaciones} value={field.value} onValueChange={field.onChange} />
                      )}
                    />
                    <FormFieldError message={stockForm.formState.errors.ubicacion_id?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Cantidad</Label>
                    <Input type="number" min={1} {...stockForm.register('cantidad')} />
                    <FormFieldError message={stockForm.formState.errors.cantidad?.message} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Motivo (obligatorio)</Label>
                  <Input {...stockForm.register('motivo')} />
                  <FormFieldError message={stockForm.formState.errors.motivo?.message} />
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={addStockToLote}>
                    <Plus className="h-4 w-4" />
                    Agregar al lote
                  </Button>
                  <Button type="submit" disabled={stockMut.isPending}>
                    {stockMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Cargar ahora
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="lote">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Carga en lote (todo o nada)</CardTitle>
              <CardDescription>
                Agrega ítems desde las pestañas Unidad o Stock y ejecútalos en una sola transacción.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {totalLote === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  No hay ítems en el lote todavía.
                </p>
              ) : (
                <div className="space-y-2">
                  {loteUnidades.map((u, idx) => (
                    <div key={`u-${idx}`} className="flex items-center justify-between border rounded-md p-3 text-sm">
                      <div className="flex items-center gap-2">
                        <Badge variant="info">Unidad</Badge>
                        <span className="font-mono">{u.numero_serie}</span>
                        <span className="text-muted-foreground">({u.estado})</span>
                      </div>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => setLoteUnidades((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                  {loteStock.map((s, idx) => {
                    const p = consumibles.find((c) => c.id === s.producto_id)
                    return (
                      <div key={`s-${idx}`} className="flex items-center justify-between border rounded-md p-3 text-sm">
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary">Stock</Badge>
                          <span>{p?.nombre ?? `Producto #${s.producto_id}`}</span>
                          <span className="font-semibold">× {s.cantidad}</span>
                        </div>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => setLoteStock((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  disabled={totalLote === 0}
                  onClick={() => {
                    setLoteUnidades([])
                    setLoteStock([])
                  }}
                >
                  Vaciar lote
                </Button>
                <Button disabled={totalLote === 0 || loteMut.isPending} onClick={ejecutarLote}>
                  {loteMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Ejecutar lote ({totalLote})
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
