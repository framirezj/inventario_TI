from fastapi import APIRouter, Response, status

from app.core.deps import AdminUser, CurrentUser, DbSession
from app.core.responses import errores
from app.features.facturas import service
from app.features.facturas.schemas import (
    AnularFacturaRequest,
    FacturaCreate,
    FacturaDetalle,
    FacturaLineaCreate,
    FacturaLineaRead,
    FacturaLineaSerieRead,
    FacturaLineaUpdate,
    FacturaResumen,
    FacturaUpdate,
    SeriesCreate,
)

router = APIRouter(prefix="/facturas", tags=["facturas"])


@router.get(
    "",
    response_model=list[FacturaResumen],
    summary="Listar facturas",
    description="Ordenadas de la más reciente a la más antigua. Filtros opcionales: `estado` y `proveedor_id`.",
    responses=errores(401),
)
def listar_facturas(
    db: DbSession,
    _: CurrentUser,
    estado: str | None = None,
    proveedor_id: int | None = None,
):
    return service.listar_facturas(db, estado=estado, proveedor_id=proveedor_id)


@router.get(
    "/{factura_id}",
    response_model=FacturaDetalle,
    summary="Detalle de factura con líneas y series",
    responses=errores(401, 404),
)
def obtener_factura(factura_id: int, db: DbSession, _: CurrentUser):
    return service.obtener_factura(db, factura_id)


@router.post(
    "",
    response_model=FacturaDetalle,
    status_code=status.HTTP_201_CREATED,
    summary="Crear factura abierta (solo admin)",
    description=(
        "La factura nace en estado 'abierta' y no afecta el stock hasta cerrarla. "
        "`(proveedor_id, numero_factura)` es único."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def crear_factura(data: FacturaCreate, db: DbSession, admin: AdminUser):
    return service.crear_factura(db, data, admin.id)


@router.patch(
    "/{factura_id}",
    response_model=FacturaDetalle,
    summary="Editar cabecera de factura abierta (solo admin)",
    description="Solo facturas 'abierta'. Si está cerrada o anulada responde 409.",
    responses=errores(400, 401, 403, 404, 409),
)
def actualizar_factura(factura_id: int, data: FacturaUpdate, db: DbSession, _: AdminUser):
    return service.actualizar_factura(db, factura_id, data)


@router.post(
    "/{factura_id}/lineas",
    response_model=FacturaLineaRead,
    status_code=status.HTTP_201_CREATED,
    summary="Agregar línea a factura abierta (solo admin)",
    description=(
        "Solo facturas 'abierta'. Para productos `serializado` se pueden enviar `series` (hasta `cantidad`; "
        "las que falten se agregan luego). Para productos `cantidad`, `series` debe ir vacío. "
        "Una serie no puede repetirse ni dentro de la petición, ni en otras facturas abiertas, ni como unidad existente."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def agregar_linea(factura_id: int, data: FacturaLineaCreate, db: DbSession, _: AdminUser):
    return service.agregar_linea(db, factura_id, data)


@router.patch(
    "/{factura_id}/lineas/{linea_id}",
    response_model=FacturaLineaRead,
    summary="Editar línea de factura abierta (solo admin)",
    description="Solo facturas 'abierta'. La `cantidad` no puede quedar por debajo de las series ya cargadas.",
    responses=errores(400, 401, 403, 404, 409),
)
def editar_linea(
    factura_id: int, linea_id: int, data: FacturaLineaUpdate, db: DbSession, _: AdminUser
):
    return service.editar_linea(db, factura_id, linea_id, data)


@router.delete(
    "/{factura_id}/lineas/{linea_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Eliminar línea de factura abierta (solo admin)",
    description="Solo facturas 'abierta'. Elimina también las series en staging de la línea.",
    responses=errores(401, 403, 404, 409),
)
def eliminar_linea(factura_id: int, linea_id: int, db: DbSession, _: AdminUser):
    service.eliminar_linea(db, factura_id, linea_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{factura_id}/lineas/{linea_id}/series",
    response_model=list[FacturaLineaSerieRead],
    status_code=status.HTTP_201_CREATED,
    summary="Agregar números de serie a una línea serializada (solo admin)",
    description=(
        "Solo facturas 'abierta' y líneas de productos serializados. El total de series de la línea no puede "
        "superar la `cantidad`. Las series quedan en staging hasta cerrar la factura."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def agregar_series(
    factura_id: int, linea_id: int, data: SeriesCreate, db: DbSession, _: AdminUser
):
    return service.agregar_series(db, factura_id, linea_id, data.numeros)


@router.delete(
    "/{factura_id}/lineas/{linea_id}/series/{serie_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Quitar un número de serie de una línea (solo admin)",
    description="Solo facturas 'abierta'. Libera el número de serie en staging.",
    responses=errores(401, 403, 404, 409),
)
def eliminar_serie(
    factura_id: int, linea_id: int, serie_id: int, db: DbSession, _: AdminUser
):
    service.eliminar_serie(db, factura_id, linea_id, serie_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{factura_id}/cerrar",
    response_model=FacturaDetalle,
    summary="Cerrar factura: genera stock y unidades (solo admin)",
    description=(
        "Valida todas las líneas y series; crea unidades (serializados) y movimientos de entrada; actualiza "
        "existencias; limpia las series en staging. Todo ocurre en una sola transacción (todo o nada). "
        "Errores: 400 si no hay líneas; 409 si alguna línea serializada no tiene exactamente `cantidad` series, "
        "si una serie ya existe como unidad, o si la factura no está 'abierta'."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def cerrar_factura(factura_id: int, db: DbSession, admin: AdminUser):
    return service.cerrar_factura(db, factura_id, admin.id)


@router.post(
    "/{factura_id}/anular",
    response_model=FacturaDetalle,
    summary="Anular factura abierta (solo admin)",
    description=(
        "Solo facturas 'abierta'. Requiere `motivo` (no vacío). Limpia las series en staging y no toca stock. "
        "Las facturas cerradas no se anulan ni se revierten en v1 (409)."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def anular_factura(factura_id: int, data: AnularFacturaRequest, db: DbSession, admin: AdminUser):
    return service.anular_factura(db, factura_id, data.motivo, admin.id)
