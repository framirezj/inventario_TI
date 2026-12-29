import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { ColumnDef } from '@tanstack/react-table'
import { History, Loader2, Pencil, Plus, Power } from 'lucide-react'
import { toast } from 'sonner'
import {
  useCategorias,
  useCreateProducto,
  useProductos,
  useUpdateProducto,
} from './api'
import { useAuth } from '@/features/auth/AuthContext'
import type { ProductoRead, TipoSeguimiento } from '@/shared/api/types'
import { getErrorMessage } from '@/shared/api/errors'
import { PageHeader } from '@/shared/components/PageHeader'
import { DataTable } from '@/shared/components/DataTable'
import { ActivoBadge, TipoSeguimientoBadge } from '@/shared/components/StatusBadge'
import { FormFieldError } from '@/shared/components/FormFieldError'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Textarea } from '@/shared/components/ui/textarea'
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

const schema = z.object({
  sku: z.string().trim().min(1, 'El SKU es obligatorio'),
  nombre: z.string().trim().min(1, 'El nombre es obligatorio'),
  descripcion: z.string().trim().optional(),
  categoria_id: z.string().min(1, 'Selecciona una categoría'),
  unidad_medida: z.string().trim().min(1, 'Requerido'),
  tipo_seguimiento: z.enum(['cantidad', 'serializado']),
  stock_minimo: z.coerce.number().int().min(0, 'Debe ser >= 0'),
})
type FormValues = z.infer<typeof schema>

export function ProductosPage() {
  const { isAdmin } = useAuth()
  const [filterTipo, setFilterTipo] = useState<string>('all')
  const [filterCategoria, setFilterCategoria] = useState<string>('all')

  const { data: categorias = [] } = useCategorias()
  const { data: productos = [], isLoading } = useProductos({
    tipo_seguimiento: filterTipo === 'all' ? undefined : (filterTipo as TipoSeguimiento),
    categoria_id: filterCategoria === 'all' ? undefined : Number(filterCategoria),
  })

  const createMut = useCreateProducto()
  const updateMut = useUpdateProducto()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ProductoRead | null>(null)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      sku: '',
      nombre: '',
      descripcion: '',
      categoria_id: '',
      unidad_medida: 'unidad',
      tipo_seguimiento: 'cantidad',
      stock_minimo: 0,
    },
  })

  const openCreate = () => {
    setEditing(null)
    form.reset({
      sku: '',
      nombre: '',
      descripcion: '',
      categoria_id: '',
      unidad_medida: 'unidad',
      tipo_seguimiento: 'cantidad',
      stock_minimo: 0,
    })
    setDialogOpen(true)
  }

  const openEdit = (p: ProductoRead) => {
    setEditing(p)
    form.reset({
      sku: p.sku,
      nombre: p.nombre,
      descripcion: p.descripcion ?? '',
      categoria_id: String(p.categoria_id),
      unidad_medida: p.unidad_medida,
      tipo_seguimiento: p.tipo_seguimiento as 'cantidad' | 'serializado',
      stock_minimo: p.stock_minimo,
    })
    setDialogOpen(true)
  }

  const onSubmit = async (values: FormValues) => {
    try {
      if (editing) {
        await updateMut.mutateAsync({
          id: editing.id,
          data: {
            sku: values.sku,
            nombre: values.nombre,
            descripcion: values.descripcion || null,
            categoria_id: Number(values.categoria_id),
            unidad_medida: values.unidad_medida,
            stock_minimo: values.stock_minimo,
          },
        })
        toast.success('Producto actualizado')
      } else {
        await createMut.mutateAsync({
          sku: values.sku,
          nombre: values.nombre,
          descripcion: values.descripcion || null,
          categoria_id: Number(values.categoria_id),
          unidad_medida: values.unidad_medida,
          tipo_seguimiento: values.tipo_seguimiento,
          stock_minimo: values.stock_minimo,
        })
        toast.success('Producto creado')
      }
      setDialogOpen(false)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const toggleActivo = async (p: ProductoRead) => {
    try {
      await updateMut.mutateAsync({ id: p.id, data: { activo: !p.activo } })
      toast.success(p.activo ? 'Producto desactivado' : 'Producto activado')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const categoriasMap = useMemo(() => {
    const map = new Map<number, string>()
    for (const c of categorias) map.set(c.id, c.nombre)
    return map
  }, [categorias])

  const columns = useMemo<ColumnDef<ProductoRead>[]>(() => {
    const cols: ColumnDef<ProductoRead>[] = [
      { accessorKey: 'sku', header: 'SKU', cell: ({ row }) => <span className="font-mono text-xs">{row.original.sku}</span> },
      { accessorKey: 'nombre', header: 'Nombre', cell: ({ row }) => <span className="font-medium">{row.original.nombre}</span> },
      {
        accessorKey: 'categoria_id',
        header: 'Categoría',
        cell: ({ row }) => categoriasMap.get(row.original.categoria_id) ?? '—',
      },
      {
        accessorKey: 'tipo_seguimiento',
        header: 'Seguimiento',
        cell: ({ row }) => <TipoSeguimientoBadge tipo={row.original.tipo_seguimiento} />,
      },
      {
        accessorKey: 'stock_minimo',
        header: 'Stock mín.',
        cell: ({ row }) => <span className="tabular-nums">{row.original.stock_minimo}</span>,
      },
      { accessorKey: 'activo', header: 'Estado', cell: ({ row }) => <ActivoBadge activo={row.original.activo} /> },
      {
        id: 'acciones',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="icon-sm" title="Ver kardex">
              <Link to={`/productos/${row.original.id}/kardex`}>
                <History className="h-4 w-4" />
              </Link>
            </Button>
            {isAdmin && (
              <>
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
              </>
            )}
          </div>
        ),
      },
    ]
    return cols
  }, [isAdmin, categoriasMap])

  return (
    <div>
      <PageHeader
        title="Productos"
        description="Catálogo de equipos serializados y consumibles por cantidad"
        actions={
          isAdmin && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo producto
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        data={productos}
        isLoading={isLoading}
        searchPlaceholder="Buscar por nombre o SKU..."
        toolbar={
          <>
            <Select value={filterTipo} onValueChange={setFilterTipo}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los tipos</SelectItem>
                <SelectItem value="serializado">Serializado</SelectItem>
                <SelectItem value="cantidad">Cantidad</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterCategoria} onValueChange={setFilterCategoria}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las categorías</SelectItem>
                {categorias.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar producto' : 'Nuevo producto'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="prod-sku">SKU</Label>
                <Input id="prod-sku" placeholder="LAP-T14" {...form.register('sku')} />
                <FormFieldError message={form.formState.errors.sku?.message} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-tipo">Tipo de seguimiento</Label>
                <Controller
                  control={form.control}
                  name="tipo_seguimiento"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={Boolean(editing)}
                    >
                      <SelectTrigger id="prod-tipo">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cantidad">Cantidad (consumible)</SelectItem>
                        <SelectItem value="serializado">Serializado (equipo)</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                {editing && (
                  <p className="text-[11px] text-muted-foreground">No editable después de crear.</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-nombre">Nombre</Label>
              <Input id="prod-nombre" {...form.register('nombre')} />
              <FormFieldError message={form.formState.errors.nombre?.message} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="prod-cat">Categoría</Label>
                <Controller
                  control={form.control}
                  name="categoria_id"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="prod-cat">
                        <SelectValue placeholder="Selecciona..." />
                      </SelectTrigger>
                      <SelectContent>
                        {categorias
                          .filter((c) => c.activo || String(c.id) === field.value)
                          .map((c) => (
                            <SelectItem key={c.id} value={String(c.id)}>
                              {c.nombre}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <FormFieldError message={form.formState.errors.categoria_id?.message} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-min">Stock mín.</Label>
                <Input id="prod-min" type="number" min={0} {...form.register('stock_minimo')} />
                <FormFieldError message={form.formState.errors.stock_minimo?.message} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-unidad">Unidad de medida</Label>
              <Input id="prod-unidad" {...form.register('unidad_medida')} />
              <FormFieldError message={form.formState.errors.unidad_medida?.message} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-desc">Descripción</Label>
              <Textarea id="prod-desc" rows={2} {...form.register('descripcion')} />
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
