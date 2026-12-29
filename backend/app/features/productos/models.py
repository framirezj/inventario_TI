from datetime import datetime
from enum import StrEnum

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, IntPK
from app.features.categorias.models import Categoria


class TipoSeguimiento(StrEnum):
    cantidad = "cantidad"
    serializado = "serializado"


class Producto(Base):
    __tablename__ = "productos"
    __table_args__ = (
        CheckConstraint(
            "tipo_seguimiento IN ('cantidad','serializado')", name="ck_productos_tipo_seguimiento"
        ),
        CheckConstraint("stock_minimo >= 0", name="ck_productos_stock_minimo"),
    )

    id: Mapped[IntPK]
    sku: Mapped[str] = mapped_column(String(60), unique=True, nullable=False, index=True)
    nombre: Mapped[str] = mapped_column(String(180), nullable=False)
    descripcion: Mapped[str | None] = mapped_column(Text)
    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id"), nullable=False)
    unidad_medida: Mapped[str] = mapped_column(
        String(40), nullable=False, default="unidad", server_default="unidad"
    )
    tipo_seguimiento: Mapped[str] = mapped_column(String(20), nullable=False)
    stock_minimo: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    actualizado_en: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, server_default=func.now(), onupdate=func.now()
    )

    categoria: Mapped[Categoria] = relationship("Categoria", lazy="joined")

    @property
    def categoria_nombre(self) -> str:
        return self.categoria.nombre if self.categoria is not None else ""
