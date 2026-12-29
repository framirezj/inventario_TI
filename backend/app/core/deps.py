from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import decodificar_token
from app.features.usuarios.models import RolUsuario, Usuario

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(token: Annotated[str, Depends(oauth2_scheme)], db: DbSession) -> Usuario:
    credenciales_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token inválido o expirado",
        headers={"WWW-Authenticate": "Bearer"},
    )
    payload = decodificar_token(token)
    if not payload or "sub" not in payload:
        raise credenciales_exc
    try:
        usuario_id = int(payload["sub"])
    except (TypeError, ValueError):
        raise credenciales_exc
    usuario = db.get(Usuario, usuario_id)
    if usuario is None or not usuario.activo:
        raise credenciales_exc
    return usuario


CurrentUser = Annotated[Usuario, Depends(get_current_user)]


def require_admin(current: CurrentUser) -> Usuario:
    if current.rol != RolUsuario.admin.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requiere rol admin para esta operación",
        )
    return current


AdminUser = Annotated[Usuario, Depends(require_admin)]
