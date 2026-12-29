from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm

from app.core.deps import CurrentUser, DbSession
from app.core.responses import errores
from app.core.security import crear_access_token
from app.features.auth import service
from app.features.auth.schemas import TokenResponse
from app.features.usuarios.schemas import UsuarioRead

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Iniciar sesión (username + PIN)",
    description=(
        "Usa el flujo OAuth2 password (form-urlencoded) para que el botón Authorize de Swagger funcione. "
        "En el campo `password` va el PIN de 4 dígitos. Devuelve el JWT y los datos del usuario."
    ),
    responses=errores(401),
)
def login(db: DbSession, form_data: Annotated[OAuth2PasswordRequestForm, Depends()]):
    usuario = service.autenticar(db, form_data.username, form_data.password)
    if usuario is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario o PIN incorrecto",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = crear_access_token(usuario.id)
    return TokenResponse(access_token=token, token_type="bearer", usuario=UsuarioRead.model_validate(usuario))


@router.get(
    "/me",
    response_model=UsuarioRead,
    summary="Usuario autenticado actual",
    responses=errores(401),
)
def me(current: CurrentUser):
    return current
