from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import transaccion
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.core.security import hash_pin
from app.features.usuarios.models import Usuario
from app.features.usuarios.schemas import UsuarioCreate, UsuarioUpdate


def listar_usuarios(db: Session) -> list[Usuario]:
    return list(db.scalars(select(Usuario).order_by(Usuario.id)))


def obtener_usuario(db: Session, usuario_id: int) -> Usuario:
    usuario = db.get(Usuario, usuario_id)
    if usuario is None:
        raise NotFoundError("Usuario no encontrado")
    return usuario


def crear_usuario(db: Session, data: UsuarioCreate) -> Usuario:
    username = data.username.strip()
    if len(username) < 3:
        raise BadRequestError("El username debe tener al menos 3 caracteres")
    if db.scalar(select(Usuario).where(Usuario.username == username)) is not None:
        raise ConflictError(f"El username '{username}' ya existe")

    usuario = Usuario(
        username=username,
        nombre=data.nombre.strip(),
        pin_hash=hash_pin(data.pin),
        rol=data.rol,
        activo=True,
    )
    with transaccion(db):
        db.add(usuario)
    db.refresh(usuario)
    return usuario


def actualizar_usuario(db: Session, usuario_id: int, data: UsuarioUpdate, actor: Usuario) -> Usuario:
    usuario = obtener_usuario(db, usuario_id)
    cambios = data.model_dump(exclude_unset=True)

    if usuario.id == actor.id:
        if cambios.get("activo") is False:
            raise BadRequestError("No puedes desactivar tu propio usuario")
        if cambios.get("rol") == "user":
            raise BadRequestError("No puedes quitarte el rol admin")

    if "nombre" in cambios and cambios["nombre"] is not None:
        usuario.nombre = cambios["nombre"].strip()
    if "rol" in cambios and cambios["rol"] is not None:
        usuario.rol = cambios["rol"]
    if "activo" in cambios and cambios["activo"] is not None:
        usuario.activo = cambios["activo"]

    with transaccion(db):
        db.add(usuario)
    db.refresh(usuario)
    return usuario


def cambiar_pin(db: Session, usuario_id: int, nuevo_pin: str) -> Usuario:
    usuario = obtener_usuario(db, usuario_id)
    usuario.pin_hash = hash_pin(nuevo_pin)
    with transaccion(db):
        db.add(usuario)
    db.refresh(usuario)
    return usuario
