from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import verify_pin
from app.features.usuarios.models import Usuario


def autenticar(db: Session, username: str, pin: str) -> Usuario | None:
    username = (username or "").strip()
    if not username or not pin:
        return None
    usuario = db.scalar(select(Usuario).where(Usuario.username == username))
    if usuario is None or not usuario.activo:
        return None
    if not verify_pin(pin, usuario.pin_hash):
        return None
    return usuario
