import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { ColumnDef } from '@tanstack/react-table'
import { Loader2, Pencil, Plus, Power } from 'lucide-react'
import { toast } from 'sonner'
import { useCategorias, useCreateCategoria, useUpdateCategoria } from './api'
import { useAuth } from '@/features/auth/AuthContext'
import type { CategoriaRead } from '@/shared/api/types'
import { getErrorMessage } from '@/shared/api/errors'
import { formatDateTime } from '@/shared/lib/format'
import { PageHeader } from '@/shared/components/PageHeader'
import { DataTable } from '@/shared/components/DataTable'
import { ActivoBadge } from '@/shared/components/StatusBadge'
import { FormFieldError } from '@/shared/components/FormFieldError'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'

const schema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio'),
})
type FormValues = z.infer<typeof schema>

export function CategoriasPage() {
  const { isAdmin } = useAuth()
  const { data = [], isLoading } = useCategorias()
  const createMut = useCreateCategoria()
  const updateMut = useUpdateCategoria()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<CategoriaRead | null>(null)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { nombre: '' },
  })

  const openCreate = () => {
    setEditing(null)
    form.reset({ nombre: '' })
    setDialogOpen(true)
  }

  const openEdit = (cat: CategoriaRead) => {
    setEditing(cat)
    form.reset({ nombre: cat.nombre })
    setDialogOpen(true)
  }

  const onSubmit = async (values: FormValues) => {
    try {
      if (editing) {
        await updateMut.mutateAsync({ id: editing.id, data: values })
        toast.success('Categoría actualizada')
      } else {
        await createMut.mutateAsync(values)
        toast.success('Categoría creada')
      }
      setDialogOpen(false)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const toggleActivo = async (cat: CategoriaRead) => {
    try {
      await updateMut.mutateAsync({ id: cat.id, data: { activo: !cat.activo } })
      toast.success(cat.activo ? 'Categoría desactivada' : 'Categoría activada')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const columns = useMemo<ColumnDef<CategoriaRead>[]>(() => {
    const cols: ColumnDef<CategoriaRead>[] = [
      { accessorKey: 'id', header: 'ID', cell: ({ row }) => <span className="tabular-nums text-muted-foreground">{row.original.id}</span> },
      { accessorKey: 'nombre', header: 'Nombre', cell: ({ row }) => <span className="font-medium">{row.original.nombre}</span> },
      { accessorKey: 'activo', header: 'Estado', cell: ({ row }) => <ActivoBadge activo={row.original.activo} /> },
      { accessorKey: 'creado_en', header: 'Creada', cell: ({ row }) => <span className="text-muted-foreground">{formatDateTime(row.original.creado_en)}</span> },
    ]
    if (isAdmin) {
      cols.push({
        id: 'acciones',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" onClick={() => openEdit(row.original)} title="Editar">
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => toggleActivo(row.original)}
              title={row.original.activo ? 'Desactivar' : 'Activar'}
            >
              <Power className="h-4 w-4" />
            </Button>
          </div>
        ),
      })
    }
    return cols
  }, [isAdmin])

  return (
    <div>
      <PageHeader
        title="Categorías"
        description="Clasificación de productos del inventario"
        actions={
          isAdmin && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nueva categoría
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder="Buscar categoría..."
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar categoría' : 'Nueva categoría'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat-nombre">Nombre</Label>
              <Input id="cat-nombre" placeholder="Ej. Laptops" {...form.register('nombre')} />
              <FormFieldError message={form.formState.errors.nombre?.message} />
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
