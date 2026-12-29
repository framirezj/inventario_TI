from fastapi import APIRouter, status

from app.core.deps import AdminUser, CurrentUser, DbSession
from app.core.responses import errores
from app.features.productos import service
from app.features.productos.schemas import ProductoCreate, ProductoRead, ProductoUpdate

router = APIRouter(prefix="/productos", tags=["productos"])


@router.get(
    "",
    response_model=list[ProductoRead],
    summary="Listar productos",
    description=(
        "Filtros opcionales: `activo` (bool), `q` (busca en nombre y SKU), `categoria_id` y "
        "`tipo_seguimiento` (`cantidad` | `serializado`)."
    ),
    responses=errores(401),
)
def listar_productos(
    db: DbSession,
    _: CurrentUser,
    activo: bool | None = None,
    q: str | None = None,
    categoria_id: int | None = None,
    tipo_seguimiento: str | None = None,
):
    return service.listar_productos(
        db,
        activo=activo,
        q=q,
        categoria_id=categoria_id,
        tipo_seguimiento=tipo_seguimiento,
    )


@router.get(
    "/{producto_id}",
    response_model=ProductoRead,
    summary="Obtener producto",
    responses=errores(401, 404),
)
def obtener_producto(producto_id: int, db: DbSession, _: CurrentUser):
    return service.obtener_producto(db, producto_id)


@router.post(
    "",
    response_model=ProductoRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear producto (solo admin)",
    description=(
        "`tipo_seguimiento` (`cantidad` o `serializado`) define cómo se controla su stock y no se puede "
        "cambiar después. Los productos no se borran: se desactivan con PATCH `activo=false`."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def crear_producto(data: ProductoCreate, db: DbSession, _: AdminUser):
    return service.crear_producto(db, data)


@router.patch(
    "/{producto_id}",
    response_model=ProductoRead,
    summary="Editar producto (solo admin)",
    description="No permite cambiar `tipo_seguimiento`. `stock_minimo` solo aplica a productos por cantidad.",
    responses=errores(400, 401, 403, 404, 409),
)
def actualizar_producto(producto_id: int, data: ProductoUpdate, db: DbSession, _: AdminUser):
    return service.actualizar_producto(db, producto_id, data)
