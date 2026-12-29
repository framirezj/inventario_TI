from fastapi import APIRouter, status

from app.core.deps import AdminUser, CurrentUser, DbSession
from app.core.responses import errores
from app.features.stock.schemas import MovimientoRead
from app.features.unidades import service
from app.features.unidades.schemas import (
    AsignarRequest,
    DevolverRequest,
    MotivoRequest,
    ReactivarRequest,
    RepararRequest,
    UnidadRead,
    UnidadUpdate,
)

router = APIRouter(prefix="/unidades", tags=["unidades"])


@router.get(
    "",
    response_model=list[UnidadRead],
    summary="Listar unidades (equipos serializados)",
    description=(
        "Filtros opcionales: `estado` (en_bodega | asignado | en_reparo | dado_de_baja | perdido), "
        "`ubicacion_id`, `producto_id` y `q` (busca en número de serie, código de activo y asignado_a)."
    ),
    responses=errores(401),
)
def listar_unidades(
    db: DbSession,
    _: CurrentUser,
    estado: str | None = None,
    ubicacion_id: int | None = None,
    producto_id: int | None = None,
    q: str | None = None,
):
    return service.listar_unidades(
        db, estado=estado, ubicacion_id=ubicacion_id, producto_id=producto_id, q=q
    )


@router.get(
    "/{unidad_id}",
    response_model=UnidadRead,
    summary="Obtener unidad",
    responses=errores(401, 404),
)
def obtener_unidad(unidad_id: int, db: DbSession, _: CurrentUser):
    return service.obtener_unidad(db, unidad_id)


@router.get(
    "/{unidad_id}/historial",
    response_model=list[MovimientoRead],
    summary="Historial de movimientos de la unidad",
    description="Movimientos con `unidad_id` = unidad, ordenados por fecha ascendente.",
    responses=errores(401, 404),
)
def historial_unidad(unidad_id: int, db: DbSession, _: CurrentUser):
    return service.historial_unidad(db, unidad_id)


@router.patch(
    "/{unidad_id}",
    response_model=UnidadRead,
    summary="Editar metadatos de la unidad (solo admin)",
    description=(
        "Permite editar `codigo_activo`, `garantia_hasta` y `observaciones`. No modifica stock ni número de serie "
        "(enviar `numero_serie` u otro campo no permitido responde 422)."
    ),
    responses=errores(401, 403, 404, 409),
)
def actualizar_datos_unidad(unidad_id: int, data: UnidadUpdate, db: DbSession, _: AdminUser):
    return service.actualizar_datos_unidad(db, unidad_id, data)


@router.post(
    "/{unidad_id}/asignar",
    response_model=UnidadRead,
    summary="Asignar unidad a una persona/ubicación (solo admin)",
    description=(
        "Desde `en_bodega`, `asignado` o `en_reparo` (permite reasignación directa). La unidad queda `asignado` "
        "con `asignado_a` obligatorio. Genera movimiento `transferencia` (ubicación actual → destino)."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def asignar_unidad(unidad_id: int, data: AsignarRequest, db: DbSession, admin: AdminUser):
    return service.asignar_unidad(db, unidad_id, data.ubicacion_id, data.asignado_a, admin.id)


@router.post(
    "/{unidad_id}/devolver",
    response_model=UnidadRead,
    summary="Devolver unidad a bodega (solo admin)",
    description=(
        "Desde `asignado` o `en_reparo` → `en_bodega`; limpia `asignado_a`. Genera movimiento `transferencia`."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def devolver_unidad(unidad_id: int, data: DevolverRequest, db: DbSession, admin: AdminUser):
    return service.devolver_unidad(db, unidad_id, data.ubicacion_id, admin.id)


@router.post(
    "/{unidad_id}/reparar",
    response_model=UnidadRead,
    summary="Enviar unidad a reparo (solo admin)",
    description=(
        "Desde `en_bodega` o `asignado` → `en_reparo`; limpia `asignado_a`. `motivo` obligatorio. "
        "Genera movimiento `transferencia` hacia la ubicación del taller."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def enviar_a_reparo(unidad_id: int, data: RepararRequest, db: DbSession, admin: AdminUser):
    return service.enviar_a_reparo(db, unidad_id, data.ubicacion_id, data.motivo, admin.id)


@router.post(
    "/{unidad_id}/baja",
    response_model=UnidadRead,
    summary="Dar de baja una unidad (solo admin)",
    description=(
        "Desde estados activos → `dado_de_baja`; limpia ubicación y responsable. `motivo` obligatorio. "
        "Genera movimiento `salida` desde la ubicación actual. La unidad se puede reactivar luego."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def dar_de_baja(unidad_id: int, data: MotivoRequest, db: DbSession, admin: AdminUser):
    return service.dar_de_baja(db, unidad_id, data.motivo, admin.id)


@router.post(
    "/{unidad_id}/perdida",
    response_model=UnidadRead,
    summary="Marcar unidad como perdida (solo admin)",
    description=(
        "Desde estados activos → `perdido`; limpia ubicación y responsable. `motivo` obligatorio. "
        "Genera movimiento `salida` desde la ubicación actual."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def marcar_perdida(unidad_id: int, data: MotivoRequest, db: DbSession, admin: AdminUser):
    return service.marcar_perdida(db, unidad_id, data.motivo, admin.id)


@router.post(
    "/{unidad_id}/reactivar",
    response_model=UnidadRead,
    status_code=status.HTTP_200_OK,
    summary="Reactivar unidad dada de baja o perdida (solo admin)",
    description=(
        "Desde `dado_de_baja` o `perdido` → `en_bodega` en la ubicación indicada. `motivo` obligatorio. "
        "Genera movimiento `carga_inicial`."
    ),
    responses=errores(400, 401, 403, 404, 409),
)
def reactivar_unidad(unidad_id: int, data: ReactivarRequest, db: DbSession, admin: AdminUser):
    return service.reactivar_unidad(db, unidad_id, data.ubicacion_id, data.motivo, admin.id)
