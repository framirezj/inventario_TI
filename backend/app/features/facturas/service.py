from datetime import date, datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.db import transaccion
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.features.facturas.models import (
    EstadoFactura,
    Factura,
    FacturaLinea,
    FacturaLineaSerie,
)
from app.features.facturas.schemas import (
    FacturaCreate,
    FacturaLineaCreate,
    FacturaLineaUpdate,
    FacturaUpdate,
)
from app.features.productos.models import Producto, TipoSeguimiento
from app.features.proveedores.models import Proveedor
from app.features.stock.models import TipoMovimiento
from app.features.stock.service import registrar_movimiento
from app.features.ubicaciones.models import Ubicacion
from app.features.unidades.models import EstadoUnidad, Unidad


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _obtener_factura(db: Session, factura_id: int) -> Factura:
    stmt = (
        select(Factura)
        .where(Factura.id == factura_id)
        .options(selectinload(Factura.lineas).selectinload(FacturaLinea.series))
        .execution_options(populate_existing=True)
    )
    factura = db.scalar(stmt)
    if factura is None:
        raise NotFoundError("Factura no encontrada")
    return factura


def _obtener_linea(db: Session, factura_id: int, linea_id: int) -> tuple[Factura, FacturaLinea]:
    factura = _obtener_factura(db, factura_id)
    linea = next((l for l in factura.lineas if l.id == linea_id), None)
    if linea is None:
        raise NotFoundError("Línea de factura no encontrada")
    return factura, linea


def _validar_abierta(factura: Factura) -> None:
    if factura.estado != EstadoFactura.abierta.value:
        raise ConflictError(
            f"La factura '{factura.numero_factura}' está '{factura.estado}' y no puede modificarse"
        )


def _texto(valor: str, campo: str) -> str:
    valor = (valor or "").strip()
    if not valor:
        raise BadRequestError(f"El campo '{campo}' es obligatorio")
    return valor


def _normalizar_series(numeros: list[str]) -> list[str]:
    limpias: list[str] = []
    vistas: set[str] = set()
    for numero in numeros:
        n = (numero or "").strip()
        if not n:
            raise BadRequestError("Hay un número de serie vacío")
        if n in vistas:
            raise BadRequestError(f"Número de serie duplicado en la petición: '{n}'")
        vistas.add(n)
        limpias.append(n)
    return limpias


def _series_ya_registradas(db: Session, numeros: list[str]) -> list[str]:
    if not numeros:
        return []
    en_staging = set(
        db.scalars(
            select(FacturaLineaSerie.numero_serie).where(FacturaLineaSerie.numero_serie.in_(numeros))
        )
    )
    en_unidades = set(
        db.scalars(select(Unidad.numero_serie).where(Unidad.numero_serie.in_(numeros)))
    )
    return sorted(en_staging | en_unidades)


def _validar_ubicacion_activa(db: Session, ubicacion_id: int) -> Ubicacion:
    ubicacion = db.get(Ubicacion, ubicacion_id)
    if ubicacion is None:
        raise NotFoundError("Ubicación destino no encontrada")
    if not ubicacion.activo:
        raise BadRequestError("La ubicación destino está inactiva")
    return ubicacion


def _validar_proveedor(db: Session, proveedor_id: int) -> Proveedor:
    proveedor = db.get(Proveedor, proveedor_id)
    if proveedor is None:
        raise NotFoundError("Proveedor no encontrado")
    return proveedor


def _validar_numero_unico(
    db: Session, proveedor_id: int, numero_factura: str, excluir_factura_id: int | None = None
) -> None:
    stmt = select(Factura).where(
        Factura.proveedor_id == proveedor_id, Factura.numero_factura == numero_factura
    )
    if excluir_factura_id is not None:
        stmt = stmt.where(Factura.id != excluir_factura_id)
    if db.scalar(stmt) is not None:
        raise ConflictError(
            f"Ya existe una factura con el número '{numero_factura}' para ese proveedor"
        )


# ---------------------------------------------------------------------------
# Facturas (cabecera)
# ---------------------------------------------------------------------------


def listar_facturas(
    db: Session,
    estado: str | None = None,
    proveedor_id: int | None = None,
) -> list[Factura]:
    stmt = (
        select(Factura)
        .options(selectinload(Factura.lineas).selectinload(FacturaLinea.series))
        .order_by(Factura.id.desc())
    )
    if estado is not None:
        stmt = stmt.where(Factura.estado == estado)
    if proveedor_id is not None:
        stmt = stmt.where(Factura.proveedor_id == proveedor_id)
    return list(db.scalars(stmt))


def obtener_factura(db: Session, factura_id: int) -> Factura:
    return _obtener_factura(db, factura_id)


def crear_factura(db: Session, data: FacturaCreate, usuario_id: int) -> Factura:
    _validar_proveedor(db, data.proveedor_id)
    numero = _texto(data.numero_factura, "numero_factura")
    _validar_numero_unico(db, data.proveedor_id, numero)

    factura = Factura(
        proveedor_id=data.proveedor_id,
        numero_factura=numero,
        fecha_factura=data.fecha_factura,
        fecha_recepcion=data.fecha_recepcion,
        estado=EstadoFactura.abierta.value,
        moneda=data.moneda.upper(),
        observaciones=data.observaciones,
        creado_por=usuario_id,
    )
    with transaccion(db):
        db.add(factura)
    return _obtener_factura(db, factura.id)


def actualizar_factura(db: Session, factura_id: int, data: FacturaUpdate) -> Factura:
    factura = _obtener_factura(db, factura_id)
    _validar_abierta(factura)
    cambios = data.model_dump(exclude_unset=True)

    for campo in ("proveedor_id", "numero_factura", "moneda"):
        if campo in cambios and cambios[campo] is None:
            raise BadRequestError(f"El campo '{campo}' no puede ser nulo")

    nuevo_proveedor_id = cambios.get("proveedor_id", factura.proveedor_id)
    nuevo_numero = factura.numero_factura
    if "numero_factura" in cambios:
        nuevo_numero = _texto(cambios["numero_factura"], "numero_factura")
    if "proveedor_id" in cambios:
        _validar_proveedor(db, cambios["proveedor_id"])
    if "proveedor_id" in cambios or "numero_factura" in cambios:
        _validar_numero_unico(db, nuevo_proveedor_id, nuevo_numero, excluir_factura_id=factura.id)

    with transaccion(db):
        factura.proveedor_id = nuevo_proveedor_id
        factura.numero_factura = nuevo_numero
        if "fecha_factura" in cambios:
            factura.fecha_factura = cambios["fecha_factura"]
        if "fecha_recepcion" in cambios:
            factura.fecha_recepcion = cambios["fecha_recepcion"]
        if "moneda" in cambios:
            factura.moneda = cambios["moneda"].upper()
        if "observaciones" in cambios:
            factura.observaciones = cambios["observaciones"]
        db.add(factura)
    return _obtener_factura(db, factura_id)


# ---------------------------------------------------------------------------
# Líneas y series
# ---------------------------------------------------------------------------


def agregar_linea(db: Session, factura_id: int, data: FacturaLineaCreate) -> FacturaLinea:
    factura = _obtener_factura(db, factura_id)
    _validar_abierta(factura)

    producto = db.get(Producto, data.producto_id)
    if producto is None:
        raise NotFoundError("Producto no encontrado")
    if not producto.activo:
        raise BadRequestError("El producto está inactivo")
    _validar_ubicacion_activa(db, data.ubicacion_destino_id)

    series = _normalizar_series(data.series)
    if producto.tipo_seguimiento == TipoSeguimiento.serializado.value:
        if len(series) > data.cantidad:
            raise BadRequestError(
                f"La cantidad de series ({len(series)}) no puede superar la cantidad de la línea ({data.cantidad})"
            )
    elif series:
        raise BadRequestError("Un producto por cantidad no lleva números de serie")

    duplicadas = _series_ya_registradas(db, series)
    if duplicadas:
        raise ConflictError(f"Series ya registradas: {', '.join(duplicadas)}")

    with transaccion(db):
        linea = FacturaLinea(
            factura_id=factura.id,
            producto_id=data.producto_id,
            cantidad=data.cantidad,
            costo_unitario=data.costo_unitario,
            ubicacion_destino_id=data.ubicacion_destino_id,
            observacion=data.observacion,
        )
        db.add(linea)
        db.flush()
        for numero in series:
            db.add(FacturaLineaSerie(factura_linea_id=linea.id, numero_serie=numero))
        db.flush()

    _, linea_actual = _obtener_linea(db, factura_id, linea.id)
    return linea_actual


def editar_linea(db: Session, factura_id: int, linea_id: int, data: FacturaLineaUpdate) -> FacturaLinea:
    factura, linea = _obtener_linea(db, factura_id, linea_id)
    _validar_abierta(factura)
    cambios = data.model_dump(exclude_unset=True)

    for campo in ("cantidad", "costo_unitario", "ubicacion_destino_id"):
        if campo in cambios and cambios[campo] is None:
            raise BadRequestError(f"El campo '{campo}' no puede ser nulo")

    if "ubicacion_destino_id" in cambios:
        _validar_ubicacion_activa(db, cambios["ubicacion_destino_id"])
    if "cantidad" in cambios:
        if linea.producto.tipo_seguimiento == TipoSeguimiento.serializado.value and cambios["cantidad"] < len(linea.series):
            raise BadRequestError(
                f"La cantidad no puede ser menor que las series ya cargadas ({len(linea.series)})"
            )

    with transaccion(db):
        if "cantidad" in cambios:
            linea.cantidad = cambios["cantidad"]
        if "costo_unitario" in cambios:
            linea.costo_unitario = cambios["costo_unitario"]
        if "ubicacion_destino_id" in cambios:
            linea.ubicacion_destino_id = cambios["ubicacion_destino_id"]
        if "observacion" in cambios:
            linea.observacion = cambios["observacion"]
        db.add(linea)

    _, linea_actual = _obtener_linea(db, factura_id, linea_id)
    return linea_actual


def eliminar_linea(db: Session, factura_id: int, linea_id: int) -> None:
    factura, linea = _obtener_linea(db, factura_id, linea_id)
    _validar_abierta(factura)
    with transaccion(db):
        db.delete(linea)


def agregar_series(
    db: Session, factura_id: int, linea_id: int, numeros: list[str]
) -> list[FacturaLineaSerie]:
    factura, linea = _obtener_linea(db, factura_id, linea_id)
    _validar_abierta(factura)
    if linea.producto.tipo_seguimiento != TipoSeguimiento.serializado.value:
        raise BadRequestError("Solo los productos serializados llevan números de serie")

    limpias = _normalizar_series(numeros)
    if len(linea.series) + len(limpias) > linea.cantidad:
        raise BadRequestError(
            f"No se pueden agregar más series que la cantidad de la línea "
            f"(cantidad: {linea.cantidad}, ya cargadas: {len(linea.series)}, nuevas: {len(limpias)})"
        )
    duplicadas = _series_ya_registradas(db, limpias)
    if duplicadas:
        raise ConflictError(f"Series ya registradas: {', '.join(duplicadas)}")

    creadas: list[FacturaLineaSerie] = []
    with transaccion(db):
        for numero in limpias:
            serie = FacturaLineaSerie(factura_linea_id=linea.id, numero_serie=numero)
            db.add(serie)
            creadas.append(serie)
        db.flush()
    return creadas


def eliminar_serie(db: Session, factura_id: int, linea_id: int, serie_id: int) -> None:
    factura, linea = _obtener_linea(db, factura_id, linea_id)
    _validar_abierta(factura)
    serie = next((s for s in linea.series if s.id == serie_id), None)
    if serie is None:
        raise NotFoundError("Serie no encontrada en la línea")
    with transaccion(db):
        db.delete(serie)


# ---------------------------------------------------------------------------
# Cerrar / anular
# ---------------------------------------------------------------------------


def cerrar_factura(db: Session, factura_id: int, usuario_id: int) -> Factura:
    factura = _obtener_factura(db, factura_id)
    if factura.estado != EstadoFactura.abierta.value:
        raise ConflictError(
            f"Solo se puede cerrar una factura 'abierta' (estado actual: '{factura.estado}')"
        )
    if not factura.lineas:
        raise BadRequestError("La factura no tiene líneas; agrega al menos una antes de cerrar")

    try:
        with transaccion(db):
            for linea in list(factura.lineas):
                producto = db.get(Producto, linea.producto_id)
                if producto is None:
                    raise NotFoundError(f"Producto {linea.producto_id} de la línea {linea.id} no existe")

                if producto.tipo_seguimiento == TipoSeguimiento.serializado.value:
                    series = sorted(linea.series, key=lambda s: s.id)
                    if len(series) != linea.cantidad:
                        raise ConflictError(
                            f"Línea {linea.id} ({producto.sku}): la cantidad es {linea.cantidad} "
                            f"y hay {len(series)} serie(s) cargada(s)"
                        )
                    numeros = [s.numero_serie for s in series]
                    ya_existen = sorted(
                        set(
                            db.scalars(
                                select(Unidad.numero_serie).where(Unidad.numero_serie.in_(numeros))
                            )
                        )
                    )
                    if ya_existen:
                        raise ConflictError(
                            f"Series que ya existen como unidades: {', '.join(ya_existen)}"
                        )
                    for serie in series:
                        unidad = Unidad(
                            producto_id=linea.producto_id,
                            numero_serie=serie.numero_serie,
                            estado=EstadoUnidad.en_bodega.value,
                            ubicacion_actual_id=linea.ubicacion_destino_id,
                            factura_linea_id=linea.id,
                            fecha_ingreso=factura.fecha_recepcion or date.today(),
                        )
                        db.add(unidad)
                        db.flush()
                        registrar_movimiento(
                            db,
                            tipo=TipoMovimiento.entrada,
                            producto_id=linea.producto_id,
                            unidad_id=unidad.id,
                            cantidad=1,
                            usuario_id=usuario_id,
                            ubicacion_destino_id=linea.ubicacion_destino_id,
                            factura_id=factura.id,
                        )
                else:
                    if linea.series:
                        raise ConflictError(
                            f"Línea {linea.id} ({producto.sku}): es un producto por cantidad y no debe tener series"
                        )
                    registrar_movimiento(
                        db,
                        tipo=TipoMovimiento.entrada,
                        producto_id=linea.producto_id,
                        cantidad=linea.cantidad,
                        usuario_id=usuario_id,
                        ubicacion_destino_id=linea.ubicacion_destino_id,
                        factura_id=factura.id,
                    )

            for linea in list(factura.lineas):
                for serie in list(linea.series):
                    db.delete(serie)
            db.flush()

            factura.estado = EstadoFactura.cerrada.value
            factura.cerrada_por = usuario_id
            factura.cerrada_en = datetime.now(timezone.utc)
            db.add(factura)
    except Exception:
        raise

    return _obtener_factura(db, factura_id)


def anular_factura(db: Session, factura_id: int, motivo: str, usuario_id: int) -> Factura:
    factura = _obtener_factura(db, factura_id)
    if factura.estado != EstadoFactura.abierta.value:
        raise ConflictError(
            f"Solo se puede anular una factura 'abierta' (estado actual: '{factura.estado}')"
        )
    motivo_limpio = _texto(motivo, "motivo")

    with transaccion(db):
        for linea in list(factura.lineas):
            for serie in list(linea.series):
                db.delete(serie)
        db.flush()
        factura.estado = EstadoFactura.anulada.value
        factura.anulada_por = usuario_id
        factura.anulada_en = datetime.now(timezone.utc)
        factura.motivo_anulacion = motivo_limpio
        db.add(factura)
    return _obtener_factura(db, factura_id)
