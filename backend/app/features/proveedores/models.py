from datetime import datetime

from sqlalchemy import Boolean, DateTime, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, IntPK


class Proveedor(Base):
    __tablename__ = "proveedores"

    id: Mapped[IntPK]
    nombre: Mapped[str] = mapped_column(String(180), nullable=False)
    nit: Mapped[str | None] = mapped_column(String(40))
    contacto: Mapped[str | None] = mapped_column(String(150))
    telefono: Mapped[str | None] = mapped_column(String(40))
    email: Mapped[str | None] = mapped_column(String(150))
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
