import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { KeyRound, Loader2, Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/shared/api/client'
import type { UsuarioCreate, UsuarioRead, UsuarioUpdate } from '@/shared/api/types'
import { getErrorMessage } from '@/shared/api/errors'
import { formatDateTime } from '@/shared/lib/format'
import { PageHeader } from '@/shared/components/PageHeader'
import { DataTable } from '@/shared/components/DataTable'
import { ActivoBadge, RolBadge } from '@/shared/components/StatusBadge'
import { FormFieldError } from '@/shared/components/FormFieldError'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'

const createSchema = z.object({
  username: z.string().trim().min(1, 'Requerido'),
  nombre: z.string().trim().min(1, 'Requerido'),
  pin: z.string().regex(/^\d{4}$/, 'Debe ser un PIN de 4 dígitos'),
  rol: z.enum(['admin', 'user']),
})

const editSchema = z.object({
  nombre: z.string().trim().min(1, 'Requerido'),
  rol: z.enum(['admin', 'user']),
  activo: z.boolean(),
})

const pinSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, 'Debe ser un PIN de 4 dígitos'),
})

export function UsuariosPage() {
  const qc = useQueryClient()
  const { data: usuarios = [], isLoading } = useQuery({
    queryKey: ['usuarios'],
    queryFn: () => api.get<UsuarioRead[]>('/usuarios'),
  })

  const createMut = useMutation({
    mutationFn: (data: UsuarioCreate) => api.post<UsuarioRead>('/usuarios', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['usuarios'] }),
  })
  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: number; data: UsuarioUpdate }) =>
      api.patch<UsuarioRead>(`/usuarios/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['usuarios'] }),
  })
  const pinMut = useMutation({
    mutationFn: ({ id, pin }: { id: number; pin: string }) =>
      api.patch<UsuarioRead>(`/usuarios/${id}/pin`, { pin }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['usuarios'] }),
  })

  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<UsuarioRead | null>(null)
  const [pinTarget, setPinTarget] = useState<UsuarioRead | null>(null)

  const createForm = useForm<z.infer<typeof createSchema>>({
    resolver: zodResolver(createSchema),
    defaultValues: { username: '', nombre: '', pin: '', rol: 'user' },
  })
  const editForm = useForm<z.infer<typeof editSchema>>({
    resolver: zodResolver(editSchema),
  })
  const pinForm = useForm<z.infer<typeof pinSchema>>({
    resolver: zodResolver(pinSchema),
    defaultValues: { pin: '' },
  })

  const handleCreate = async (v: z.infer<typeof createSchema>) => {
    try {
      await createMut.mutateAsync(v)
      toast.success('Usuario creado')
      setCreateOpen(false)
      createForm.reset()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handleEdit = async (v: z.infer<typeof editSchema>) => {
    if (!editing) return
    try {
      await updateMut.mutateAsync({ id: editing.id, data: v })
      toast.success('Usuario actualizado')
      setEditing(null)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const handlePin = async (v: z.infer<typeof pinSchema>) => {
    if (!pinTarget) return
    try {
      await pinMut.mutateAsync({ id: pinTarget.id, pin: v.pin })
      toast.success(`PIN actualizado para @${pinTarget.username}`)
      setPinTarget(null)
      pinForm.reset()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const columns = useMemo<ColumnDef<UsuarioRead>[]>(
    () => [
      { accessorKey: 'username', header: 'Usuario', cell: ({ row }) => <span className="font-mono font-medium">{row.original.username}</span> },
      { accessorKey: 'nombre', header: 'Nombre' },
      { accessorKey: 'rol', header: 'Rol', cell: ({ row }) => <RolBadge rol={row.original.rol} /> },
      { accessorKey: 'activo', header: 'Estado', cell: ({ row }) => <ActivoBadge activo={row.original.activo} /> },
      { accessorKey: 'creado_en', header: 'Creado', cell: ({ row }) => <span className="text-muted-foreground">{formatDateTime(row.original.creado_en)}</span> },
      {
        id: 'acciones',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              title="Editar"
              onClick={() => {
                setEditing(row.original)
                editForm.reset({
                  nombre: row.original.nombre,
                  rol: row.original.rol as 'admin' | 'user',
                  activo: row.original.activo,
                })
              }}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              title="Cambiar PIN"
              onClick={() => {
                setPinTarget(row.original)
                pinForm.reset({ pin: '' })
              }}
            >
              <KeyRound className="h-4 w-4" />
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <div>
      <PageHeader
        title="Usuarios"
        description="Gestión de accesos, roles y PIN de 4 dígitos (solo administradores)"
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Nuevo usuario
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={usuarios}
        isLoading={isLoading}
        searchPlaceholder="Buscar usuario..."
      />

      {/* Crear */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nuevo usuario</DialogTitle>
          </DialogHeader>
          <form onSubmit={createForm.handleSubmit(handleCreate)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Username</Label>
              <Input {...createForm.register('username')} />
              <FormFieldError message={createForm.formState.errors.username?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>Nombre</Label>
              <Input {...createForm.register('nombre')} />
              <FormFieldError message={createForm.formState.errors.nombre?.message} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>PIN (4 dígitos)</Label>
                <Input type="password" inputMode="numeric" maxLength={4} {...createForm.register('pin')} />
                <FormFieldError message={createForm.formState.errors.pin?.message} />
              </div>
              <div className="space-y-1.5">
                <Label>Rol</Label>
                <Controller
                  control={createForm.control}
                  name="rol"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="user">Solo lectura</SelectItem>
                        <SelectItem value="admin">Administrador</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={createMut.isPending}>
                {createMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Crear
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Editar */}
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Editar usuario @{editing?.username}</DialogTitle>
          </DialogHeader>
          <form onSubmit={editForm.handleSubmit(handleEdit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nombre</Label>
              <Input {...editForm.register('nombre')} />
              <FormFieldError message={editForm.formState.errors.nombre?.message} />
            </div>
            <div className="space-y-1.5">
              <Label>Rol</Label>
              <Controller
                control={editForm.control}
                name="rol"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user">Solo lectura</SelectItem>
                      <SelectItem value="admin">Administrador</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="flex items-center justify-between border rounded-md p-3">
              <Label className="cursor-pointer">Usuario activo</Label>
              <Controller
                control={editForm.control}
                name="activo"
                render={({ field }) => (
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                )}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
              <Button type="submit" disabled={updateMut.isPending}>
                {updateMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Cambiar PIN */}
      <Dialog open={Boolean(pinTarget)} onOpenChange={(o) => !o && setPinTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Cambiar PIN de @{pinTarget?.username}</DialogTitle>
          </DialogHeader>
          <form onSubmit={pinForm.handleSubmit(handlePin)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nuevo PIN (4 dígitos)</Label>
              <Input type="password" inputMode="numeric" maxLength={4} {...pinForm.register('pin')} />
              <FormFieldError message={pinForm.formState.errors.pin?.message} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPinTarget(null)}>Cancelar</Button>
              <Button type="submit" disabled={pinMut.isPending}>
                {pinMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Actualizar PIN
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
