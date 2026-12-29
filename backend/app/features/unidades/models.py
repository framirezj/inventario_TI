from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, IntPK
from app.features.facturas.models import FacturaLinea
from app.features.productos.models import Producto
from app.features.ubicaciones.models import Ubicacion


class EstadoUnidad(StrEnum):
    en_bodega = "en_bodega"
    asignado = "asignado"
    en_reparo = "en_reparo"
    dado_de_baja = "dado_de_baja"
    perdido = "perdido"


class Unidad(Base):
    __tablename__ = "unidades"
    __table_args__ = (
        CheckConstraint(
            "estado IN ('en_bodega','asignado','en_reparo','dado_de_baja','perdido')",
            name="ck_unidades_estado",
        ),
        CheckConstraint(
            "estado IN ('dado_de_baja','perdido') OR ubicacion_actual_id IS NOT NULL",
            name="ck_unidades_ubicacion",
        ),
    )

    id: Mapped[IntPK]
    producto_id: Mapped[int] = mapped_column(ForeignKey("productos.id"), nullable=False)
    numero_serie: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    codigo_activo: Mapped[str | None] = mapped_column(String(80), unique=True, nullable=True)
    estado: Mapped[str] = mapped_column(
        String(20), nullable=False, default=EstadoUnidad.en_bodega.value, server_default=EstadoUnidad.en_bodega.value
    )
    ubicacion_actual_id: Mapped[int | None] = mapped_column(ForeignKey("ubicaciones.id"), nullable=True)
    asignado_a: Mapped[str | None] = mapped_column(String(150), nullable=True)
    factura_linea_id: Mapped[int | None] = mapped_column(ForeignKey("factura_lineas.id"), nullable=True)
    fecha_ingreso: Mapped[date] = mapped_column(Date, nullable=False, default=date.today, server_default=func.current_date())
    garantia_hasta: Mapped[date | None] = mapped_column(Date, nullable=True)
    observaciones: Mapped[str | None] = mapped_column(Text, nullable=True)
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    actualizado_en: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, server_default=func.now(), onupdate=func.now()
    )

    producto: Mapped[Producto] = relationship("Producto", lazy="joined")
    ubicacion_actual: Mapped[Ubicacion | None] = relationship("Ubicacion", lazy="joined", foreign_keys=[ubicacion_actual_id])
    factura_linea: Mapped[FacturaLinea | None] = relationship("FacturaLinea")

    @property
    def producto_sku(self) -> str:
        return self.producto.sku if self.producto is not None else ""

    @property
    def producto_nombre(self) -> str:
        return self.producto.nombre if self.producto is not None else ""

    @property
    def ubicacion_actual_nombre(self) -> str | None:
        return self.ubicacion_actual.nombre if self.ubicacion_actual is not None else None
