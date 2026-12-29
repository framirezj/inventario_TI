from fastapi import APIRouter, status

from app.core.deps import AdminUser, CurrentUser, DbSession
from app.core.responses import errores
from app.features.categorias import service
from app.features.categorias.schemas import CategoriaCreate, CategoriaRead, CategoriaUpdate

router = APIRouter(prefix="/categorias", tags=["categorias"])


@router.get(
    "",
    response_model=list[CategoriaRead],
    summary="Listar categorías",
    description="Filtro opcional `activo`. Las categorías no se borran: se desactivan con PATCH `activo=false`.",
    responses=errores(401),
)
def listar_categorias(db: DbSession, _: CurrentUser, activo: bool | None = None):
    return service.listar_categorias(db, activo=activo)


@router.get(
    "/{categoria_id}",
    response_model=CategoriaRead,
    summary="Obtener categoría",
    responses=errores(401, 404),
)
def obtener_categoria(categoria_id: int, db: DbSession, _: CurrentUser):
    return service.obtener_categoria(db, categoria_id)


@router.post(
    "",
    response_model=CategoriaRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear categoría (solo admin)",
    responses=errores(400, 401, 403, 409),
)
def crear_categoria(data: CategoriaCreate, db: DbSession, _: AdminUser):
    return service.crear_categoria(db, data)


@router.patch(
    "/{categoria_id}",
    response_model=CategoriaRead,
    summary="Editar categoría (solo admin)",
    responses=errores(400, 401, 403, 404, 409),
)
def actualizar_categoria(categoria_id: int, data: CategoriaUpdate, db: DbSession, _: AdminUser):
    return service.actualizar_categoria(db, categoria_id, data)
