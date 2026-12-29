import { useMemo } from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select'
import { buildUbicacionesTree, flattenUbicacionesTree } from '@/shared/lib/ubicacionesTree'
import type { UbicacionRead } from '@/shared/api/types'

interface UbicacionSelectProps {
  ubicaciones: UbicacionRead[]
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  includeAllOption?: boolean
  allLabel?: string
  onlyActive?: boolean
  disabled?: boolean
  id?: string
}

export function UbicacionSelect({
  ubicaciones,
  value,
  onValueChange,
  placeholder = 'Selecciona una ubicación',
  includeAllOption = false,
  allLabel = 'Todas las ubicaciones',
  onlyActive = true,
  disabled = false,
  id,
}: UbicacionSelectProps) {
  const flatNodes = useMemo(() => {
    const filtered = onlyActive ? ubicaciones.filter((u) => u.activo) : ubicaciones
    return flattenUbicacionesTree(buildUbicacionesTree(filtered))
  }, [ubicaciones, onlyActive])

  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger id={id}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {includeAllOption && <SelectItem value="all">{allLabel}</SelectItem>}
        {flatNodes.map((node) => (
          <SelectItem key={node.id} value={String(node.id)}>
            <span style={{ paddingLeft: `${node.depth * 12}px` }} className="inline-flex items-center gap-1.5">
              {node.depth > 0 && <span className="text-muted-foreground">└</span>}
              <span>{node.nombre}</span>
              {!node.activo && <span className="text-xs text-muted-foreground">(inactiva)</span>}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
