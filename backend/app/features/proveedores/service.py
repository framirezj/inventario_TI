from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.db import transaccion
from app.core.errors import BadRequestError, NotFoundError
from app.features.proveedores.models import Proveedor
from app.features.proveedores.schemas import ProveedorCreate, ProveedorUpdate

_CAMPOS_OPCIONALES = ("nit", "contacto", "telefono", "email")


def _limpiar_opcional(valor: str | None) -> str | None:
    if valor is None:
        return None
    valor = valor.strip()
    return valor or None


def listar_proveedores(db: Session, activo: bool | None = None, q: str | None = None) -> list[Proveedor]:
    stmt = select(Proveedor).order_by(Proveedor.id)
    if activo is not None:
        stmt = stmt.where(Proveedor.activo == activo)
    if q:
        patron = f"%{q.strip()}%"
        stmt = stmt.where(or_(Proveedor.nombre.ilike(patron), Proveedor.nit.ilike(patron)))
    return list(db.scalars(stmt))


def obtener_proveedor(db: Session, proveedor_id: int) -> Proveedor:
    proveedor = db.get(Proveedor, proveedor_id)
    if proveedor is None:
        raise NotFoundError("Proveedor no encontrado")
    return proveedor


def crear_proveedor(db: Session, data: ProveedorCreate) -> Proveedor:
    nombre = data.nombre.strip()
    if not nombre:
        raise BadRequestError("El nombre del proveedor es obligatorio")
    proveedor = Proveedor(
        nombre=nombre,
        nit=_limpiar_opcional(data.nit),
        contacto=_limpiar_opcional(data.contacto),
        telefono=_limpiar_opcional(data.telefono),
        email=_limpiar_opcional(data.email),
        activo=True,
    )
    with transaccion(db):
        db.add(proveedor)
    db.refresh(proveedor)
    return proveedor


def actualizar_proveedor(db: Session, proveedor_id: int, data: ProveedorUpdate) -> Proveedor:
    proveedor = obtener_proveedor(db, proveedor_id)
    cambios = data.model_dump(exclude_unset=True)
    if "nombre" in cambios and cambios["nombre"] is not None:
        nombre = cambios["nombre"].strip()
        if not nombre:
            raise BadRequestError("El nombre del proveedor es obligatorio")
        proveedor.nombre = nombre
    for campo in _CAMPOS_OPCIONALES:
        if campo in cambios:
            setattr(proveedor, campo, _limpiar_opcional(cambios[campo]))
    if "activo" in cambios and cambios["activo"] is not None:
        proveedor.activo = cambios["activo"]
    with transaccion(db):
        db.add(proveedor)
    db.refresh(proveedor)
    return proveedor
