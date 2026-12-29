import { Badge, type BadgeProps } from './ui/badge'
import type {
  EstadoFactura,
  EstadoUnidad,
  RolUsuario,
  TipoMovimiento,
  TipoSeguimiento,
} from '@/shared/api/types'

const facturaMap: Record<EstadoFactura, { label: string; variant: BadgeProps['variant'] }> = {
  abierta: { label: 'Abierta', variant: 'warning' },
  cerrada: { label: 'Cerrada', variant: 'success' },
  anulada: { label: 'Anulada', variant: 'destructive' },
}

export function FacturaStatusBadge({ estado }: { estado: EstadoFactura }) {
  const cfg = facturaMap[estado] ?? { label: estado, variant: 'outline' }
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>
}

const unidadMap: Record<EstadoUnidad, { label: string; variant: BadgeProps['variant'] }> = {
  en_bodega: { label: 'En bodega', variant: 'info' },
  asignado: { label: 'Asignado', variant: 'success' },
  en_reparo: { label: 'En reparo', variant: 'warning' },
  dado_de_baja: { label: 'Dado de baja', variant: 'destructive' },
  perdido: { label: 'Perdido', variant: 'destructive' },
}

export function UnidadStatusBadge({ estado }: { estado: EstadoUnidad }) {
  const cfg = unidadMap[estado] ?? { label: estado, variant: 'outline' }
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>
}

const movimientoMap: Record<TipoMovimiento, { label: string; variant: BadgeProps['variant'] }> = {
  entrada: { label: 'Entrada', variant: 'success' },
  salida: { label: 'Salida', variant: 'destructive' },
  transferencia: { label: 'Transferencia', variant: 'info' },
  ajuste: { label: 'Ajuste', variant: 'warning' },
  carga_inicial: { label: 'Carga inicial', variant: 'secondary' },
}

export function MovimientoBadge({ tipo }: { tipo: TipoMovimiento }) {
  const cfg = movimientoMap[tipo] ?? { label: tipo, variant: 'outline' }
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>
}

export function TipoSeguimientoBadge({ tipo }: { tipo: TipoSeguimiento }) {
  return tipo === 'serializado' ? (
    <Badge variant="info">Serializado</Badge>
  ) : (
    <Badge variant="secondary">Cantidad</Badge>
  )
}

export function ActivoBadge({ activo }: { activo: boolean }) {
  return activo ? (
    <Badge variant="success">Activo</Badge>
  ) : (
    <Badge variant="outline">Inactivo</Badge>
  )
}

export function RolBadge({ rol }: { rol: RolUsuario }) {
  return rol === 'admin' ? (
    <Badge variant="default">Admin</Badge>
  ) : (
    <Badge variant="secondary">Solo lectura</Badge>
  )
}
