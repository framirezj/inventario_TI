import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { ColumnDef } from '@tanstack/react-table'
import { Loader2, Pencil, Plus, Power } from 'lucide-react'
import { toast } from 'sonner'
import { useCreateProveedor, useProveedores, useUpdateProveedor } from './api'
import { useAuth } from '@/features/auth/AuthContext'
import type { ProveedorRead } from '@/shared/api/types'
import { getErrorMessage } from '@/shared/api/errors'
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
  nit: z.string().trim().optional(),
  contacto: z.string().trim().optional(),
  telefono: z.string().trim().optional(),
  email: z.string().trim().email('Correo inválido').optional().or(z.literal('')),
})
type FormValues = z.infer<typeof schema>

export function ProveedoresPage() {
  const { isAdmin } = useAuth()
  const { data = [], isLoading } = useProveedores()
  const createMut = useCreateProveedor()
  const updateMut = useUpdateProveedor()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ProveedorRead | null>(null)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { nombre: '', nit: '', contacto: '', telefono: '', email: '' },
  })

  const openCreate = () => {
    setEditing(null)
    form.reset({ nombre: '', nit: '', contacto: '', telefono: '', email: '' })
    setDialogOpen(true)
  }

  const openEdit = (p: ProveedorRead) => {
    setEditing(p)
    form.reset({
      nombre: p.nombre,
      nit: p.nit ?? '',
      contacto: p.contacto ?? '',
      telefono: p.telefono ?? '',
      email: p.email ?? '',
    })
    setDialogOpen(true)
  }

  const onSubmit = async (values: FormValues) => {
    const payload = {
      nombre: values.nombre,
      nit: values.nit || null,
      contacto: values.contacto || null,
      telefono: values.telefono || null,
      email: values.email || null,
    }
    try {
      if (editing) {
        await updateMut.mutateAsync({ id: editing.id, data: payload })
        toast.success('Proveedor actualizado')
      } else {
        await createMut.mutateAsync(payload)
        toast.success('Proveedor creado')
      }
      setDialogOpen(false)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const toggleActivo = async (p: ProveedorRead) => {
    try {
      await updateMut.mutateAsync({ id: p.id, data: { activo: !p.activo } })
      toast.success(p.activo ? 'Proveedor desactivado' : 'Proveedor activado')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const columns = useMemo<ColumnDef<ProveedorRead>[]>(() => {
    const cols: ColumnDef<ProveedorRead>[] = [
      { accessorKey: 'nombre', header: 'Nombre', cell: ({ row }) => <span className="font-medium">{row.original.nombre}</span> },
      { accessorKey: 'nit', header: 'NIT / RUC', cell: ({ row }) => row.original.nit || '—' },
      { accessorKey: 'contacto', header: 'Contacto', cell: ({ row }) => row.original.contacto || '—' },
      { accessorKey: 'telefono', header: 'Teléfono', cell: ({ row }) => row.original.telefono || '—' },
      { accessorKey: 'email', header: 'Email', cell: ({ row }) => row.original.email || '—' },
      { accessorKey: 'activo', header: 'Estado', cell: ({ row }) => <ActivoBadge activo={row.original.activo} /> },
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
        title="Proveedores"
        description="Directorio de proveedores para facturas de compra"
        actions={
          isAdmin && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo proveedor
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder="Buscar por nombre o NIT..."
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar proveedor' : 'Nuevo proveedor'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="prov-nombre">Nombre</Label>
              <Input id="prov-nombre" {...form.register('nombre')} />
              <FormFieldError message={form.formState.errors.nombre?.message} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="prov-nit">NIT / RUC</Label>
                <Input id="prov-nit" {...form.register('nit')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prov-contacto">Contacto</Label>
                <Input id="prov-contacto" {...form.register('contacto')} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="prov-telefono">Teléfono</Label>
                <Input id="prov-telefono" {...form.register('telefono')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prov-email">Email</Label>
                <Input id="prov-email" type="email" {...form.register('email')} />
                <FormFieldError message={form.formState.errors.email?.message} />
              </div>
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
