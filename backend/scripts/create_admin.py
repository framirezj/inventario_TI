"""Crea el usuario administrador inicial leyendo ADMIN_* desde .env / variables de entorno.

Es idempotente: si el usuario ya existe en la base de datos, no hace cambios y termina con código 0.
Ideal para ejecutarse al arrancar el contenedor Docker después de `alembic upgrade head`.

Uso (desde backend/):
    python scripts/create_admin.py
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from sqlalchemy import select  # noqa: E402

import app.models  # noqa: E402, F401
from app.core.config import settings  # noqa: E402
from app.core.db import SessionLocal  # noqa: E402
from app.features.usuarios import service as usuarios_service  # noqa: E402
from app.features.usuarios.models import Usuario  # noqa: E402
from app.features.usuarios.schemas import UsuarioCreate  # noqa: E402


def ensure_admin() -> None:
    username = settings.admin_username.strip()
    if not username:
        print("ADMIN_USERNAME vacío; se omite la creación del admin.")
        return

    with SessionLocal() as db:
        existente = db.scalar(select(Usuario).where(Usuario.username == username))
        if existente is not None:
            print(f"Admin '{username}' ya existe; no se realizaron cambios.")
            return

        usuarios_service.crear_usuario(
            db,
            UsuarioCreate(
                username=username,
                nombre=settings.admin_nombre,
                pin=settings.admin_pin,
                rol="admin",
            ),
        )
        print(f"Admin inicial '{username}' creado correctamente.")


if __name__ == "__main__":
    ensure_admin()
