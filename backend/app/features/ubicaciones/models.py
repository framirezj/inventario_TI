from datetime import datetime
from enum import StrEnum

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, String, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, IntPK


class TipoUbicacion(StrEnum):
    bodega = "bodega"
    zona = "zona"
    estante = "estante"
    nivel = "nivel"
    oficina = "oficina"
    piso = "piso"
    escritorio = "escritorio"
    otro = "otro"


class Ubicacion(Base):
    __tablename__ = "ubicaciones"
    __table_args__ = (
        CheckConstraint(
            "tipo IN ('bodega','zona','estante','nivel','oficina','piso','escritorio','otro')",
            name="ck_ubicaciones_tipo",
        ),
    )

    id: Mapped[IntPK]
    codigo: Mapped[str | None] = mapped_column(String(40), unique=True, nullable=True)
    nombre: Mapped[str] = mapped_column(String(120), nullable=False)
    tipo: Mapped[str] = mapped_column(String(20), nullable=False)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("ubicaciones.id"), nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    parent: Mapped["Ubicacion | None"] = relationship(
        "Ubicacion", remote_side="Ubicacion.id", lazy="joined"
    )

    @property
    def parent_nombre(self) -> str | None:
        return self.parent.nombre if self.parent is not None else None
