import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthContext'
import { AppLayout } from '@/app/layout/AppLayout'
import { FullPageLoader } from '@/shared/components/LoadingSpinner'
import { LoginPage } from '@/features/auth/LoginPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { CategoriasPage } from '@/features/catalogo/CategoriasPage'
import { ProveedoresPage } from '@/features/catalogo/ProveedoresPage'
import { ProductosPage } from '@/features/catalogo/ProductosPage'
import { UbicacionesPage } from '@/features/catalogo/UbicacionesPage'
import { FacturasListPage } from '@/features/facturas/FacturasListPage'
import { FacturaNuevaPage } from '@/features/facturas/FacturaNuevaPage'
import { FacturaDetallePage } from '@/features/facturas/FacturaDetallePage'
import { StockPage } from '@/features/stock/StockPage'
import { StockBajoMinimoPage } from '@/features/stock/StockBajoMinimoPage'
import { KardexPage } from '@/features/stock/KardexPage'
import { UnidadesListPage } from '@/features/unidades/UnidadesListPage'
import { UnidadDetallePage } from '@/features/unidades/UnidadDetallePage'
import { InventarioInicialPage } from '@/features/inventario-inicial/InventarioInicialPage'
import { UsuariosPage } from '@/features/usuarios/UsuariosPage'

function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth()
  if (isLoading) return <FullPageLoader label="Verificando sesión..." />
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <Outlet />
}

function AdminRoute() {
  const { isAdmin } = useAuth()
  if (!isAdmin) return <Navigate to="/" replace />
  return <Outlet />
}

function PublicOnlyRoute() {
  const { isAuthenticated, isLoading } = useAuth()
  if (isLoading) return <FullPageLoader />
  if (isAuthenticated) return <Navigate to="/" replace />
  return <Outlet />
}

export const router = createBrowserRouter([
  {
    element: <PublicOnlyRoute />,
    children: [{ path: '/login', element: <LoginPage /> }],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <DashboardPage /> },
          { path: '/facturas', element: <FacturasListPage /> },
          { path: '/facturas/:id', element: <FacturaDetallePage /> },
          { path: '/stock', element: <StockPage /> },
          { path: '/stock/bajo-minimo', element: <StockBajoMinimoPage /> },
          { path: '/productos/:id/kardex', element: <KardexPage /> },
          { path: '/unidades', element: <UnidadesListPage /> },
          { path: '/unidades/:id', element: <UnidadDetallePage /> },
          { path: '/catalogo/productos', element: <ProductosPage /> },
          { path: '/catalogo/categorias', element: <CategoriasPage /> },
          { path: '/catalogo/proveedores', element: <ProveedoresPage /> },
          { path: '/catalogo/ubicaciones', element: <UbicacionesPage /> },
          {
            element: <AdminRoute />,
            children: [
              { path: '/facturas/nueva', element: <FacturaNuevaPage /> },
              { path: '/inventario-inicial', element: <InventarioInicialPage /> },
              { path: '/usuarios', element: <UsuariosPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
