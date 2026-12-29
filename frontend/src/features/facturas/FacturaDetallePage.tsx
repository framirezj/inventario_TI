import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  useAddFacturaLinea,
  useAddSeries,
  useAnularFactura,
  useCerrarFactura,
  useDeleteFacturaLinea,
  useDeleteSerie,
  useFactura,
} from './api'
import { useProductos, useUbicaciones } from '@/features/catalogo/api'
import { useAuth } from '@/features/auth/AuthContext'
import type { FacturaLineaRead } from '@/shared/api/types'
import { getErrorMessage } from '@/shared/api/errors'
import { formatDate, formatDateTime, formatMoney } from '@/shared/lib/format'
import { PageHeader } from '@/shared/components/PageHeader'
import { FacturaStatusBadge } from '@/shared/components/StatusBadge'
import { FullPageLoader } from '@/shared/components/LoadingSpinner'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { UbicacionSelect } from '@/shared/components/UbicacionSelect'
import { FormFieldError } from '@/shared/components/FormFieldError'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Textarea } from '@/shared/components/ui/textarea'
import { Badge } from '@/shared/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card'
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

const lineaSchema = z.object({
  producto_id: z.string().min(1, 'Selecciona un producto'),
  cantidad: z.coerce.number().int().min(1, 'Debe ser >= 1'),
  costo_unitario: z.string().trim().min(1, 'Ingresa el costo'),
  ubicacion_destino_id: z.string().min(1, 'Selecciona la ubicación destino'),
  observacion: z.string().trim().optional(),
  series_text: z.string().optional(),
})
type LineaFormValues = z.infer<typeof lineaSchema>

const anularSchema = z.object({
  motivo: z.string().trim().min(1, 'El motivo de anulación es obligatorio'),
})
type AnularFormValues = z.infer<typeof anularSchema>

function parseSeriesText(raw?: string): string[] {
  if (!raw) return []
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function FacturaDetallePage() {
  const { id } = useParams()
  const facturaId = Number(id)
  const { isAdmin } = useAuth()

  const { data: factura, isLoading, error } = useFactura(facturaId)
  const { data: productos = [] } = useProductos({ activo: true })
  const { data: ubicaciones = [] } = useUbicaciones({ activo: true })

  const addLineaMut = useAddFacturaLinea(facturaId)
  const deleteLineaMut = useDeleteFacturaLinea(facturaId)
  const addSeriesMut = useAddSeries(facturaId)
  const deleteSerieMut = useDeleteSerie(facturaId)
  const cerrarMut = useCerrarFactura(facturaId)
  const anularMut = useAnularFactura(facturaId)

  const [lineaModalOpen, setLineaModalOpen] = useState(false)
  const [seriesModalLinea, setSeriesModalLinea] = useState<FacturaLineaRead | null>(null)
  const [seriesInput, setSeriesInput] = useState('')
  const [confirmCerrarOpen, setConfirmCerrarOpen] = useState(false)
  const [anularOpen, setAnularOpen] = useState(false)
  const [cierreError, setCierreError] = useState<string | null>(null)

  const productosMap = useMemo(() => {
    const m = new Map<number, (typeof productos)[number]>()
    for (const p of productos) m.set(p.id, p)
    return m
  }, [productos])

  const lineaForm = useForm<LineaFormValues>({
    resolver: zodResolver(lineaSchema),
    defaultValues: {
      producto_id: '',
      cantidad: 1,
      costo_unitario: '0.00',
      ubicacion_destino_id: '',
      observacion: '',
      series_text: '',
    },
  })

  const anularForm = useForm<AnularFormValues>({
    resolver: zodResolver(anularSchema),
    defaultValues: { motivo: '' },
  })

  const selectedProdId = lineaForm.watch('producto_id')
  const selectedProd = selectedProdId ? productosMap.get(Number(selectedProdId)) : undefined
  const isSelectedSerializado = selectedProd?.tipo_seguimiento === 'serializado'

  if (isLoading) return <FullPageLoader label="Cargando factura..." />
  if (error || !factura) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-destructive">{error ? getErrorMessage(error) : 'Factura no encontrada.'}</p>
        <Button asChild variant="outline" size="sm">
          <Link to="/facturas">Volver a facturas</Link>
        </Button>
      </div>
    )
  }

  const canEdit = isAdmin && factura.estado === 'abierta'

  const handleAddLinea = async (values: LineaFormValues) => {
    const series = isSelectedSerializado ? parseSeriesText(values.series_text) : []
    if (isSelectedSerializado && series.length > values.cantidad) {
      toast.error(`Has ingresado ${series.length} series pero la cantidad es ${values.cantidad}`)
      return
    }
    try {
      await addLineaMut.mutateAsync({
        producto_id: Number(values.producto_id),
        cantidad: values.cantidad,
        costo_unitario: values.costo_unitario,
        ubicacion_destino_id: Number(values.ubicacion_destino_id),
        observacion: values.observacion || null,
        series,
      })
      toast.success('Línea agregada')
      setLineaModalOpen(false)
      lineaForm.reset({
        producto_id: '',
        cantidad: 1,
        costo_unitario: '0.00',
        ubicacion_destino_id: '',
        observacion: '',
        series_text: '',
      })
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleDeleteLinea = async (lineaId: number) => {
    try {
      await deleteLineaMut.mutateAsync(lineaId)
      toast.success('Línea eliminada')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleAddSeries = async () => {
    if (!seriesModalLinea) return
    const numeros = parseSeriesText(seriesInput)
    if (numeros.length === 0) {
      toast.error('Ingresa al menos un número de serie')
      return
    }
    try {
      await addSeriesMut.mutateAsync({ lineaId: seriesModalLinea.id, numeros })
      toast.success(`${numeros.length} serie(s) agregada(s)`)
      setSeriesInput('')
      setSeriesModalLinea(null)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleDeleteSerie = async (lineaId: number, serieId: number) => {
    try {
      await deleteSerieMut.mutateAsync({ lineaId, serieId })
      toast.success('Serie eliminada')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleCerrar = async () => {
    setCierreError(null)
    try {
      await cerrarMut.mutateAsync()
      setConfirmCerrarOpen(false)
      toast.success('Factura cerrada: stock y unidades actualizados')
    } catch (err) {
      setConfirmCerrarOpen(false)
      const msg = getErrorMessage(err)
      setCierreError(msg)
      toast.error(msg)
    }
  }

  const handleAnular = async (values: AnularFormValues) => {
    try {
      await anularMut.mutateAsync(values.motivo)
      setAnularOpen(false)
      anularForm.reset()
      toast.success('Factura anulada')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Factura ${factura.numero_factura}`}
        description={`Proveedor: ${factura.proveedor_nombre}`}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/facturas">
                <ArrowLeft className="h-4 w-4" />
                Volver
              </Link>
            </Button>
            {canEdit && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setAnularOpen(true)}
                >
                  <Ban className="h-4 w-4" />
                  Anular
                </Button>
                <Button size="sm" onClick={() => setConfirmCerrarOpen(true)}>
                  <CheckCircle2 className="h-4 w-4" />
                  Cerrar factura
                </Button>
              </>
            )}
          </>
        }
      />

      {cierreError && (
        <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-medium">No se pudo cerrar la factura</p>
            <p>{cierreError}</p>
          </div>
        </div>
      )}

      {factura.estado === 'anulada' && factura.motivo_anulacion && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <p className="font-medium text-destructive">Factura anulada</p>
          <p className="text-muted-foreground mt-1">Motivo: {factura.motivo_anulacion}</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Estado</p>
            <div>
              <FacturaStatusBadge estado={factura.estado} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Total</p>
            <p className="text-xl font-semibold tabular-nums">
              {formatMoney(factura.total, factura.moneda)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Fecha factura / recepción</p>
            <p className="text-sm font-medium">
              {formatDate(factura.fecha_factura)} · {formatDate(factura.fecha_recepcion)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">
              {factura.estado === 'cerrada'
                ? 'Cerrada el'
                : factura.estado === 'anulada'
                  ? 'Anulada el'
                  : 'Creada el'}
            </p>
            <p className="text-sm font-medium">
              {formatDateTime(
                factura.estado === 'cerrada'
                  ? factura.cerrada_en
                  : factura.estado === 'anulada'
                    ? factura.anulada_en
                    : factura.creada_en,
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      {factura.observaciones && (
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground mb-1">Observaciones</p>
            <p className="text-sm">{factura.observaciones}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-base">Líneas de factura ({factura.lineas.length})</CardTitle>
            <CardDescription>
              {factura.estado === 'abierta'
                ? 'Agrega productos y captura los números de serie para equipos serializados antes de cerrar.'
                : 'Detalle de solo lectura.'}
            </CardDescription>
          </div>
          {canEdit && (
            <Button size="sm" onClick={() => setLineaModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Agregar línea
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {factura.lineas.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Esta factura no tiene líneas todavía.
            </p>
          ) : (
            <div className="space-y-3">
              {factura.lineas.map((linea) => {
                const prod = productosMap.get(linea.producto_id)
                const isSerial = prod?.tipo_seguimiento === 'serializado' || linea.series.length > 0
                const seriesCompletas = linea.series.length === linea.cantidad
                return (
                  <div key={linea.id} className="rounded-lg border p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium">{linea.producto_nombre}</span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {linea.producto_sku}
                          </span>
                          {factura.estado === 'abierta' && isSerial && (
                            <Badge variant={seriesCompletas ? 'success' : 'warning'}>
                              Series: {linea.series.length} / {linea.cantidad}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Destino: {linea.ubicacion_destino_nombre} · Cant: {linea.cantidad} ×{' '}
                          {formatMoney(linea.costo_unitario, factura.moneda)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-semibold tabular-nums">
                          {formatMoney(linea.subtotal, factura.moneda)}
                        </span>
                        {canEdit && (
                          <>
                            {isSerial && linea.series.length < linea.cantidad && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSeriesModalLinea(linea)
                                  setSeriesInput('')
                                }}
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Series
                              </Button>
                            )}
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              onClick={() => handleDeleteLinea(linea.id)}
                              title="Eliminar línea"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {linea.series.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t">
                        {linea.series.map((s) => (
                          <Badge key={s.id} variant="outline" className="font-mono gap-1 pr-1">
                            {s.numero_serie}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => handleDeleteSerie(linea.id, s.id)}
                                className="ml-0.5 rounded hover:bg-muted p-0.5 cursor-pointer"
                                title="Quitar serie"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal agregar línea */}
      <Dialog open={lineaModalOpen} onOpenChange={setLineaModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Agregar línea</DialogTitle>
            <DialogDescription>
              Si el producto es serializado, puedes capturar sus series aquí o completarlas después.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={lineaForm.handleSubmit(handleAddLinea)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Producto</Label>
              <Controller
                control={lineaForm.control}
                name="producto_id"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un producto" />
                    </SelectTrigger>
                    <SelectContent>
                      {productos.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>
                          {p.nombre} ({p.sku}) · {p.tipo_seguimiento}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FormFieldError message={lineaForm.formState.errors.producto_id?.message} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="lin-cant">Cantidad</Label>
                <Input id="lin-cant" type="number" min={1} {...lineaForm.register('cantidad')} />
                <FormFieldError message={lineaForm.formState.errors.cantidad?.message} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lin-costo">Costo unitario</Label>
                <Input
                  id="lin-costo"
                  type="number"
                  step="0.01"
                  min={0}
                  {...lineaForm.register('costo_unitario')}
                />
                <FormFieldError message={lineaForm.formState.errors.costo_unitario?.message} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Ubicación destino</Label>
              <Controller
                control={lineaForm.control}
                name="ubicacion_destino_id"
                render={({ field }) => (
                  <UbicacionSelect
                    ubicaciones={ubicaciones}
                    value={field.value}
                    onValueChange={field.onChange}
                  />
                )}
              />
              <FormFieldError message={lineaForm.formState.errors.ubicacion_destino_id?.message} />
            </div>

            {isSelectedSerializado && (
              <div className="space-y-1.5">
                <Label htmlFor="lin-series">Números de serie (uno por línea, opcional)</Label>
                <Textarea
                  id="lin-series"
                  rows={4}
                  placeholder={'SN-0001\nSN-0002'}
                  className="font-mono text-xs"
                  {...lineaForm.register('series_text')}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="lin-obs">Observación</Label>
              <Input id="lin-obs" {...lineaForm.register('observacion')} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLineaModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={addLineaMut.isPending}>
                {addLineaMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Agregar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal agregar series */}
      <Dialog
        open={Boolean(seriesModalLinea)}
        onOpenChange={(open) => !open && setSeriesModalLinea(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Agregar series</DialogTitle>
            <DialogDescription>
              {seriesModalLinea?.producto_nombre} — actualmente {seriesModalLinea?.series.length} de{' '}
              {seriesModalLinea?.cantidad} series.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="add-series-txt">Números de serie (uno por línea o separados por coma)</Label>
            <Textarea
              id="add-series-txt"
              rows={4}
              placeholder={'SN-RTR-0002'}
              className="font-mono text-xs"
              value={seriesInput}
              onChange={(e) => setSeriesInput(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSeriesModalLinea(null)}>
              Cancelar
            </Button>
            <Button onClick={handleAddSeries} disabled={addSeriesMut.isPending}>
              {addSeriesMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar series
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmar cierre */}
      <ConfirmDialog
        open={confirmCerrarOpen}
        onOpenChange={setConfirmCerrarOpen}
        title="Cerrar factura"
        description="Al cerrar esta factura se crearán las unidades serializadas, los movimientos de entrada y se actualizará el stock. En v1 una factura cerrada no se puede editar ni revertir."
        confirmLabel="Cerrar factura"
        isPending={cerrarMut.isPending}
        onConfirm={handleCerrar}
      />

      {/* Modal anular */}
      <Dialog open={anularOpen} onOpenChange={setAnularOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Anular factura</DialogTitle>
            <DialogDescription>
              Se conservarán las líneas para consulta y se liberarán las series en staging.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={anularForm.handleSubmit(handleAnular)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="anular-motivo">Motivo de anulación</Label>
              <Textarea id="anular-motivo" rows={3} {...anularForm.register('motivo')} />
              <FormFieldError message={anularForm.formState.errors.motivo?.message} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAnularOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="destructive" disabled={anularMut.isPending}>
                {anularMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirmar anulación
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
