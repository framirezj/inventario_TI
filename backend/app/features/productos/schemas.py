from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

TipoSeguimientoLiteral = Literal["cantidad", "serializado"]


class ProductoCreate(BaseModel):
    sku: str = Field(min_length=1, max_length=60)
    nombre: str = Field(min_length=1, max_length=180)
    descripcion: str | None = None
    categoria_id: int
    unidad_medida: str = Field(default="unidad", min_length=1, max_length=40)
    tipo_seguimiento: TipoSeguimientoLiteral
    stock_minimo: int = Field(default=0, ge=0)


class ProductoUpdate(BaseModel):
    """El tipo_seguimiento no se puede cambiar después de crear el producto."""

    sku: str | None = Field(default=None, min_length=1, max_length=60)
    nombre: str | None = Field(default=None, min_length=1, max_length=180)
    descripcion: str | None = None
    categoria_id: int | None = None
    unidad_medida: str | None = Field(default=None, min_length=1, max_length=40)
    stock_minimo: int | None = Field(default=None, ge=0)
    activo: bool | None = None


class ProductoRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sku: str
    nombre: str
    descripcion: str | None
    categoria_id: int
    categoria_nombre: str
    unidad_medida: str
    tipo_seguimiento: str
    stock_minimo: int
    activo: bool
    creado_en: datetime
    actualizado_en: datetime | None
