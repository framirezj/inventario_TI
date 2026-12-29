import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2, Moon, Package2, Sun } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from './AuthContext'
import { useTheme } from '@/app/theme/ThemeProvider'
import { getErrorMessage } from '@/shared/api/errors'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { FormFieldError } from '@/shared/components/FormFieldError'

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Ingresa tu usuario'),
  pin: z.string().regex(/^\d{4}$/, 'El PIN debe tener exactamente 4 dígitos'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export function LoginPage() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', pin: '' },
  })

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null)
    try {
      const usuario = await login(values.username, values.pin)
      toast.success(`Bienvenido, ${usuario.nombre}`)
      navigate('/', { replace: true })
    } catch (err) {
      setServerError(getErrorMessage(err))
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleTheme}
        className="absolute top-4 right-4"
        aria-label="Cambiar tema"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </Button>

      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Package2 className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Inventario Bodega TI</h1>
          <p className="text-sm text-muted-foreground">
            Ingresa tu usuario y PIN de 4 dígitos para continuar
          </p>
        </div>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Iniciar sesión</CardTitle>
            <CardDescription>Acceso al sistema de gestión de bodega</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="username">Usuario</Label>
                <Input
                  id="username"
                  autoComplete="username"
                  placeholder="admin"
                  {...register('username')}
                />
                <FormFieldError message={errors.username?.message} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pin">PIN (4 dígitos)</Label>
                <Input
                  id="pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="current-password"
                  placeholder="••••"
                  {...register('pin')}
                />
                <FormFieldError message={errors.pin?.message} />
              </div>

              {serverError && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {serverError}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Entrar
              </Button>
            </form>

            {import.meta.env.DEV && (
              <div className="mt-5 pt-4 border-t">
                <p className="text-xs text-muted-foreground mb-2">Acceso rápido (datos de prueba):</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setValue('username', 'admin')
                      setValue('pin', '1234')
                    }}
                  >
                    admin / 1234
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setValue('username', 'bodega')
                      setValue('pin', '5678')
                    }}
                  >
                    bodega / 5678
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
