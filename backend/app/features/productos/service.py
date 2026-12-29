from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.db import transaccion
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.features.categorias.models import Categoria
from app.features.productos.models import Producto
from app.features.productos.schemas import ProductoCreate, ProductoUpdate


def _validar_categoria(db: Session, categoria_id: int) -> None:
    if db.get(Categoria, categoria_id) is None:
        raise NotFoundError("Categoría no encontrada")


def _validar_sku_disponible(db: Session, sku: str, excluir_id: int | None = None) -> None:
    stmt = select(Producto).where(Producto.sku == sku)
    if excluir_id is not None:
        stmt = stmt.where(Producto.id != excluir_id)
    if db.scalar(stmt) is not None:
        raise ConflictError(f"Ya existe un producto con el SKU '{sku}'")


def listar_productos(
    db: Session,
    activo: bool | None = None,
    q: str | None = None,
    categoria_id: int | None = None,
    tipo_seguimiento: str | None = None,
) -> list[Producto]:
    stmt = select(Producto).order_by(Producto.id)
    if activo is not None:
        stmt = stmt.where(Producto.activo == activo)
    if categoria_id is not None:
        stmt = stmt.where(Producto.categoria_id == categoria_id)
    if tipo_seguimiento is not None:
        stmt = stmt.where(Producto.tipo_seguimiento == tipo_seguimiento)
    if q:
        patron = f"%{q.strip()}%"
        stmt = stmt.where(or_(Producto.nombre.ilike(patron), Producto.sku.ilike(patron)))
    return list(db.scalars(stmt))


def obtener_producto(db: Session, producto_id: int) -> Producto:
    producto = db.get(Producto, producto_id)
    if producto is None:
        raise NotFoundError("Producto no encontrado")
    return producto


def crear_producto(db: Session, data: ProductoCreate) -> Producto:
    sku = data.sku.strip()
    nombre = data.nombre.strip()
    if not sku:
        raise BadRequestError("El SKU es obligatorio")
    if not nombre:
        raise BadRequestError("El nombre del producto es obligatorio")
    _validar_sku_disponible(db, sku)
    _validar_categoria(db, data.categoria_id)

    producto = Producto(
        sku=sku,
        nombre=nombre,
        descripcion=data.descripcion,
        categoria_id=data.categoria_id,
        unidad_medida=data.unidad_medida.strip() or "unidad",
        tipo_seguimiento=data.tipo_seguimiento,
        stock_minimo=data.stock_minimo,
        activo=True,
    )
    with transaccion(db):
        db.add(producto)
    db.refresh(producto)
    return producto


def actualizar_producto(db: Session, producto_id: int, data: ProductoUpdate) -> Producto:
    producto = obtener_producto(db, producto_id)
    cambios = data.model_dump(exclude_unset=True)

    if "sku" in cambios and cambios["sku"] is not None:
        sku = cambios["sku"].strip()
        if not sku:
            raise BadRequestError("El SKU es obligatorio")
        _validar_sku_disponible(db, sku, excluir_id=producto.id)
        producto.sku = sku
    if "nombre" in cambios and cambios["nombre"] is not None:
        nombre = cambios["nombre"].strip()
        if not nombre:
            raise BadRequestError("El nombre del producto es obligatorio")
        producto.nombre = nombre
    if "descripcion" in cambios:
        producto.descripcion = cambios["descripcion"]
    if "categoria_id" in cambios and cambios["categoria_id"] is not None:
        _validar_categoria(db, cambios["categoria_id"])
        producto.categoria_id = cambios["categoria_id"]
    if "unidad_medida" in cambios and cambios["unidad_medida"] is not None:
        producto.unidad_medida = cambios["unidad_medida"].strip() or "unidad"
    if "stock_minimo" in cambios and cambios["stock_minimo"] is not None:
        producto.stock_minimo = cambios["stock_minimo"]
    if "activo" in cambios and cambios["activo"] is not None:
        producto.activo = cambios["activo"]

    with transaccion(db):
        db.add(producto)
    db.refresh(producto)
    return producto
