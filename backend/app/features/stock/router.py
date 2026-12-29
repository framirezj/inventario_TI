from datetime import date

from fastapi import APIRouter, status

from app.core.deps import AdminUser, CurrentUser, DbSession
from app.core.responses import errores
from app.features.stock import service
from app.features.stock.schemas import (
    AjusteRequest,
    ExistenciaRead,
    MovimientoRead,
    ProductoBajoMinimoRead,
    SalidaRequest,
    TransferenciaRequest,
)

router = APIRouter(prefix="/stock", tags=["stock"])
kardex_router = APIRouter(prefix="/productos", tags=["stock"])


@router.get(
    "",
    response_model=list[ExistenciaRead],
    summary="Listar existencias (stock por producto y ubicación)",
    description=(
        "Saldos actuales calculados por los movimientos. Filtros opcionales: `producto_id`, `ubicacion_id` y "
        "`solo_con_stock=true` (oculta filas en 0)."
    ),
    responses=errores(401),
)
def listar_existencias(
    db: DbSession,
    _: CurrentUser,
    producto_id: int | None = None,
    ubicacion_id: int | None = None,
    solo_con_stock: bool = False,
):
    return service.listar_existencias(
        db, producto_id=producto_id, ubicacion_id=ubicacion_id, solo_con_stock=solo_con_stock
    )


@router.get(
    "/bajo-minimo",
    response_model=list[ProductoBajoMinimoRead],
    summary="Productos por cantidad con stock total por debajo del mínimo",
    description=(
        "Solo productos `cantidad` activos. `stock_total` es la suma de existencias en todas las ubicaciones; "
        "se incluye el producto si `stock_total < stock_minimo`."
    ),
    responses=errores(401),
)
def productos_bajo_minimo(db: DbSession, _: CurrentUser):
    return service.productos_bajo_minimo(db)


@router.post(
    "/transferir",
    response_model=MovimientoRead,
    status_code=status.HTTP_201_CREATED,
    summary="Transferir stock entre ubicaciones (solo admin)",
    description=(
        "Solo productos por cantidad. Genera un movimiento 'transferencia'. Origen y destino pueden coincidir. "
        "Si el origen no tiene stock suficiente responde 409."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def transferir_stock(data: TransferenciaRequest, db: DbSession, admin: AdminUser):
    return service.transferir_stock(
        db,
        producto_id=data.producto_id,
        ubicacion_origen_id=data.ubicacion_origen_id,
        ubicacion_destino_id=data.ubicacion_destino_id,
        cantidad=data.cantidad,
        motivo=data.motivo,
        usuario_id=admin.id,
    )


@router.post(
    "/salidas",
    response_model=MovimientoRead,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar salida/consumo de stock (solo admin)",
    description=(
        "Solo productos por cantidad. Genera un movimiento 'salida' desde la ubicación indicada. "
        "`asignado_a` es un texto libre opcional (responsable/receptor)."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def salida_stock(data: SalidaRequest, db: DbSession, admin: AdminUser):
    return service.salida_stock(
        db,
        producto_id=data.producto_id,
        ubicacion_id=data.ubicacion_id,
        cantidad=data.cantidad,
        asignado_a=data.asignado_a,
        motivo=data.motivo,
        usuario_id=admin.id,
    )


@router.post(
    "/ajustes",
    response_model=MovimientoRead,
    status_code=status.HTTP_201_CREATED,
    summary="Ajustar stock ± en una ubicación (solo admin)",
    description=(
        "Solo productos por cantidad. `delta` positivo suma stock (lado destino) y negativo lo resta "
        "(lado origen). El motivo es obligatorio. Si el ajuste negativo deja saldo < 0, falla con 409."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def ajustar_stock(data: AjusteRequest, db: DbSession, admin: AdminUser):
    return service.ajustar_stock(
        db,
        producto_id=data.producto_id,
        ubicacion_id=data.ubicacion_id,
        delta=data.delta,
        motivo=data.motivo,
        usuario_id=admin.id,
    )


@kardex_router.get(
    "/{producto_id}/kardex",
    response_model=list[MovimientoRead],
    summary="Kardex de un producto (movimientos ordenados por fecha)",
    description=(
        "Movimientos del producto de más antiguo a más reciente. Filtros opcionales: `tipo` y rango de fechas "
        "`desde` / `hasta` (formato YYYY-MM-DD, inclusivas)."
    ),
    responses=errores(400, 401, 404),
)
def kardex_producto(
    producto_id: int,
    db: DbSession,
    _: CurrentUser,
    tipo: str | None = None,
    desde: date | None = None,
    hasta: date | None = None,
):
    return service.kardex_producto(db, producto_id, tipo=tipo, desde=desde, hasta=hasta)
