from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.features.stock.schemas import MovimientoRead
from app.features.unidades.schemas import UnidadRead

EstadoInicialLiteral = Literal["en_bodega", "asignado", "en_reparo"]


class CargarUnidadInicialRequest(BaseModel):
    producto_id: int = Field(description="Debe ser un producto serializado")
    numero_serie: str = Field(min_length=1, max_length=120)
    ubicacion_id: int = Field(description="Ubicación donde se encuentra el equipo")
    estado: EstadoInicialLiteral = Field(
        default="en_bodega",
        description="Estado real del equipo al momento de la carga (no se permiten estados terminales)",
    )
    asignado_a: str | None = Field(
        default=None, max_length=150, description="Obligatorio si estado = 'asignado'"
    )
    codigo_activo: str | None = Field(default=None, max_length=80)
    garantia_hasta: date | None = None
    fecha_ingreso: date | None = Field(
        default=None, description="Si se omite, se usa la fecha de hoy"
    )
    observaciones: str | None = None
    motivo: str = Field(
        min_length=1,
        description="Motivo de la carga inicial (ej. 'Inventario físico inicial')",
        json_schema_extra={"examples": ["Inventario físico inicial"]},
    )


class CargarStockInicialRequest(BaseModel):
    producto_id: int = Field(description="Debe ser un producto por cantidad")
    ubicacion_id: int
    cantidad: int = Field(gt=0)
    motivo: str = Field(
        min_length=1,
        description="Motivo de la carga inicial (ej. 'Inventario físico inicial')",
        json_schema_extra={"examples": ["Inventario físico inicial"]},
    )


class CargarLoteRequest(BaseModel):
    unidades: list[CargarUnidadInicialRequest] = Field(default_factory=list)
    stock: list[CargarStockInicialRequest] = Field(default_factory=list)

    @model_validator(mode="after")
    def al_menos_un_item(self) -> "CargarLoteRequest":
        if not self.unidades and not self.stock:
            raise ValueError("El lote debe incluir al menos una unidad o un ítem de stock")
        return self


class CargarLoteResponse(BaseModel):
    unidades_creadas: list[UnidadRead]
    movimientos_creados: list[MovimientoRead]
