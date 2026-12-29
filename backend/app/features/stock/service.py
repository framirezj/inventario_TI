from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import transaccion
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.features.facturas.models import Factura
from app.features.productos.models import Producto, TipoSeguimiento
from app.features.stock.models import Existencia, Movimiento, TipoMovimiento
from app.features.stock.schemas import ProductoBajoMinimoRead
from app.features.ubicaciones.models import Ubicacion
from app.features.unidades.models import Unidad

TIPOS_MOVIMIENTO = {t.value for t in TipoMovimiento}


def _ahora() -> datetime:
    return datetime.now(timezone.utc)


def _texto_opcional(valor: str | None) -> str | None:
    if valor is None:
        return None
    valor = valor.strip()
    return valor or None


def obtener_producto(db: Session, producto_id: int) -> Producto:
    producto = db.get(Producto, producto_id)
    if producto is None:
        raise NotFoundError("Producto no encontrado")
    return producto


def obtener_ubicacion(db: Session, ubicacion_id: int, etiqueta: str = "") -> Ubicacion:
    ubicacion = db.get(Ubicacion, ubicacion_id)
    if ubicacion is None:
        sufijo = f" {etiqueta}" if etiqueta else ""
        raise NotFoundError(f"Ubicación{sufijo} no encontrada")
    return ubicacion


def obtener_movimiento(db: Session, movimiento_id: int) -> Movimiento:
    movimiento = db.get(Movimiento, movimiento_id)
    if movimiento is None:
        raise NotFoundError("Movimiento no encontrado")
    return movimiento


def listar_movimientos(
    db: Session,
    producto_id: int | None = None,
    tipo: str | None = None,
    unidad_id: int | None = None,
) -> list[Movimiento]:
    stmt = select(Movimiento).order_by(Movimiento.fecha.desc(), Movimiento.id.desc())
    if producto_id is not None:
        stmt = stmt.where(Movimiento.producto_id == producto_id)
    if tipo is not None:
        if tipo not in TIPOS_MOVIMIENTO:
            raise BadRequestError(f"Tipo de movimiento inválido: '{tipo}'")
        stmt = stmt.where(Movimiento.tipo == tipo)
    if unidad_id is not None:
        stmt = stmt.where(Movimiento.unidad_id == unidad_id)
    return list(db.scalars(stmt))


# ---------------------------------------------------------------------------
# Núcleo: registrar movimiento + aplicar existencias
# ---------------------------------------------------------------------------


def _exigir_sin_origen(valor: int | None, tipo: str) -> None:
    if valor is not None:
        raise BadRequestError(f"Un movimiento '{tipo}' no lleva ubicación de origen")


def _exigir_sin_destino(valor: int | None, tipo: str) -> None:
    if valor is not None:
        raise BadRequestError(f"Un movimiento '{tipo}' no lleva ubicación de destino")


def _exigir_sin_factura(valor: int | None, tipo: str) -> None:
    if valor is not None:
        raise BadRequestError(f"Un movimiento '{tipo}' no lleva factura")


def _validar_reglas_tipo(
    db: Session,
    *,
    tipo: str,
    origen: int | None,
    destino: int | None,
    factura_id: int | None,
    motivo: str | None,
    producto: Producto,
) -> None:
    if tipo == TipoMovimiento.entrada.value:
        _exigir_sin_origen(origen, tipo)
        if destino is None:
            raise BadRequestError("Un movimiento 'entrada' requiere ubicación de destino")
        if factura_id is None:
            raise BadRequestError("Un movimiento 'entrada' requiere factura_id")
    elif tipo == TipoMovimiento.salida.value:
        if origen is None:
            raise BadRequestError("Un movimiento 'salida' requiere ubicación de origen")
        _exigir_sin_destino(destino, tipo)
        _exigir_sin_factura(factura_id, tipo)
    elif tipo == TipoMovimiento.transferencia.value:
        if origen is None or destino is None:
            raise BadRequestError("Una 'transferencia' requiere ubicación de origen y de destino")
        _exigir_sin_factura(factura_id, tipo)
    elif tipo == TipoMovimiento.ajuste.value:
        if producto.tipo_seguimiento != TipoSeguimiento.cantidad.value:
            raise BadRequestError("Los 'ajuste' solo aplican a productos por cantidad")
        _exigir_sin_factura(factura_id, tipo)
        if not motivo:
            raise BadRequestError("Un movimiento 'ajuste' requiere motivo")
        lados = (origen is not None) + (destino is not None)
        if lados != 1:
            raise BadRequestError(
                "Un 'ajuste' lleva exactamente un lado: destino (positivo) u origen (negativo)"
            )
    elif tipo == TipoMovimiento.carga_inicial.value:
        _exigir_sin_origen(origen, tipo)
        if destino is None:
            raise BadRequestError("Un movimiento 'carga_inicial' requiere ubicación de destino")
        _exigir_sin_factura(factura_id, tipo)
        if not motivo:
            raise BadRequestError("Un movimiento 'carga_inicial' requiere motivo")

    if origen is not None and db.get(Ubicacion, origen) is None:
        raise NotFoundError(f"Ubicación origen {origen} no encontrada")
    if destino is not None and db.get(Ubicacion, destino) is None:
        raise NotFoundError(f"Ubicación destino {destino} no encontrada")
    if factura_id is not None and db.get(Factura, factura_id) is None:
        raise NotFoundError(f"Factura {factura_id} no encontrada")


def _buscar_existencia(db: Session, producto_id: int, ubicacion_id: int) -> Existencia | None:
    stmt = select(Existencia).where(
        Existencia.producto_id == producto_id, Existencia.ubicacion_id == ubicacion_id
    )
    if db.get_bind().dialect.name != "sqlite":
        # Bloquea solo la fila de existencias (la consulta trae joins eager de producto/ubicación).
        stmt = stmt.with_for_update(of=Existencia)
    return db.scalar(stmt)


def _aplicar_existencias(db: Session, mov: Movimiento) -> None:
    ahora = _ahora()
    if mov.ubicacion_origen_id is not None:
        origen = _buscar_existencia(db, mov.producto_id, mov.ubicacion_origen_id)
        disponible = origen.cantidad if origen is not None else 0
        if origen is None or disponible < mov.cantidad:
            raise ConflictError(
                f"Stock insuficiente: hay {disponible} y se requiere mover {mov.cantidad} "
                f"(producto {mov.producto_id}, ubicación {mov.ubicacion_origen_id})"
            )
        origen.cantidad = disponible - mov.cantidad
        origen.actualizado_en = ahora
        db.add(origen)
        db.flush()

    if mov.ubicacion_destino_id is not None:
        destino = _buscar_existencia(db, mov.producto_id, mov.ubicacion_destino_id)
        if destino is None:
            destino = Existencia(
                producto_id=mov.producto_id,
                ubicacion_id=mov.ubicacion_destino_id,
                cantidad=0,
                actualizado_en=ahora,
            )
        destino.cantidad = destino.cantidad + mov.cantidad
        destino.actualizado_en = ahora
        db.add(destino)
        db.flush()


def registrar_movimiento(
    db: Session,
    *,
    tipo: TipoMovimiento | str,
    producto_id: int,
    cantidad: int,
    usuario_id: int,
    unidad_id: int | None = None,
    ubicacion_origen_id: int | None = None,
    ubicacion_destino_id: int | None = None,
    factura_id: int | None = None,
    asignado_a: str | None = None,
    motivo: str | None = None,
) -> Movimiento:
    """Registra un movimiento en el kardex y actualiza `existencias` en la misma transacción.

    NO hace commit: el llamador debe envolver la operación en `with transaccion(db):`.
    """
    tipo_valor = tipo.value if isinstance(tipo, TipoMovimiento) else str(tipo)
    if tipo_valor not in TIPOS_MOVIMIENTO:
        raise BadRequestError(f"Tipo de movimiento inválido: '{tipo_valor}'")
    if cantidad is None or cantidad <= 0:
        raise BadRequestError("La cantidad del movimiento debe ser mayor que 0")

    producto = obtener_producto(db, producto_id)
    motivo_limpio = _texto_opcional(motivo)
    asignado_limpio = _texto_opcional(asignado_a)

    if producto.tipo_seguimiento == TipoSeguimiento.serializado.value:
        if unidad_id is None:
            raise BadRequestError("Un movimiento de un producto serializado requiere 'unidad_id'")
        if cantidad != 1:
            raise BadRequestError("Un movimiento de un producto serializado debe tener cantidad = 1")
        unidad = db.get(Unidad, unidad_id)
        if unidad is None:
            raise NotFoundError("Unidad no encontrada")
        if unidad.producto_id != producto.id:
            raise BadRequestError("La unidad no pertenece al producto indicado en el movimiento")
    else:
        if unidad_id is not None:
            raise BadRequestError("Un producto por cantidad no lleva 'unidad_id' en sus movimientos")

    _validar_reglas_tipo(
        db,
        tipo=tipo_valor,
        origen=ubicacion_origen_id,
        destino=ubicacion_destino_id,
        factura_id=factura_id,
        motivo=motivo_limpio,
        producto=producto,
    )

    movimiento = Movimiento(
        tipo=tipo_valor,
        producto_id=producto_id,
        unidad_id=unidad_id,
        cantidad=cantidad,
        ubicacion_origen_id=ubicacion_origen_id,
        ubicacion_destino_id=ubicacion_destino_id,
        factura_id=factura_id,
        asignado_a=asignado_limpio,
        motivo=motivo_limpio,
        usuario_id=usuario_id,
    )
    db.add(movimiento)
    db.flush()
    _aplicar_existencias(db, movimiento)
    return movimiento


# ---------------------------------------------------------------------------
# Operaciones de stock para productos por cantidad
# ---------------------------------------------------------------------------


def _exigir_producto_cantidad(producto: Producto, accion: str) -> None:
    if producto.tipo_seguimiento != TipoSeguimiento.cantidad.value:
        raise BadRequestError(
            f"Solo los productos por cantidad permiten {accion}. "
            "Los equipos serializados se gestionan desde /unidades."
        )


def transferir_stock(
    db: Session,
    *,
    producto_id: int,
    ubicacion_origen_id: int,
    ubicacion_destino_id: int,
    cantidad: int,
    motivo: str | None,
    usuario_id: int,
) -> Movimiento:
    producto = obtener_producto(db, producto_id)
    _exigir_producto_cantidad(producto, "transferencias de stock")
    obtener_ubicacion(db, ubicacion_origen_id, "origen")
    destino = obtener_ubicacion(db, ubicacion_destino_id, "destino")
    if not destino.activo:
        raise BadRequestError("La ubicación destino está inactiva")

    with transaccion(db):
        mov = registrar_movimiento(
            db,
            tipo=TipoMovimiento.transferencia,
            producto_id=producto_id,
            cantidad=cantidad,
            usuario_id=usuario_id,
            ubicacion_origen_id=ubicacion_origen_id,
            ubicacion_destino_id=ubicacion_destino_id,
            motivo=motivo,
        )
    return obtener_movimiento(db, mov.id)


def salida_stock(
    db: Session,
    *,
    producto_id: int,
    ubicacion_id: int,
    cantidad: int,
    asignado_a: str | None,
    motivo: str | None,
    usuario_id: int,
) -> Movimiento:
    producto = obtener_producto(db, producto_id)
    _exigir_producto_cantidad(producto, "salidas de stock")
    obtener_ubicacion(db, ubicacion_id, "de origen")

    with transaccion(db):
        mov = registrar_movimiento(
            db,
            tipo=TipoMovimiento.salida,
            producto_id=producto_id,
            cantidad=cantidad,
            usuario_id=usuario_id,
            ubicacion_origen_id=ubicacion_id,
            asignado_a=asignado_a,
            motivo=motivo,
        )
    return obtener_movimiento(db, mov.id)


def ajustar_stock(
    db: Session,
    *,
    producto_id: int,
    ubicacion_id: int,
    delta: int,
    motivo: str,
    usuario_id: int,
) -> Movimiento:
    if delta == 0:
        raise BadRequestError("El ajuste no puede ser 0")
    producto = obtener_producto(db, producto_id)
    _exigir_producto_cantidad(producto, "ajustes de stock")
    ubicacion = obtener_ubicacion(db, ubicacion_id, "")
    if delta > 0 and not ubicacion.activo:
        raise BadRequestError("La ubicación está inactiva; no se puede ajustar stock hacia ella")

    if delta > 0:
        origen_id, destino_id = None, ubicacion_id
    else:
        origen_id, destino_id = ubicacion_id, None

    with transaccion(db):
        mov = registrar_movimiento(
            db,
            tipo=TipoMovimiento.ajuste,
            producto_id=producto_id,
            cantidad=abs(delta),
            usuario_id=usuario_id,
            ubicacion_origen_id=origen_id,
            ubicacion_destino_id=destino_id,
            motivo=motivo,
        )
    return obtener_movimiento(db, mov.id)


# ---------------------------------------------------------------------------
# Consultas
# ---------------------------------------------------------------------------


def listar_existencias(
    db: Session,
    producto_id: int | None = None,
    ubicacion_id: int | None = None,
    solo_con_stock: bool = False,
) -> list[Existencia]:
    stmt = select(Existencia).order_by(Existencia.producto_id, Existencia.ubicacion_id)
    if producto_id is not None:
        stmt = stmt.where(Existencia.producto_id == producto_id)
    if ubicacion_id is not None:
        stmt = stmt.where(Existencia.ubicacion_id == ubicacion_id)
    if solo_con_stock:
        stmt = stmt.where(Existencia.cantidad > 0)
    return list(db.scalars(stmt))


def productos_bajo_minimo(db: Session) -> list[ProductoBajoMinimoRead]:
    totales = dict(
        db.execute(
            select(Existencia.producto_id, func.coalesce(func.sum(Existencia.cantidad), 0)).group_by(
                Existencia.producto_id
            )
        ).all()
    )
    productos = db.scalars(
        select(Producto)
        .where(
            Producto.tipo_seguimiento == TipoSeguimiento.cantidad.value,
            Producto.activo.is_(True),
        )
        .order_by(Producto.nombre)
    ).all()
    resultado: list[ProductoBajoMinimoRead] = []
    for producto in productos:
        total = int(totales.get(producto.id, 0))
        if total < producto.stock_minimo:
            resultado.append(
                ProductoBajoMinimoRead(
                    producto_id=producto.id,
                    sku=producto.sku,
                    nombre=producto.nombre,
                    unidad_medida=producto.unidad_medida,
                    stock_minimo=producto.stock_minimo,
                    stock_total=total,
                    faltante=producto.stock_minimo - total,
                )
            )
    resultado.sort(key=lambda item: (-item.faltante, item.nombre))
    return resultado


def kardex_producto(
    db: Session,
    producto_id: int,
    tipo: str | None = None,
    desde: date | None = None,
    hasta: date | None = None,
) -> list[Movimiento]:
    obtener_producto(db, producto_id)
    stmt = (
        select(Movimiento)
        .where(Movimiento.producto_id == producto_id)
        .order_by(Movimiento.fecha, Movimiento.id)
    )
    if tipo is not None:
        if tipo not in TIPOS_MOVIMIENTO:
            raise BadRequestError(f"Tipo de movimiento inválido: '{tipo}'")
        stmt = stmt.where(Movimiento.tipo == tipo)
    if desde is not None:
        stmt = stmt.where(Movimiento.fecha >= datetime.combine(desde, time.min, tzinfo=timezone.utc))
    if hasta is not None:
        if desde is not None and hasta < desde:
            raise BadRequestError("La fecha 'hasta' no puede ser anterior a 'desde'")
        limite = datetime.combine(hasta + timedelta(days=1), time.min, tzinfo=timezone.utc)
        stmt = stmt.where(Movimiento.fecha < limite)
    return list(db.scalars(stmt))
