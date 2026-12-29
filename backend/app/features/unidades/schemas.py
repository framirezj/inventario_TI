from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class UnidadRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    producto_id: int
    producto_sku: str
    producto_nombre: str
    numero_serie: str
    codigo_activo: str | None
    estado: str
    ubicacion_actual_id: int | None
    ubicacion_actual_nombre: str | None
    asignado_a: str | None
    factura_linea_id: int | None
    fecha_ingreso: date
    garantia_hasta: date | None
    observaciones: str | None
    creado_en: datetime
    actualizado_en: datetime | None


class UnidadUpdate(BaseModel):
    """Solo metadatos editables. `numero_serie` no se puede cambiar en v1 (campos extra → 422)."""

    model_config = ConfigDict(extra="forbid")

    codigo_activo: str | None = Field(default=None, max_length=80)
    garantia_hasta: date | None = None
    observaciones: str | None = None


class AsignarRequest(BaseModel):
    ubicacion_id: int
    asignado_a: str = Field(min_length=1, max_length=150)


class DevolverRequest(BaseModel):
    ubicacion_id: int


class RepararRequest(BaseModel):
    ubicacion_id: int
    motivo: str = Field(min_length=1)


class MotivoRequest(BaseModel):
    motivo: str = Field(min_length=1)


class ReactivarRequest(BaseModel):
    ubicacion_id: int
    motivo: str = Field(min_length=1)
