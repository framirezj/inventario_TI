from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import transaccion
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.features.categorias.models import Categoria
from app.features.categorias.schemas import CategoriaCreate, CategoriaUpdate


def listar_categorias(db: Session, activo: bool | None = None) -> list[Categoria]:
    stmt = select(Categoria).order_by(Categoria.id)
    if activo is not None:
        stmt = stmt.where(Categoria.activo == activo)
    return list(db.scalars(stmt))


def obtener_categoria(db: Session, categoria_id: int) -> Categoria:
    categoria = db.get(Categoria, categoria_id)
    if categoria is None:
        raise NotFoundError("Categoría no encontrada")
    return categoria


def crear_categoria(db: Session, data: CategoriaCreate) -> Categoria:
    nombre = data.nombre.strip()
    if not nombre:
        raise BadRequestError("El nombre de la categoría es obligatorio")
    if db.scalar(select(Categoria).where(Categoria.nombre == nombre)) is not None:
        raise ConflictError(f"Ya existe una categoría con el nombre '{nombre}'")
    categoria = Categoria(nombre=nombre, activo=True)
    with transaccion(db):
        db.add(categoria)
    db.refresh(categoria)
    return categoria


def actualizar_categoria(db: Session, categoria_id: int, data: CategoriaUpdate) -> Categoria:
    categoria = obtener_categoria(db, categoria_id)
    cambios = data.model_dump(exclude_unset=True)
    if "nombre" in cambios and cambios["nombre"] is not None:
        nombre = cambios["nombre"].strip()
        if not nombre:
            raise BadRequestError("El nombre de la categoría es obligatorio")
        duplicada = db.scalar(
            select(Categoria).where(Categoria.nombre == nombre, Categoria.id != categoria.id)
        )
        if duplicada is not None:
            raise ConflictError(f"Ya existe una categoría con el nombre '{nombre}'")
        categoria.nombre = nombre
    if "activo" in cambios and cambios["activo"] is not None:
        categoria.activo = cambios["activo"]
    with transaccion(db):
        db.add(categoria)
    db.refresh(categoria)
    return categoria
