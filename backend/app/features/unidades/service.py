from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.db import transaccion
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.features.stock.models import Movimiento, TipoMovimiento
from app.features.stock.service import registrar_movimiento
from app.features.ubicaciones.models import Ubicacion
from app.features.unidades.models import EstadoUnidad, Unidad
from app.features.unidades.schemas import UnidadUpdate

ESTADOS_ACTIVOS = {
    EstadoUnidad.en_bodega.value,
    EstadoUnidad.asignado.value,
    EstadoUnidad.en_reparo.value,
}
ESTADOS_TERMINALES = {EstadoUnidad.dado_de_baja.value, EstadoUnidad.perdido.value}


def obtener_unidad(db: Session, unidad_id: int) -> Unidad:
    unidad = db.get(Unidad, unidad_id)
    if unidad is None:
        raise NotFoundError("Unidad no encontrada")
    return unidad


def _obtener_ubicacion_activa(db: Session, ubicacion_id: int) -> Ubicacion:
    ubicacion = db.get(Ubicacion, ubicacion_id)
    if ubicacion is None:
        raise NotFoundError("Ubicación no encontrada")
    if not ubicacion.activo:
        raise BadRequestError("La ubicación seleccionada está inactiva")
    return ubicacion


def _texto_obligatorio(valor: str, campo: str) -> str:
    valor = (valor or "").strip()
    if not valor:
        raise BadRequestError(f"El campo '{campo}' es obligatorio")
    return valor


def listar_unidades(
    db: Session,
    estado: str | None = None,
    ubicacion_id: int | None = None,
    producto_id: int | None = None,
    q: str | None = None,
) -> list[Unidad]:
    stmt = select(Unidad).order_by(Unidad.id)
    if estado is not None:
        stmt = stmt.where(Unidad.estado == estado)
    if ubicacion_id is not None:
        stmt = stmt.where(Unidad.ubicacion_actual_id == ubicacion_id)
    if producto_id is not None:
        stmt = stmt.where(Unidad.producto_id == producto_id)
    if q:
        patron = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Unidad.numero_serie.ilike(patron),
                Unidad.codigo_activo.ilike(patron),
                Unidad.asignado_a.ilike(patron),
            )
        )
    return list(db.scalars(stmt))


def historial_unidad(db: Session, unidad_id: int) -> list[Movimiento]:
    obtener_unidad(db, unidad_id)
    stmt = (
        select(Movimiento)
        .where(Movimiento.unidad_id == unidad_id)
        .order_by(Movimiento.fecha, Movimiento.id)
    )
    return list(db.scalars(stmt))


def asignar_unidad(db: Session, unidad_id: int, ubicacion_id: int, asignado_a: str, usuario_id: int) -> Unidad:
    unidad = obtener_unidad(db, unidad_id)
    if unidad.estado not in ESTADOS_ACTIVOS:
        raise ConflictError(f"No se puede asignar una unidad en estado '{unidad.estado}'")
    if unidad.ubicacion_actual_id is None:
        raise ConflictError("La unidad no tiene ubicación actual")
    nombre = _texto_obligatorio(asignado_a, "asignado_a")
    _obtener_ubicacion_activa(db, ubicacion_id)

    with transaccion(db):
        registrar_movimiento(
            db,
            tipo=TipoMovimiento.transferencia,
            producto_id=unidad.producto_id,
            unidad_id=unidad.id,
            cantidad=1,
            usuario_id=usuario_id,
            ubicacion_origen_id=unidad.ubicacion_actual_id,
            ubicacion_destino_id=ubicacion_id,
            asignado_a=nombre,
        )
        unidad.estado = EstadoUnidad.asignado.value
        unidad.ubicacion_actual_id = ubicacion_id
        unidad.asignado_a = nombre
        db.add(unidad)
    db.refresh(unidad)
    return unidad


def devolver_unidad(db: Session, unidad_id: int, ubicacion_id: int, usuario_id: int) -> Unidad:
    unidad = obtener_unidad(db, unidad_id)
    if unidad.estado not in (EstadoUnidad.asignado.value, EstadoUnidad.en_reparo.value):
        raise ConflictError(
            f"Solo se puede devolver una unidad 'asignado' o 'en_reparo' (estado actual: '{unidad.estado}')"
        )
    if unidad.ubicacion_actual_id is None:
        raise ConflictError("La unidad no tiene ubicación actual")
    _obtener_ubicacion_activa(db, ubicacion_id)

    with transaccion(db):
        registrar_movimiento(
            db,
            tipo=TipoMovimiento.transferencia,
            producto_id=unidad.producto_id,
            unidad_id=unidad.id,
            cantidad=1,
            usuario_id=usuario_id,
            ubicacion_origen_id=unidad.ubicacion_actual_id,
            ubicacion_destino_id=ubicacion_id,
            motivo="Devolución a bodega",
        )
        unidad.estado = EstadoUnidad.en_bodega.value
        unidad.ubicacion_actual_id = ubicacion_id
        unidad.asignado_a = None
        db.add(unidad)
    db.refresh(unidad)
    return unidad


def enviar_a_reparo(db: Session, unidad_id: int, ubicacion_id: int, motivo: str, usuario_id: int) -> Unidad:
    unidad = obtener_unidad(db, unidad_id)
    if unidad.estado not in (EstadoUnidad.en_bodega.value, EstadoUnidad.asignado.value):
        raise ConflictError(
            f"Solo se puede enviar a reparo una unidad 'en_bodega' o 'asignado' (estado actual: '{unidad.estado}')"
        )
    if unidad.ubicacion_actual_id is None:
        raise ConflictError("La unidad no tiene ubicación actual")
    motivo_limpio = _texto_obligatorio(motivo, "motivo")
    _obtener_ubicacion_activa(db, ubicacion_id)

    with transaccion(db):
        registrar_movimiento(
            db,
            tipo=TipoMovimiento.transferencia,
            producto_id=unidad.producto_id,
            unidad_id=unidad.id,
            cantidad=1,
            usuario_id=usuario_id,
            ubicacion_origen_id=unidad.ubicacion_actual_id,
            ubicacion_destino_id=ubicacion_id,
            motivo=motivo_limpio,
        )
        unidad.estado = EstadoUnidad.en_reparo.value
        unidad.ubicacion_actual_id = ubicacion_id
        unidad.asignado_a = None
        db.add(unidad)
    db.refresh(unidad)
    return unidad


def _salida_definitiva(db: Session, unidad_id: int, motivo: str, usuario_id: int, nuevo_estado: str) -> Unidad:
    unidad = obtener_unidad(db, unidad_id)
    if unidad.estado not in ESTADOS_ACTIVOS:
        raise ConflictError(
            f"No se puede pasar a '{nuevo_estado}' una unidad en estado '{unidad.estado}'"
        )
    if unidad.ubicacion_actual_id is None:
        raise ConflictError("La unidad no tiene ubicación actual")
    motivo_limpio = _texto_obligatorio(motivo, "motivo")

    with transaccion(db):
        registrar_movimiento(
            db,
            tipo=TipoMovimiento.salida,
            producto_id=unidad.producto_id,
            unidad_id=unidad.id,
            cantidad=1,
            usuario_id=usuario_id,
            ubicacion_origen_id=unidad.ubicacion_actual_id,
            motivo=motivo_limpio,
        )
        unidad.estado = nuevo_estado
        unidad.ubicacion_actual_id = None
        unidad.asignado_a = None
        db.add(unidad)
    db.refresh(unidad)
    return unidad


def dar_de_baja(db: Session, unidad_id: int, motivo: str, usuario_id: int) -> Unidad:
    return _salida_definitiva(db, unidad_id, motivo, usuario_id, EstadoUnidad.dado_de_baja.value)


def marcar_perdida(db: Session, unidad_id: int, motivo: str, usuario_id: int) -> Unidad:
    return _salida_definitiva(db, unidad_id, motivo, usuario_id, EstadoUnidad.perdido.value)


def reactivar_unidad(db: Session, unidad_id: int, ubicacion_id: int, motivo: str, usuario_id: int) -> Unidad:
    unidad = obtener_unidad(db, unidad_id)
    if unidad.estado not in ESTADOS_TERMINALES:
        raise ConflictError(
            f"Solo se puede reactivar una unidad 'dado_de_baja' o 'perdido' (estado actual: '{unidad.estado}')"
        )
    motivo_limpio = _texto_obligatorio(motivo, "motivo")
    _obtener_ubicacion_activa(db, ubicacion_id)

    with transaccion(db):
        registrar_movimiento(
            db,
            tipo=TipoMovimiento.carga_inicial,
            producto_id=unidad.producto_id,
            unidad_id=unidad.id,
            cantidad=1,
            usuario_id=usuario_id,
            ubicacion_destino_id=ubicacion_id,
            motivo=motivo_limpio,
        )
        unidad.estado = EstadoUnidad.en_bodega.value
        unidad.ubicacion_actual_id = ubicacion_id
        unidad.asignado_a = None
        db.add(unidad)
    db.refresh(unidad)
    return unidad


def actualizar_datos_unidad(db: Session, unidad_id: int, data: UnidadUpdate) -> Unidad:
    unidad = obtener_unidad(db, unidad_id)
    cambios = data.model_dump(exclude_unset=True)

    with transaccion(db):
        if "codigo_activo" in cambios:
            codigo = (cambios["codigo_activo"] or "").strip() or None
            if codigo is not None:
                existente = db.scalar(
                    select(Unidad).where(Unidad.codigo_activo == codigo, Unidad.id != unidad.id)
                )
                if existente is not None:
                    raise ConflictError(f"El código de activo '{codigo}' ya está asignado a otra unidad")
            unidad.codigo_activo = codigo
        if "garantia_hasta" in cambios:
            unidad.garantia_hasta = cambios["garantia_hasta"]
        if "observaciones" in cambios:
            observaciones = cambios["observaciones"]
            unidad.observaciones = observaciones.strip() if isinstance(observaciones, str) and observaciones.strip() else None
        db.add(unidad)
    db.refresh(unidad)
    return unidad
