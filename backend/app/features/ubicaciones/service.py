from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import transaccion
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.features.ubicaciones.models import Ubicacion
from app.features.ubicaciones.schemas import UbicacionCreate, UbicacionUpdate


def _limpiar_codigo(codigo: str | None) -> str | None:
    if codigo is None:
        return None
    codigo = codigo.strip()
    return codigo or None


def _validar_codigo_disponible(db: Session, codigo: str | None, excluir_id: int | None = None) -> None:
    if codigo is None:
        return
    stmt = select(Ubicacion).where(Ubicacion.codigo == codigo)
    if excluir_id is not None:
        stmt = stmt.where(Ubicacion.id != excluir_id)
    if db.scalar(stmt) is not None:
        raise ConflictError(f"Ya existe una ubicación con el código '{codigo}'")


def _validar_sin_ciclo(db: Session, ubicacion_id: int, nuevo_parent_id: int | None) -> None:
    actual = nuevo_parent_id
    visitados: set[int] = set()
    while actual is not None:
        if actual == ubicacion_id:
            raise BadRequestError(
                "No se puede asignar como padre a la propia ubicación ni a uno de sus descendientes"
            )
        if actual in visitados:
            break
        visitados.add(actual)
        padre = db.get(Ubicacion, actual)
        if padre is None:
            raise NotFoundError(f"Ubicación padre {actual} no encontrada")
        actual = padre.parent_id


def listar_ubicaciones(
    db: Session,
    activo: bool | None = None,
    tipo: str | None = None,
    parent_id: int | None = None,
) -> list[Ubicacion]:
    stmt = select(Ubicacion).order_by(Ubicacion.id)
    if activo is not None:
        stmt = stmt.where(Ubicacion.activo == activo)
    if tipo is not None:
        stmt = stmt.where(Ubicacion.tipo == tipo)
    if parent_id is not None:
        stmt = stmt.where(Ubicacion.parent_id == parent_id)
    return list(db.scalars(stmt))


def obtener_ubicacion(db: Session, ubicacion_id: int) -> Ubicacion:
    ubicacion = db.get(Ubicacion, ubicacion_id)
    if ubicacion is None:
        raise NotFoundError("Ubicación no encontrada")
    return ubicacion


def crear_ubicacion(db: Session, data: UbicacionCreate) -> Ubicacion:
    nombre = data.nombre.strip()
    if not nombre:
        raise BadRequestError("El nombre de la ubicación es obligatorio")
    codigo = _limpiar_codigo(data.codigo)
    _validar_codigo_disponible(db, codigo)
    if data.parent_id is not None:
        padre = db.get(Ubicacion, data.parent_id)
        if padre is None:
            raise NotFoundError("Ubicación padre no encontrada")

    ubicacion = Ubicacion(
        codigo=codigo,
        nombre=nombre,
        tipo=data.tipo,
        parent_id=data.parent_id,
        activo=True,
    )
    with transaccion(db):
        db.add(ubicacion)
    db.refresh(ubicacion)
    return ubicacion


def actualizar_ubicacion(db: Session, ubicacion_id: int, data: UbicacionUpdate) -> Ubicacion:
    ubicacion = obtener_ubicacion(db, ubicacion_id)
    cambios = data.model_dump(exclude_unset=True)

    if "nombre" in cambios and cambios["nombre"] is not None:
        nombre = cambios["nombre"].strip()
        if not nombre:
            raise BadRequestError("El nombre de la ubicación es obligatorio")
        ubicacion.nombre = nombre
    if "codigo" in cambios:
        codigo = _limpiar_codigo(cambios["codigo"])
        _validar_codigo_disponible(db, codigo, excluir_id=ubicacion.id)
        ubicacion.codigo = codigo
    if "tipo" in cambios and cambios["tipo"] is not None:
        ubicacion.tipo = cambios["tipo"]
    if "parent_id" in cambios:
        nuevo_parent_id = cambios["parent_id"]
        _validar_sin_ciclo(db, ubicacion.id, nuevo_parent_id)
        ubicacion.parent_id = nuevo_parent_id
    if "activo" in cambios and cambios["activo"] is not None:
        ubicacion.activo = cambios["activo"]

    with transaccion(db):
        db.add(ubicacion)
    db.refresh(ubicacion)
    return ubicacion
