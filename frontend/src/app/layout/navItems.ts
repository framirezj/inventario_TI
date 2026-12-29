import {
  AlertTriangle,
  Boxes,
  Building2,
  Cpu,
  FileSpreadsheet,
  FolderKanban,
  LayoutDashboard,
  MapPin,
  Package,
  PackagePlus,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  adminOnly?: boolean
}

export interface NavGroup {
  title: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    title: 'Operación',
    items: [
      { label: 'Dashboard', to: '/', icon: LayoutDashboard },
      { label: 'Facturas', to: '/facturas', icon: FileSpreadsheet },
      { label: 'Stock', to: '/stock', icon: Boxes },
      { label: 'Bajo mínimo', to: '/stock/bajo-minimo', icon: AlertTriangle },
      { label: 'Unidades', to: '/unidades', icon: Cpu },
      { label: 'Carga inicial', to: '/inventario-inicial', icon: PackagePlus, adminOnly: true },
    ],
  },
  {
    title: 'Catálogo',
    items: [
      { label: 'Productos', to: '/catalogo/productos', icon: Package },
      { label: 'Categorías', to: '/catalogo/categorias', icon: FolderKanban },
      { label: 'Proveedores', to: '/catalogo/proveedores', icon: Building2 },
      { label: 'Ubicaciones', to: '/catalogo/ubicaciones', icon: MapPin },
    ],
  },
  {
    title: 'Administración',
    items: [{ label: 'Usuarios', to: '/usuarios', icon: Users, adminOnly: true }],
  },
]
