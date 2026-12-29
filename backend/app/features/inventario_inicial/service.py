from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import transaccion
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.features.facturas.models import FacturaLineaSerie
from app.features.inventario_inicial.schemas import (
    CargarLoteRequest,
    CargarStockInicialRequest,
    CargarUnidadInicialRequest,
)
from app.features.productos.models import Producto, TipoSeguimiento
from app.features.stock.models import Movimiento, TipoMovimiento
from app.features.stock.service import obtener_movimiento, registrar_movimiento
from app.features.ubicaciones.models import Ubicacion
from app.features.unidades.models import EstadoUnidad, Unidad


def _validar_ubicacion_activa(db: Session, ubicacion_id: int) -> Ubicacion:
    ubicacion = db.get(Ubicacion, ubicacion_id)
    if ubicacion is None:
        raise NotFoundError("Ubicación no encontrada")
    if not ubicacion.activo:
        raise BadRequestError("La ubicación seleccionada está inactiva")
    return ubicacion


def _texto_obligatorio(valor: str | None, campo: str) -> str:
    valor = (valor or "").strip()
    if not valor:
        raise BadRequestError(f"El campo '{campo}' es obligatorio")
    return valor


def _texto_opcional(valor: str | None) -> str | None:
    if valor is None:
        return None
    valor = valor.strip()
    return valor or None


def _obtener_producto(db: Session, producto_id: int) -> Producto:
    producto = db.get(Producto, producto_id)
    if producto is None:
        raise NotFoundError("Producto no encontrado")
    return producto


def _cargar_unidad_inicial(
    db: Session, data: CargarUnidadInicialRequest, usuario_id: int
) -> tuple[Unidad, Movimiento]:
    """Valida y crea la unidad + movimiento. Sin commit (lo maneja el llamador)."""
    producto = _obtener_producto(db, data.producto_id)
    if producto.tipo_seguimiento != TipoSeguimiento.serializado.value:
        raise BadRequestError(
            f"El producto '{producto.sku}' es por cantidad; usa la carga de stock inicial"
        )
    _validar_ubicacion_activa(db, data.ubicacion_id)

    numero_serie = _texto_obligatorio(data.numero_serie, "numero_serie")
    motivo = _texto_obligatorio(data.motivo, "motivo")

    if data.estado not in (
        EstadoUnidad.en_bodega.value,
        EstadoUnidad.asignado.value,
        EstadoUnidad.en_reparo.value,
    ):
        raise BadRequestError(
            "Estado inicial inválido: solo se permite 'en_bodega', 'asignado' o 'en_reparo'"
        )

    asignado_a: str | None = None
    if data.estado == EstadoUnidad.asignado.value:
        asignado_a = _texto_obligatorio(data.asignado_a, "asignado_a")
    elif _texto_opcional(data.asignado_a) is not None:
        raise BadRequestError("'asignado_a' solo aplica cuando el estado inicial es 'asignado'")

    if db.scalar(select(Unidad.id).where(Unidad.numero_serie == numero_serie)) is not None:
        raise ConflictError(f"Ya existe una unidad con el número de serie '{numero_serie}'")
    if (
        db.scalar(
            select(FacturaLineaSerie.id).where(FacturaLineaSerie.numero_serie == numero_serie)
        )
        is not None
    ):
        raise ConflictError(
            f"El número de serie '{numero_serie}' está reservado en una factura abierta"
        )

    codigo_activo = _texto_opcional(data.codigo_activo)
    if codigo_activo is not None and (
        db.scalar(select(Unidad.id).where(Unidad.codigo_activo == codigo_activo)) is not None
    ):
        raise ConflictError(f"El código de activo '{codigo_activo}' ya está asignado a otra unidad")

    unidad = Unidad(
        producto_id=producto.id,
        numero_serie=numero_serie,
        codigo_activo=codigo_activo,
        estado=data.estado,
        ubicacion_actual_id=data.ubicacion_id,
        asignado_a=asignado_a,
        factura_linea_id=None,
        fecha_ingreso=data.fecha_ingreso or date.today(),
        garantia_hasta=data.garantia_hasta,
        observaciones=_texto_opcional(data.observaciones),
    )
    db.add(unidad)
    db.flush()

    mov = registrar_movimiento(
        db,
        tipo=TipoMovimiento.carga_inicial,
        producto_id=producto.id,
        unidad_id=unidad.id,
        cantidad=1,
        usuario_id=usuario_id,
        ubicacion_destino_id=data.ubicacion_id,
        asignado_a=asignado_a,
        motivo=motivo,
    )
    return unidad, mov


def _cargar_stock_inicial(
    db: Session, data: CargarStockInicialRequest, usuario_id: int
) -> Movimiento:
    """Valida y crea el movimiento de carga inicial de consumibles. Sin commit."""
    producto = _obtener_producto(db, data.producto_id)
    if producto.tipo_seguimiento != TipoSeguimiento.cantidad.value:
        raise BadRequestError(
            f"El producto '{producto.sku}' es serializado; usa la carga de unidades iniciales"
        )
    _validar_ubicacion_activa(db, data.ubicacion_id)
    motivo = _texto_obligatorio(data.motivo, "motivo")

    return registrar_movimiento(
        db,
        tipo=TipoMovimiento.carga_inicial,
        producto_id=producto.id,
        cantidad=data.cantidad,
        usuario_id=usuario_id,
        ubicacion_destino_id=data.ubicacion_id,
        motivo=motivo,
    )


def cargar_unidad_inicial(db: Session, data: CargarUnidadInicialRequest, usuario_id: int) -> Unidad:
    with transaccion(db):
        unidad, _ = _cargar_unidad_inicial(db, data, usuario_id)
    db.refresh(unidad)
    return unidad


def cargar_stock_inicial(db: Session, data: CargarStockInicialRequest, usuario_id: int) -> Movimiento:
    with transaccion(db):
        mov = _cargar_stock_inicial(db, data, usuario_id)
    return obtener_movimiento(db, mov.id)


def cargar_inicial_lote(
    db: Session, data: CargarLoteRequest, usuario_id: int
) -> tuple[list[Unidad], list[Movimiento]]:
    """Procesa todas las unidades y los ítems de stock en una sola transacción (todo o nada)."""
    unidades: list[Unidad] = []
    movimientos: list[Movimiento] = []
    with transaccion(db):
        for item in data.unidades:
            unidad, mov = _cargar_unidad_inicial(db, item, usuario_id)
            unidades.append(unidad)
            movimientos.append(mov)
        for item in data.stock:
            movimientos.append(_cargar_stock_inicial(db, item, usuario_id))

    for unidad in unidades:
        db.refresh(unidad)
    movimientos = [obtener_movimiento(db, m.id) for m in movimientos]
    return unidades, movimientos
