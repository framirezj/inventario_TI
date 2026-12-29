from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class FacturaLineaSerieRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    numero_serie: str


class FacturaLineaRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    producto_id: int
    producto_sku: str
    producto_nombre: str
    cantidad: int
    costo_unitario: Decimal
    ubicacion_destino_id: int
    ubicacion_destino_nombre: str
    observacion: str | None
    subtotal: Decimal
    series: list[FacturaLineaSerieRead]


class FacturaResumen(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    proveedor_id: int
    proveedor_nombre: str
    numero_factura: str
    fecha_factura: date | None
    fecha_recepcion: date | None
    estado: str
    moneda: str
    total: Decimal
    creada_en: datetime
    cerrada_en: datetime | None
    anulada_en: datetime | None


class FacturaDetalle(FacturaResumen):
    observaciones: str | None
    creado_por: int
    cerrada_por: int | None
    anulada_por: int | None
    motivo_anulacion: str | None
    lineas: list[FacturaLineaRead]


class FacturaCreate(BaseModel):
    proveedor_id: int
    numero_factura: str = Field(min_length=1, max_length=60)
    fecha_factura: date | None = None
    fecha_recepcion: date | None = None
    moneda: str = Field(default="USD", min_length=3, max_length=3)
    observaciones: str | None = None


class FacturaUpdate(BaseModel):
    proveedor_id: int | None = None
    numero_factura: str | None = Field(default=None, min_length=1, max_length=60)
    fecha_factura: date | None = None
    fecha_recepcion: date | None = None
    moneda: str | None = Field(default=None, min_length=3, max_length=3)
    observaciones: str | None = None


class FacturaLineaCreate(BaseModel):
    producto_id: int
    cantidad: int = Field(gt=0)
    costo_unitario: Decimal = Field(ge=0)
    ubicacion_destino_id: int
    observacion: str | None = None
    series: list[str] = Field(
        default_factory=list,
        description="Números de serie (solo productos serializados; pueden agregarse luego).",
    )


class FacturaLineaUpdate(BaseModel):
    cantidad: int | None = Field(default=None, gt=0)
    costo_unitario: Decimal | None = Field(default=None, ge=0)
    ubicacion_destino_id: int | None = None
    observacion: str | None = None


class SeriesCreate(BaseModel):
    numeros: list[str] = Field(min_length=1, description="Números de serie a agregar a la línea")


class AnularFacturaRequest(BaseModel):
    motivo: str = Field(min_length=1)
