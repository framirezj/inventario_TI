from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

import app.models  # noqa: F401  (registra las 11 tablas en Base.metadata)
from app.core.config import settings
from app.core.errors import AppError
from app.features.auth.router import router as auth_router
from app.features.categorias.router import router as categorias_router
from app.features.facturas.router import router as facturas_router
from app.features.inventario_inicial.router import router as inventario_inicial_router
from app.features.productos.router import router as productos_router
from app.features.proveedores.router import router as proveedores_router
from app.features.stock.router import kardex_router
from app.features.stock.router import router as stock_router
from app.features.ubicaciones.router import router as ubicaciones_router
from app.features.unidades.router import router as unidades_router
from app.features.usuarios.router import router as usuarios_router

DESCRIPCION = """
API REST del sistema de inventario para la bodega TI (MVP v1).

- **Roles:** `admin` puede hacer todo; `user` solo lectura (GET).
- **Auth:** `POST /auth/login` (form-urlencoded `username` + `password` = PIN de 4 dígitos) devuelve un JWT Bearer.
  En Swagger usa el botón **Authorize** con tus credenciales.
- **Stock:** todo el stock se mueve con movimientos (`/facturas/{id}/cerrar`, `/stock/*`, `/unidades/*`, `/inventario-inicial/*`);
  las existencias (`/stock`) son la caché calculada por esos movimientos.
- **Facturas:** nacen `abierta` (no tocan stock), se cierran (`cerrada`) o se anulan (`anulada`). Las cerradas no se editan en v1.

Credenciales mock del seed: `admin` / `1234` (admin) y `bodega` / `5678` (user).
"""

TAGS_METADATA = [
    {"name": "auth", "description": "Inicio de sesión (username + PIN) y usuario actual."},
    {"name": "usuarios", "description": "Gestión de usuarios del sistema (solo admin)."},
    {"name": "categorias", "description": "Catálogo de categorías de productos."},
    {"name": "proveedores", "description": "Catálogo de proveedores."},
    {"name": "productos", "description": "Catálogo de productos (serializados y por cantidad)."},
    {"name": "ubicaciones", "description": "Árbol de ubicaciones: bodega, estantes, niveles, oficinas, etc."},
    {"name": "facturas", "description": "Facturas de compra: cabecera, líneas, series, cerrar y anular."},
    {"name": "stock", "description": "Existencias, bajo mínimo, kardex y operaciones de stock (transferir, salida, ajuste)."},
    {"name": "unidades", "description": "Unidades serializadas (equipos): estados, asignaciones e historial."},
    {"name": "inventario-inicial", "description": "Carga inicial de equipos y consumibles existentes sin factura."},
]


@asynccontextmanager
async def lifespan(_: FastAPI):
    # El esquema se gestiona con Alembic (`alembic upgrade head`).
    yield


app = FastAPI(
    title="Inventario Bodega TI — API",
    version="1.0.0",
    description=DESCRIPCION,
    openapi_tags=TAGS_METADATA,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(AppError)
async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})


@app.exception_handler(IntegrityError)
async def integrity_error_handler(_: Request, exc: IntegrityError) -> JSONResponse:
    return JSONResponse(
        status_code=409,
        content={
            "detail": "Conflicto de integridad de datos (registro duplicado o referencia inválida). "
            "Revisa los datos e intenta de nuevo."
        },
    )


app.include_router(auth_router)
app.include_router(usuarios_router)
app.include_router(categorias_router)
app.include_router(proveedores_router)
app.include_router(productos_router)
app.include_router(ubicaciones_router)
app.include_router(facturas_router)
app.include_router(stock_router)
app.include_router(kardex_router)
app.include_router(unidades_router)
app.include_router(inventario_inicial_router)


@app.get("/", tags=["auth"], summary="Información básica de la API (público)")
def root():
    return {
        "nombre": "Inventario Bodega TI — API",
        "version": app.version,
        "docs": "/docs",
        "openapi": "/openapi.json",
    }
