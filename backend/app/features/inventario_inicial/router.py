from fastapi import APIRouter, status

from app.core.deps import AdminUser, DbSession
from app.core.responses import errores
from app.features.inventario_inicial import service
from app.features.inventario_inicial.schemas import (
    CargarLoteRequest,
    CargarLoteResponse,
    CargarStockInicialRequest,
    CargarUnidadInicialRequest,
)
from app.features.stock.schemas import MovimientoRead
from app.features.unidades.schemas import UnidadRead

router = APIRouter(prefix="/inventario-inicial", tags=["inventario-inicial"])


@router.post(
    "/unidades",
    response_model=UnidadRead,
    status_code=status.HTTP_201_CREATED,
    summary="Cargar un equipo serializado existente sin factura (solo admin)",
    description=(
        "Crea la unidad (con factura_linea_id = null) y un movimiento 'carga_inicial' con motivo obligatorio. "
        "Estados permitidos: en_bodega, asignado (exige asignado_a), en_reparo."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def cargar_unidad_inicial(data: CargarUnidadInicialRequest, db: DbSession, admin: AdminUser):
    return service.cargar_unidad_inicial(db, data, admin.id)


@router.post(
    "/stock",
    response_model=MovimientoRead,
    status_code=status.HTTP_201_CREATED,
    summary="Cargar stock inicial de un producto por cantidad sin factura (solo admin)",
    description="Genera un movimiento 'carga_inicial' con motivo obligatorio hacia la ubicación indicada.",
    responses=errores(400, 401, 403, 404, 409),
)
def cargar_stock_inicial(data: CargarStockInicialRequest, db: DbSession, admin: AdminUser):
    return service.cargar_stock_inicial(db, data, admin.id)


@router.post(
    "/lote",
    response_model=CargarLoteResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Cargar inventario inicial en lote: unidades y/o stock (solo admin)",
    description=(
        "Todo el lote se procesa en una sola transacción: si un ítem falla, no se guarda ninguno. "
        "Debe incluir al menos una unidad o un ítem de stock."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def cargar_inicial_lote(data: CargarLoteRequest, db: DbSession, admin: AdminUser):
    unidades, movimientos = service.cargar_inicial_lote(db, data, admin.id)
    return CargarLoteResponse(unidades_creadas=unidades, movimientos_creados=movimientos)
