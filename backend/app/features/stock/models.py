from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    event,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, IntPK
from app.features.facturas.models import Factura
from app.features.productos.models import Producto
from app.features.ubicaciones.models import Ubicacion
from app.features.unidades.models import Unidad
from app.features.usuarios.models import Usuario


class TipoMovimiento(StrEnum):
    entrada = "entrada"
    salida = "salida"
    transferencia = "transferencia"
    ajuste = "ajuste"
    carga_inicial = "carga_inicial"


class MovimientoInmutableError(RuntimeError):
    """Los movimientos (kardex) son append-only: no se pueden modificar ni eliminar."""


class Movimiento(Base):
    """Kardex inmutable. Cada fila representa una entrada, salida, transferencia, ajuste o carga inicial."""

    __tablename__ = "movimientos"
    __table_args__ = (
        CheckConstraint(
            "tipo IN ('entrada','salida','transferencia','ajuste','carga_inicial')",
            name="ck_movimientos_tipo",
        ),
        CheckConstraint("cantidad > 0", name="ck_movimientos_cantidad"),
        CheckConstraint(
            "("
            "(tipo = 'entrada' AND ubicacion_origen_id IS NULL AND ubicacion_destino_id IS NOT NULL AND factura_id IS NOT NULL) OR "
            "(tipo = 'salida' AND ubicacion_origen_id IS NOT NULL AND ubicacion_destino_id IS NULL AND factura_id IS NULL) OR "
            "(tipo = 'transferencia' AND ubicacion_origen_id IS NOT NULL AND ubicacion_destino_id IS NOT NULL AND factura_id IS NULL) OR "
            "(tipo = 'ajuste' AND factura_id IS NULL AND motivo IS NOT NULL AND ("
            "(ubicacion_destino_id IS NOT NULL AND ubicacion_origen_id IS NULL) OR "
            "(ubicacion_origen_id IS NOT NULL AND ubicacion_destino_id IS NULL))) OR "
            "(tipo = 'carga_inicial' AND ubicacion_origen_id IS NULL AND ubicacion_destino_id IS NOT NULL "
            "AND factura_id IS NULL AND motivo IS NOT NULL)"
            ")",
            name="ck_movimientos_reglas_tipo",
        ),
    )

    id: Mapped[IntPK]
    tipo: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    producto_id: Mapped[int] = mapped_column(ForeignKey("productos.id"), nullable=False, index=True)
    unidad_id: Mapped[int | None] = mapped_column(ForeignKey("unidades.id"), nullable=True, index=True)
    cantidad: Mapped[int] = mapped_column(Integer, nullable=False)
    ubicacion_origen_id: Mapped[int | None] = mapped_column(ForeignKey("ubicaciones.id"), nullable=True)
    ubicacion_destino_id: Mapped[int | None] = mapped_column(ForeignKey("ubicaciones.id"), nullable=True)
    factura_id: Mapped[int | None] = mapped_column(ForeignKey("facturas.id"), nullable=True)
    asignado_a: Mapped[str | None] = mapped_column(String(150), nullable=True)
    motivo: Mapped[str | None] = mapped_column(Text, nullable=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), nullable=False)
    fecha: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    producto: Mapped[Producto] = relationship("Producto", lazy="joined")
    unidad: Mapped[Unidad | None] = relationship("Unidad", lazy="joined")
    ubicacion_origen: Mapped[Ubicacion | None] = relationship(
        "Ubicacion", lazy="joined", foreign_keys=[ubicacion_origen_id]
    )
    ubicacion_destino: Mapped[Ubicacion | None] = relationship(
        "Ubicacion", lazy="joined", foreign_keys=[ubicacion_destino_id]
    )
    factura: Mapped[Factura | None] = relationship("Factura", lazy="joined")
    usuario: Mapped[Usuario] = relationship("Usuario", lazy="joined")

    @property
    def producto_sku(self) -> str:
        return self.producto.sku if self.producto is not None else ""

    @property
    def producto_nombre(self) -> str:
        return self.producto.nombre if self.producto is not None else ""

    @property
    def unidad_numero_serie(self) -> str | None:
        return self.unidad.numero_serie if self.unidad is not None else None

    @property
    def ubicacion_origen_nombre(self) -> str | None:
        return self.ubicacion_origen.nombre if self.ubicacion_origen is not None else None

    @property
    def ubicacion_destino_nombre(self) -> str | None:
        return self.ubicacion_destino.nombre if self.ubicacion_destino is not None else None

    @property
    def factura_numero(self) -> str | None:
        return self.factura.numero_factura if self.factura is not None else None

    @property
    def usuario_username(self) -> str | None:
        return self.usuario.username if self.usuario is not None else None


@event.listens_for(Movimiento, "before_update")
def _bloquear_update_movimiento(mapper, connection, target) -> None:  # noqa: ARG001
    raise MovimientoInmutableError(
        "Los movimientos son inmutables: no se pueden modificar. Registra un movimiento nuevo."
    )


@event.listens_for(Movimiento, "before_delete")
def _bloquear_delete_movimiento(mapper, connection, target) -> None:  # noqa: ARG001
    raise MovimientoInmutableError(
        "Los movimientos son inmutables: no se pueden eliminar. Registra un movimiento nuevo."
    )


class Existencia(Base):
    """Saldo actual por producto y ubicación. Es caché del kardex: solo se modifica vía registrar_movimiento."""

    __tablename__ = "existencias"
    __table_args__ = (CheckConstraint("cantidad >= 0", name="ck_existencias_cantidad"),)

    producto_id: Mapped[int] = mapped_column(ForeignKey("productos.id"), primary_key=True)
    ubicacion_id: Mapped[int] = mapped_column(ForeignKey("ubicaciones.id"), primary_key=True)
    cantidad: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    actualizado_en: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, server_default=func.now(), onupdate=func.now()
    )

    producto: Mapped[Producto] = relationship("Producto", lazy="joined")
    ubicacion: Mapped[Ubicacion] = relationship("Ubicacion", lazy="joined")

    @property
    def producto_sku(self) -> str:
        return self.producto.sku if self.producto is not None else ""

    @property
    def producto_nombre(self) -> str:
        return self.producto.nombre if self.producto is not None else ""

    @property
    def tipo_seguimiento(self) -> str:
        return self.producto.tipo_seguimiento if self.producto is not None else ""

    @property
    def ubicacion_nombre(self) -> str:
        return self.ubicacion.nombre if self.ubicacion is not None else ""

    @property
    def ubicacion_tipo(self) -> str:
        return self.ubicacion.tipo if self.ubicacion is not None else ""
