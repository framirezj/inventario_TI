from fastapi import APIRouter, status

from app.core.deps import AdminUser, DbSession
from app.core.responses import errores
from app.features.usuarios import service
from app.features.usuarios.schemas import PinUpdate, UsuarioCreate, UsuarioRead, UsuarioUpdate

router = APIRouter(prefix="/usuarios", tags=["usuarios"])


@router.get(
    "",
    response_model=list[UsuarioRead],
    summary="Listar usuarios (solo admin)",
    responses=errores(401, 403),
)
def listar_usuarios(db: DbSession, _: AdminUser):
    return service.listar_usuarios(db)


@router.get(
    "/{usuario_id}",
    response_model=UsuarioRead,
    summary="Obtener usuario (solo admin)",
    responses=errores(401, 403, 404),
)
def obtener_usuario(usuario_id: int, db: DbSession, _: AdminUser):
    return service.obtener_usuario(db, usuario_id)


@router.post(
    "",
    response_model=UsuarioRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear usuario (solo admin)",
    description="Crea una cuenta con username, nombre, PIN de 4 dígitos y rol (`admin` o `user`).",
    responses=errores(400, 401, 403, 409),
)
def crear_usuario(data: UsuarioCreate, db: DbSession, _: AdminUser):
    return service.crear_usuario(db, data)


@router.patch(
    "/{usuario_id}",
    response_model=UsuarioRead,
    summary="Editar nombre, rol o estado activo (solo admin)",
    description="Un admin no puede desactivarse a sí mismo ni quitarse su propio rol admin.",
    responses=errores(400, 401, 403, 404),
)
def actualizar_usuario(usuario_id: int, data: UsuarioUpdate, db: DbSession, admin: AdminUser):
    return service.actualizar_usuario(db, usuario_id, data, admin)


@router.patch(
    "/{usuario_id}/pin",
    response_model=UsuarioRead,
    summary="Cambiar PIN de un usuario (solo admin)",
    responses=errores(401, 403, 404),
)
def cambiar_pin(usuario_id: int, data: PinUpdate, db: DbSession, _: AdminUser):
    return service.cambiar_pin(db, usuario_id, data.pin)
