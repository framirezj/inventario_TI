from fastapi import APIRouter, status

from app.core.deps import AdminUser, CurrentUser, DbSession
from app.core.responses import errores
from app.features.ubicaciones import service
from app.features.ubicaciones.schemas import UbicacionCreate, UbicacionRead, UbicacionUpdate

router = APIRouter(prefix="/ubicaciones", tags=["ubicaciones"])


@router.get(
    "",
    response_model=list[UbicacionRead],
    summary="Listar ubicaciones (árbol plano)",
    description=(
        "Devuelve todas las ubicaciones con su `parent_id` y `parent_nombre` para que el frontend arme el árbol. "
        "Filtros opcionales: `activo`, `tipo`, `parent_id`."
    ),
    responses=errores(401),
)
def listar_ubicaciones(
    db: DbSession,
    _: CurrentUser,
    activo: bool | None = None,
    tipo: str | None = None,
    parent_id: int | None = None,
):
    return service.listar_ubicaciones(db, activo=activo, tipo=tipo, parent_id=parent_id)


@router.get(
    "/{ubicacion_id}",
    response_model=UbicacionRead,
    summary="Obtener ubicación",
    responses=errores(401, 404),
)
def obtener_ubicacion(ubicacion_id: int, db: DbSession, _: CurrentUser):
    return service.obtener_ubicacion(db, ubicacion_id)


@router.post(
    "",
    response_model=UbicacionRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear ubicación (solo admin)",
    description="`codigo` es opcional pero único si se envía. `parent_id` debe existir si se envía.",
    responses=errores(400, 401, 403, 404, 409),
)
def crear_ubicacion(data: UbicacionCreate, db: DbSession, _: AdminUser):
    return service.crear_ubicacion(db, data)


@router.patch(
    "/{ubicacion_id}",
    response_model=UbicacionRead,
    summary="Editar ubicación (solo admin)",
    description=(
        "No se permite que una ubicación sea padre de sí misma ni de uno de sus ancestros (evita ciclos). "
        "Las ubicaciones no se borran: se desactivan con PATCH `activo=false`."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def actualizar_ubicacion(ubicacion_id: int, data: UbicacionUpdate, db: DbSession, _: AdminUser):
    return service.actualizar_ubicacion(db, ubicacion_id, data)
