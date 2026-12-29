import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ChevronRight, Loader2, MapPin, Pencil, Plus, Power } from 'lucide-react'
import { toast } from 'sonner'
import { useCreateUbicacion, useUbicaciones, useUpdateUbicacion } from './api'
import { useAuth } from '@/features/auth/AuthContext'
import type { TipoUbicacion, UbicacionRead } from '@/shared/api/types'
import { buildUbicacionesTree, flattenUbicacionesTree } from '@/shared/lib/ubicacionesTree'
import { getErrorMessage } from '@/shared/api/errors'
import { PageHeader } from '@/shared/components/PageHeader'
import { ActivoBadge } from '@/shared/components/StatusBadge'
import { FormFieldError } from '@/shared/components/FormFieldError'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Badge } from '@/shared/components/ui/badge'
import { Card } from '@/shared/components/ui/card'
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'

const TIPOS: { value: TipoUbicacion; label: string }[] = [
  { value: 'bodega', label: 'Bodega' },
  { value: 'zona', label: 'Zona' },
  { value: 'estante', label: 'Estante' },
  { value: 'nivel', label: 'Nivel' },
  { value: 'piso', label: 'Piso' },
  { value: 'oficina', label: 'Oficina' },
  { value: 'escritorio', label: 'Escritorio' },
  { value: 'otro', label: 'Otro' },
]

const schema = z.object({
  codigo: z.string().trim().optional(),
  nombre: z.string().trim().min(1, 'El nombre es obligatorio'),
  tipo: z.enum(['bodega', 'zona', 'estante', 'nivel', 'oficina', 'piso', 'escritorio', 'otro']),
  parent_id: z.string().optional(),
})
type FormValues = z.infer<typeof schema>

export function UbicacionesPage() {
  const { isAdmin } = useAuth()
  const { data: ubicaciones = [], isLoading } = useUbicaciones()
  const createMut = useCreateUbicacion()
  const updateMut = useUpdateUbicacion()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<UbicacionRead | null>(null)

  const flatNodes = useMemo(
    () => flattenUbicacionesTree(buildUbicacionesTree(ubicaciones)),
    [ubicaciones],
  )

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { codigo: '', nombre: '', tipo: 'estante', parent_id: 'none' },
  })

  const openCreate = (parentId?: number) => {
    setEditing(null)
    form.reset({
      codigo: '',
      nombre: '',
      tipo: parentId ? 'nivel' : 'bodega',
      parent_id: parentId ? String(parentId) : 'none',
    })
    setDialogOpen(true)
  }

  const openEdit = (u: UbicacionRead) => {
    setEditing(u)
    form.reset({
      codigo: u.codigo ?? '',
      nombre: u.nombre,
      tipo: u.tipo as FormValues['tipo'],
      parent_id: u.parent_id ? String(u.parent_id) : 'none',
    })
    setDialogOpen(true)
  }

  const onSubmit = async (values: FormValues) => {
    const payload = {
      codigo: values.codigo || null,
      nombre: values.nombre,
      tipo: values.tipo,
      parent_id: values.parent_id && values.parent_id !== 'none' ? Number(values.parent_id) : null,
    }
    try {
      if (editing) {
        await updateMut.mutateAsync({ id: editing.id, data: payload })
        toast.success('Ubicación actualizada')
      } else {
        await createMut.mutateAsync(payload)
        toast.success('Ubicación creada')
      }
      setDialogOpen(false)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const toggleActivo = async (u: UbicacionRead) => {
    try {
      await updateMut.mutateAsync({ id: u.id, data: { activo: !u.activo } })
      toast.success(u.activo ? 'Ubicación desactivada' : 'Ubicación activada')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  return (
    <div>
      <PageHeader
        title="Ubicaciones"
        description="Árbol jerárquico de bodega, estantes, niveles, pisos y oficinas"
        actions={
          isAdmin && (
            <Button size="sm" onClick={() => openCreate()}>
              <Plus className="h-4 w-4" />
              Nueva ubicación
            </Button>
          )
        }
      />

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Cargando árbol...</div>
        ) : flatNodes.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No hay ubicaciones registradas.</div>
        ) : (
          <div className="divide-y">
            {flatNodes.map((node) => (
              <div
                key={node.id}
                className="flex items-center justify-between gap-4 px-4 py-2.5 hover:bg-muted/40 transition-colors"
              >
                <div
                  className="flex items-center gap-2 min-w-0"
                  style={{ paddingLeft: `${node.depth * 24}px` }}
                >
                  {node.depth > 0 ? (
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  ) : (
                    <MapPin className="h-4 w-4 text-primary shrink-0" />
                  )}
                  <span className="font-medium truncate">{node.nombre}</span>
                  {node.codigo && (
                    <span className="font-mono text-xs text-muted-foreground">({node.codigo})</span>
                  )}
                  <Badge variant="outline" className="capitalize">
                    {node.tipo}
                  </Badge>
                  {!node.activo && <ActivoBadge activo={false} />}
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => openCreate(node.id)}
                      title="Agregar sub-ubicación"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => openEdit(node)} title="Editar">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => toggleActivo(node)}
                      title={node.activo ? 'Desactivar' : 'Activar'}
                    >
                      <Power className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar ubicación' : 'Nueva ubicación'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ub-nombre">Nombre</Label>
              <Input id="ub-nombre" {...form.register('nombre')} />
              <FormFieldError message={form.formState.errors.nombre?.message} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ub-tipo">Tipo</Label>
                <Controller
                  control={form.control}
                  name="tipo"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="ub-tipo">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS.map((t) => (
                          <SelectItem key={t.value} value={t.value}>
                            {t.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ub-codigo">Código (opcional)</Label>
                <Input id="ub-codigo" placeholder="BOD-A1" {...form.register('codigo')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ub-parent">Ubicación padre</Label>
              <Controller
                control={form.control}
                name="parent_id"
                render={({ field }) => (
                  <Select value={field.value ?? 'none'} onValueChange={field.onChange}>
                    <SelectTrigger id="ub-parent">
                      <SelectValue placeholder="Raíz (sin padre)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Raíz (sin padre)</SelectItem>
                      {flatNodes
                        .filter((n) => !editing || n.id !== editing.id)
                        .map((n) => (
                          <SelectItem key={n.id} value={String(n.id)}>
                            {n.path}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createMut.isPending || updateMut.isPending}>
                {(createMut.isPending || updateMut.isPending) && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
