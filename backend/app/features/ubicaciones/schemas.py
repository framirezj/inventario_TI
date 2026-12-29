from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

TipoUbicacionLiteral = Literal[
    "bodega", "zona", "estante", "nivel", "oficina", "piso", "escritorio", "otro"
]


class UbicacionCreate(BaseModel):
    codigo: str | None = Field(default=None, max_length=40)
    nombre: str = Field(min_length=1, max_length=120)
    tipo: TipoUbicacionLiteral
    parent_id: int | None = None


class UbicacionUpdate(BaseModel):
    codigo: str | None = Field(default=None, max_length=40)
    nombre: str | None = Field(default=None, min_length=1, max_length=120)
    tipo: TipoUbicacionLiteral | None = None
    parent_id: int | None = None
    activo: bool | None = None


class UbicacionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    codigo: str | None
    nombre: str
    tipo: str
    parent_id: int | None
    parent_nombre: str | None
    activo: bool
    creado_en: datetime
