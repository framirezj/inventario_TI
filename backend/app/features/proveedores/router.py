from fastapi import APIRouter, status

from app.core.deps import AdminUser, CurrentUser, DbSession
from app.core.responses import errores
from app.features.proveedores import service
from app.features.proveedores.schemas import ProveedorCreate, ProveedorRead, ProveedorUpdate

router = APIRouter(prefix="/proveedores", tags=["proveedores"])


@router.get(
    "",
    response_model=list[ProveedorRead],
    summary="Listar proveedores",
    description="Filtros opcionales: `activo` (bool) y `q` (busca en nombre y NIT).",
    responses=errores(401),
)
def listar_proveedores(db: DbSession, _: CurrentUser, activo: bool | None = None, q: str | None = None):
    return service.listar_proveedores(db, activo=activo, q=q)


@router.get(
    "/{proveedor_id}",
    response_model=ProveedorRead,
    summary="Obtener proveedor",
    responses=errores(401, 404),
)
def obtener_proveedor(proveedor_id: int, db: DbSession, _: CurrentUser):
    return service.obtener_proveedor(db, proveedor_id)


@router.post(
    "",
    response_model=ProveedorRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear proveedor (solo admin)",
    responses=errores(400, 401, 403),
)
def crear_proveedor(data: ProveedorCreate, db: DbSession, _: AdminUser):
    return service.crear_proveedor(db, data)


@router.patch(
    "/{proveedor_id}",
    response_model=ProveedorRead,
    summary="Editar proveedor (solo admin)",
    description="Los proveedores no se borran: se desactivan con PATCH `activo=false`.",
    responses=errores(400, 401, 403, 404),
)
def actualizar_proveedor(proveedor_id: int, data: ProveedorUpdate, db: DbSession, _: AdminUser):
    return service.actualizar_proveedor(db, proveedor_id, data)
