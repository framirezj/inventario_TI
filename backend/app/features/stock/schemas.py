from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class MovimientoRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tipo: str = Field(description="entrada | salida | transferencia | ajuste | carga_inicial")
    producto_id: int
    producto_sku: str
    producto_nombre: str
    unidad_id: int | None
    unidad_numero_serie: str | None
    cantidad: int
    ubicacion_origen_id: int | None
    ubicacion_origen_nombre: str | None
    ubicacion_destino_id: int | None
    ubicacion_destino_nombre: str | None
    factura_id: int | None
    factura_numero: str | None
    asignado_a: str | None
    motivo: str | None
    usuario_id: int
    usuario_username: str | None
    fecha: datetime


class ExistenciaRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    producto_id: int
    producto_sku: str
    producto_nombre: str
    tipo_seguimiento: str
    ubicacion_id: int
    ubicacion_nombre: str
    ubicacion_tipo: str
    cantidad: int
    actualizado_en: datetime | None


class ProductoBajoMinimoRead(BaseModel):
    producto_id: int
    sku: str
    nombre: str
    unidad_medida: str
    stock_minimo: int
    stock_total: int = Field(description="Suma de existencias del producto en todas las ubicaciones")
    faltante: int = Field(description="Cuántas unidades faltan para alcanzar el stock_minimo")


class TransferenciaRequest(BaseModel):
    producto_id: int
    ubicacion_origen_id: int
    ubicacion_destino_id: int = Field(description="Puede ser la misma que el origen")
    cantidad: int = Field(gt=0)
    motivo: str | None = Field(default=None, max_length=500)


class SalidaRequest(BaseModel):
    producto_id: int
    ubicacion_id: int = Field(description="Ubicación desde la que sale el stock")
    cantidad: int = Field(gt=0)
    asignado_a: str | None = Field(default=None, max_length=150, description="Responsable o receptor de la salida")
    motivo: str | None = Field(default=None, max_length=500)


class AjusteRequest(BaseModel):
    producto_id: int
    ubicacion_id: int
    delta: int = Field(
        description="Positivo suma stock en la ubicación; negativo lo resta. No puede ser 0.",
        json_schema_extra={"examples": [-2]},
    )
    motivo: str = Field(min_length=1, max_length=500, description="Obligatorio: explica el ajuste")

    @field_validator("delta")
    @classmethod
    def delta_no_cero(cls, valor: int) -> int:
        if valor == 0:
            raise ValueError("El ajuste no puede ser 0")
        return valor
