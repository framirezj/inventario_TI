import { Link, useNavigate } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useCreateFactura } from './api'
import { useProveedores } from '@/features/catalogo/api'
import { getErrorMessage } from '@/shared/api/errors'
import { todayISO } from '@/shared/lib/format'
import { PageHeader } from '@/shared/components/PageHeader'
import { FormFieldError } from '@/shared/components/FormFieldError'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Textarea } from '@/shared/components/ui/textarea'
import { Card, CardContent } from '@/shared/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'

const schema = z.object({
  proveedor_id: z.string().min(1, 'Selecciona un proveedor'),
  numero_factura: z.string().trim().min(1, 'El número de factura es obligatorio'),
  fecha_factura: z.string().optional(),
  fecha_recepcion: z.string().optional(),
  moneda: z.string().trim().min(1),
  observaciones: z.string().trim().optional(),
})
type FormValues = z.infer<typeof schema>

export function FacturaNuevaPage() {
  const navigate = useNavigate()
  const { data: proveedores = [] } = useProveedores({ activo: true })
  const createMut = useCreateFactura()

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      proveedor_id: '',
      numero_factura: '',
      fecha_factura: todayISO(),
      fecha_recepcion: todayISO(),
      moneda: 'USD',
      observaciones: '',
    },
  })

  const onSubmit = async (values: FormValues) => {
    try {
      const created = await createMut.mutateAsync({
        proveedor_id: Number(values.proveedor_id),
        numero_factura: values.numero_factura,
        fecha_factura: values.fecha_factura || null,
        fecha_recepcion: values.fecha_recepcion || null,
        moneda: values.moneda,
        observaciones: values.observaciones || null,
      })
      toast.success(`Factura ${created.numero_factura} creada en estado abierta`)
      navigate(`/facturas/${created.id}`, { replace: true })
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Nueva factura"
        description="Se creará en estado abierta sin afectar stock hasta que la cierres"
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/facturas">
              <ArrowLeft className="h-4 w-4" />
              Volver
            </Link>
          </Button>
        }
      />

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="fac-prov">Proveedor</Label>
                <Controller
                  control={form.control}
                  name="proveedor_id"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="fac-prov">
                        <SelectValue placeholder="Selecciona un proveedor" />
                      </SelectTrigger>
                      <SelectContent>
                        {proveedores.map((p) => (
                          <SelectItem key={p.id} value={String(p.id)}>
                            {p.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <FormFieldError message={form.formState.errors.proveedor_id?.message} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fac-num">Número de factura</Label>
                <Input id="fac-num" placeholder="F-0100" {...form.register('numero_factura')} />
                <FormFieldError message={form.formState.errors.numero_factura?.message} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="fac-fecha">Fecha factura</Label>
                <Input id="fac-fecha" type="date" {...form.register('fecha_factura')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fac-recep">Fecha recepción</Label>
                <Input id="fac-recep" type="date" {...form.register('fecha_recepcion')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fac-moneda">Moneda</Label>
                <Input id="fac-moneda" {...form.register('moneda')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fac-obs">Observaciones</Label>
              <Textarea id="fac-obs" rows={3} {...form.register('observaciones')} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" asChild>
                <Link to="/facturas">Cancelar</Link>
              </Button>
              <Button type="submit" disabled={createMut.isPending}>
                {createMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Crear factura y agregar líneas
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
