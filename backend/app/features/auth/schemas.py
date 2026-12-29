from pydantic import BaseModel

from app.features.usuarios.schemas import UsuarioRead


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioRead
