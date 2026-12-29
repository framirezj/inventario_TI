from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ProveedorCreate(BaseModel):
    nombre: str = Field(min_length=1, max_length=180)
    nit: str | None = Field(default=None, max_length=40)
    contacto: str | None = Field(default=None, max_length=150)
    telefono: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=150)


class ProveedorUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=180)
    nit: str | None = Field(default=None, max_length=40)
    contacto: str | None = Field(default=None, max_length=150)
    telefono: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=150)
    activo: bool | None = None


class ProveedorRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    nit: str | None
    contacto: str | None
    telefono: str | None
    email: str | None
    activo: bool
    creado_en: datetime
