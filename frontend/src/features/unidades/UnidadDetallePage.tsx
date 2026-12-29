import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CornerDownLeft,
  Loader2,
  Pencil,
  RotateCcw,
  UserCheck,
  Wrench,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  useAsignarUnidad,
  useBajaUnidad,
  useDevolverUnidad,
  usePerdidaUnidad,
  useReactivarUnidad,
  useRepararUnidad,
  useUnidad,
  useUnidadHistorial,
  useUpdateUnidad,
} from './api'
import { useUbicaciones } from '@/features/catalogo/api'
import { useAuth } from '@/features/auth/AuthContext'
import { getErrorMessage } from '@/shared/api/errors'
import { formatDate, formatDateTime } from '@/shared/lib/format'
import { PageHeader } from '@/shared/components/PageHeader'
import { MovimientoBadge, UnidadStatusBadge } from '@/shared/components/StatusBadge'
import { FullPageLoader } from '@/shared/components/LoadingSpinner'
import { UbicacionSelect } from '@/shared/components/UbicacionSelect'
import { FormFieldError } from '@/shared/components/FormFieldError'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Textarea } from '@/shared/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'

type ActionKind = 'asignar' | 'devolver' | 'reparar' | 'baja' | 'perdida' | 'reactivar' | 'editar' | null

const editSchema = z.object({
  codigo_activo: z.string().trim().optional(),
  garantia_hasta: z.string().optional(),
  observaciones: z.string().trim().optional(),
})

const actionSchema = z.object({
  ubicacion_id: z.string().optional(),
  asignado_a: z.string().trim().optional(),
  motivo: z.string().trim().optional(),
})

export function UnidadDetallePage() {
  const { id } = useParams()
  const unidadId = Number(id)
  const { isAdmin } = useAuth()

  const { data: unidad, isLoading, error } = useUnidad(unidadId)
  const { data: historial = [] } = useUnidadHistorial(unidadId)
  const { data: ubicaciones = [] } = useUbicaciones({ activo: true })

  const updateMut = useUpdateUnidad(unidadId)
  const asignarMut = useAsignarUnidad(unidadId)
  const devolverMut = useDevolverUnidad(unidadId)
  const repararMut = useRepararUnidad(unidadId)
  const bajaMut = useBajaUnidad(unidadId)
  const perdidaMut = usePerdidaUnidad(unidadId)
  const reactivarMut = useReactivarUnidad(unidadId)

  const [action, setAction] = useState<ActionKind>(null)

  const editForm = useForm<z.infer<typeof editSchema>>({
    resolver: zodResolver(editSchema),
  })
  const actionForm = useForm<z.infer<typeof actionSchema>>({
    resolver: zodResolver(actionSchema),
    defaultValues: { ubicacion_id: '', asignado_a: '', motivo: '' },
  })

  if (isLoading) return <FullPageLoader label="Cargando unidad..." />
  if (error || !unidad) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-destructive">{error ? getErrorMessage(error) : 'Unidad no encontrada.'}</p>
        <Button asChild variant="outline" size="sm">
          <Link to="/unidades">Volver a unidades</Link>
        </Button>
      </div>
    )
  }

  const openAction = (kind: ActionKind) => {
    if (kind === 'editar') {
      editForm.reset({
        codigo_activo: unidad.codigo_activo ?? '',
        garantia_hasta: unidad.garantia_hasta ?? '',
        observaciones: unidad.observaciones ?? '',
      })
    } else {
      actionForm.reset({
        ubicacion_id: '',
        asignado_a: '',
        motivo: '',
      })
    }
    setAction(kind)
  }

  const handleEditSubmit = async (v: z.infer<typeof editSchema>) => {
    try {
      await updateMut.mutateAsync({
        codigo_activo: v.codigo_activo || null,
        garantia_hasta: v.garantia_hasta || null,
        observaciones: v.observaciones || null,
      })
      toast.success('Metadatos actualizados')
      setAction(null)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleActionSubmit = async (v: z.infer<typeof actionSchema>) => {
    try {
      if (action === 'asignar') {
        if (!v.ubicacion_id || !v.asignado_a) {
          toast.error('Ubicación y responsable son obligatorios')
          return
        }
        await asignarMut.mutateAsync({ ubicacion_id: Number(v.ubicacion_id), asignado_a: v.asignado_a })
        toast.success('Unidad asignada')
      } else if (action === 'devolver') {
        if (!v.ubicacion_id) {
          toast.error('Selecciona la ubicación de bodega')
          return
        }
        await devolverMut.mutateAsync({ ubicacion_id: Number(v.ubicacion_id) })
        toast.success('Unidad devuelta a bodega')
      } else if (action === 'reparar') {
        if (!v.ubicacion_id || !v.motivo) {
          toast.error('Ubicación (taller) y motivo son obligatorios')
          return
        }
        await repararMut.mutateAsync({ ubicacion_id: Number(v.ubicacion_id), motivo: v.motivo })
        toast.success('Unidad enviada a reparo')
      } else if (action === 'baja') {
        if (!v.motivo) {
          toast.error('El motivo es obligatorio')
          return
        }
        await bajaMut.mutateAsync({ motivo: v.motivo })
        toast.success('Unidad dada de baja')
      } else if (action === 'perdida') {
        if (!v.motivo) {
          toast.error('El motivo es obligatorio')
          return
        }
        await perdidaMut.mutateAsync({ motivo: v.motivo })
        toast.success('Unidad marcada como perdida')
      } else if (action === 'reactivar') {
        if (!v.ubicacion_id || !v.motivo) {
          toast.error('Ubicación y motivo son obligatorios')
          return
        }
        await reactivarMut.mutateAsync({ ubicacion_id: Number(v.ubicacion_id), motivo: v.motivo })
        toast.success('Unidad reactivada en bodega')
      }
      setAction(null)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const isPending =
    updateMut.isPending ||
    asignarMut.isPending ||
    devolverMut.isPending ||
    repararMut.isPending ||
    bajaMut.isPending ||
    perdidaMut.isPending ||
    reactivarMut.isPending

  const esActivo = ['en_bodega', 'asignado', 'en_reparo'].includes(unidad.estado)
  const esTerminal = ['dado_de_baja', 'perdido'].includes(unidad.estado)

  const needsUbicacion = ['asignar', 'devolver', 'reparar', 'reactivar'].includes(action ?? '')
  const needsAsignado = action === 'asignar'
  const needsMotivo = ['reparar', 'baja', 'perdida', 'reactivar'].includes(action ?? '')

  const actionTitles: Record<Exclude<ActionKind, null>, string> = {
    asignar: 'Asignar equipo',
    devolver: 'Devolver a bodega',
    reparar: 'Enviar a reparo',
    baja: 'Dar de baja',
    perdida: 'Marcar como perdido',
    reactivar: 'Reactivar equipo',
    editar: 'Editar metadatos',
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={unidad.numero_serie}
        description={`${unidad.producto_nombre} (${unidad.producto_sku})`}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/unidades">
                <ArrowLeft className="h-4 w-4" />
                Volver
              </Link>
            </Button>
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={() => openAction('editar')}>
                <Pencil className="h-4 w-4" />
                Editar metadatos
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Estado</p>
            <div>
              <UnidadStatusBadge estado={unidad.estado} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Ubicación actual</p>
            <p className="text-sm font-medium">{unidad.ubicacion_actual_nombre || '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Asignado a</p>
            <p className="text-sm font-medium">{unidad.asignado_a || '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Código de activo</p>
            <p className="text-sm font-mono font-medium">{unidad.codigo_activo || '—'}</p>
          </CardContent>
        </Card>
      </div>

      {isAdmin && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Acciones disponibles</CardTitle>
            <CardDescription>
              Según el estado actual ({unidad.estado.replaceAll('_', ' ')})
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {esActivo && (
              <Button size="sm" onClick={() => openAction('asignar')}>
                <UserCheck className="h-4 w-4" />
                {unidad.estado === 'asignado' ? 'Reasignar' : 'Asignar'}
              </Button>
            )}
            {(unidad.estado === 'asignado' || unidad.estado === 'en_reparo') && (
              <Button size="sm" variant="outline" onClick={() => openAction('devolver')}>
                <CornerDownLeft className="h-4 w-4" />
                Devolver a bodega
              </Button>
            )}
            {(unidad.estado === 'en_bodega' || unidad.estado === 'asignado') && (
              <Button size="sm" variant="outline" onClick={() => openAction('reparar')}>
                <Wrench className="h-4 w-4" />
                Enviar a reparo
              </Button>
            )}
            {esActivo && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  onClick={() => openAction('baja')}
                >
                  <Ban className="h-4 w-4" />
                  Dar de baja
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  onClick={() => openAction('perdida')}
                >
                  <AlertTriangle className="h-4 w-4" />
                  Marcar perdida
                </Button>
              </>
            )}
            {esTerminal && (
              <Button size="sm" onClick={() => openAction('reactivar')}>
                <RotateCcw className="h-4 w-4" />
                Reactivar
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Información del equipo</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Fecha de ingreso</p>
            <p className="font-medium">{formatDate(unidad.fecha_ingreso)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Garantía hasta</p>
            <p className="font-medium">{formatDate(unidad.garantia_hasta)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Origen</p>
            <p className="font-medium">
              {unidad.factura_linea_id ? `Factura (línea #${unidad.factura_linea_id})` : 'Carga inicial'}
            </p>
          </div>
          <div className="sm:col-span-3">
            <p className="text-xs text-muted-foreground">Observaciones</p>
            <p>{unidad.observaciones || '—'}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Historial de movimientos ({historial.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {historial.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin movimientos registrados.</p>
          ) : (
            <div className="divide-y">
              {historial.map((m) => (
                <div key={m.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <MovimientoBadge tipo={m.tipo} />
                      <span className="text-xs text-muted-foreground">
                        {m.ubicacion_origen_nombre ?? '—'} → {m.ubicacion_destino_nombre ?? '—'}
                      </span>
                      {m.asignado_a && (
                        <span className="text-xs font-medium">· {m.asignado_a}</span>
                      )}
                    </div>
                    {m.motivo && <p className="text-xs text-muted-foreground">{m.motivo}</p>}
                  </div>
                  <div className="text-xs text-muted-foreground whitespace-nowrap">
                    {formatDateTime(m.fecha)} · @{m.usuario_username}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal editar metadatos */}
      <Dialog open={action === 'editar'} onOpenChange={(o) => !o && setAction(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Editar metadatos</DialogTitle>
          </DialogHeader>
          <form onSubmit={editForm.handleSubmit(handleEditSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Número de serie (no editable)</Label>
              <Input value={unidad.numero_serie} disabled className="font-mono" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-act">Código de activo</Label>
              <Input id="u-act" {...editForm.register('codigo_activo')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-gar">Garantía hasta</Label>
              <Input id="u-gar" type="date" {...editForm.register('garantia_hasta')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-obs">Observaciones</Label>
              <Textarea id="u-obs" rows={3} {...editForm.register('observaciones')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAction(null)}>Cancelar</Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal transiciones */}
      <Dialog open={Boolean(action && action !== 'editar')} onOpenChange={(o) => !o && setAction(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{action ? actionTitles[action] : ''}</DialogTitle>
          </DialogHeader>
          <form onSubmit={actionForm.handleSubmit(handleActionSubmit)} className="space-y-4">
            {needsUbicacion && (
              <div className="space-y-1.5">
                <Label>Ubicación destino</Label>
                <Controller
                  control={actionForm.control}
                  name="ubicacion_id"
                  render={({ field }) => (
                    <UbicacionSelect
                      ubicaciones={ubicaciones}
                      value={field.value ?? ''}
                      onValueChange={field.onChange}
                    />
                  )}
                />
                <FormFieldError message={actionForm.formState.errors.ubicacion_id?.message} />
              </div>
            )}

            {needsAsignado && (
              <div className="space-y-1.5">
                <Label htmlFor="act-asig">Asignado a</Label>
                <Input id="act-asig" placeholder="Nombre del responsable" {...actionForm.register('asignado_a')} />
              </div>
            )}

            {needsMotivo && (
              <div className="space-y-1.5">
                <Label htmlFor="act-mot">Motivo (obligatorio)</Label>
                <Textarea id="act-mot" rows={3} {...actionForm.register('motivo')} />
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAction(null)}>Cancelar</Button>
              <Button
                type="submit"
                variant={action === 'baja' || action === 'perdida' ? 'destructive' : 'default'}
                disabled={isPending}
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirmar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
