from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, IntPK
from app.features.productos.models import Producto
from app.features.proveedores.models import Proveedor
from app.features.ubicaciones.models import Ubicacion


class EstadoFactura(StrEnum):
    abierta = "abierta"
    cerrada = "cerrada"
    anulada = "anulada"


class Factura(Base):
    __tablename__ = "facturas"
    __table_args__ = (
        CheckConstraint("estado IN ('abierta','cerrada','anulada')", name="ck_facturas_estado"),
        UniqueConstraint("proveedor_id", "numero_factura", name="uq_facturas_proveedor_numero"),
    )

    id: Mapped[IntPK]
    proveedor_id: Mapped[int] = mapped_column(ForeignKey("proveedores.id"), nullable=False)
    numero_factura: Mapped[str] = mapped_column(String(60), nullable=False)
    fecha_factura: Mapped[date | None] = mapped_column(Date)
    fecha_recepcion: Mapped[date | None] = mapped_column(Date)
    estado: Mapped[str] = mapped_column(
        String(20), nullable=False, default=EstadoFactura.abierta.value, server_default=EstadoFactura.abierta.value
    )
    moneda: Mapped[str] = mapped_column(String(3), nullable=False, default="USD", server_default="USD")
    observaciones: Mapped[str | None] = mapped_column(Text)
    creado_por: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    creada_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    cerrada_por: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id"), nullable=True)
    cerrada_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    anulada_por: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id"), nullable=True)
    anulada_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    motivo_anulacion: Mapped[str | None] = mapped_column(Text)

    proveedor: Mapped[Proveedor] = relationship("Proveedor", lazy="joined")
    lineas: Mapped[list["FacturaLinea"]] = relationship(
        "FacturaLinea",
        back_populates="factura",
        cascade="all, delete-orphan",
        order_by="FacturaLinea.id",
    )

    @property
    def proveedor_nombre(self) -> str:
        return self.proveedor.nombre if self.proveedor is not None else ""

    @property
    def total(self) -> Decimal:
        return sum((linea.subtotal for linea in self.lineas), Decimal("0"))


class FacturaLinea(Base):
    __tablename__ = "factura_lineas"
    __table_args__ = (
        CheckConstraint("cantidad > 0", name="ck_factura_lineas_cantidad"),
        CheckConstraint("costo_unitario >= 0", name="ck_factura_lineas_costo"),
    )

    id: Mapped[IntPK]
    factura_id: Mapped[int] = mapped_column(ForeignKey("facturas.id", ondelete="CASCADE"), nullable=False)
    producto_id: Mapped[int] = mapped_column(ForeignKey("productos.id"), nullable=False)
    cantidad: Mapped[int] = mapped_column(Integer, nullable=False)
    costo_unitario: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    ubicacion_destino_id: Mapped[int] = mapped_column(ForeignKey("ubicaciones.id"), nullable=False)
    observacion: Mapped[str | None] = mapped_column(Text)
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    factura: Mapped[Factura] = relationship("Factura", back_populates="lineas")
    producto: Mapped[Producto] = relationship("Producto", lazy="joined")
    ubicacion_destino: Mapped[Ubicacion] = relationship("Ubicacion", lazy="joined")
    series: Mapped[list["FacturaLineaSerie"]] = relationship(
        "FacturaLineaSerie",
        back_populates="linea",
        cascade="all, delete-orphan",
        order_by="FacturaLineaSerie.id",
    )

    @property
    def producto_sku(self) -> str:
        return self.producto.sku if self.producto is not None else ""

    @property
    def producto_nombre(self) -> str:
        return self.producto.nombre if self.producto is not None else ""

    @property
    def ubicacion_destino_nombre(self) -> str:
        return self.ubicacion_destino.nombre if self.ubicacion_destino is not None else ""

    @property
    def subtotal(self) -> Decimal:
        return self.costo_unitario * self.cantidad


class FacturaLineaSerie(Base):
    __tablename__ = "factura_linea_series"

    id: Mapped[IntPK]
    factura_linea_id: Mapped[int] = mapped_column(
        ForeignKey("factura_lineas.id", ondelete="CASCADE"), nullable=False
    )
    numero_serie: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)

    linea: Mapped[FacturaLinea] = relationship("FacturaLinea", back_populates="series")
