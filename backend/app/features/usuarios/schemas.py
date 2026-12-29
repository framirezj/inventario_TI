from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class UsuarioRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    nombre: str
    rol: str
    activo: bool
    creado_en: datetime


class UsuarioCreate(BaseModel):
    username: str = Field(min_length=3, max_length=80)
    nombre: str = Field(min_length=1, max_length=150)
    pin: str = Field(pattern=r"^\d{4}$", description="PIN de 4 dígitos")
    rol: Literal["admin", "user"] = "user"


class UsuarioUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=150)
    rol: Literal["admin", "user"] | None = None
    activo: bool | None = None


class PinUpdate(BaseModel):
    pin: str = Field(pattern=r"^\d{4}$", description="Nuevo PIN de 4 dígitos")
