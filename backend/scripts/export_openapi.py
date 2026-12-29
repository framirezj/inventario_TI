"""Genera docs/openapi.json a partir de la app FastAPI.

Uso (desde backend/):
    python scripts/export_openapi.py

No necesita conexión a la base de datos: solo importa la app y serializa su esquema OpenAPI.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402


def main() -> None:
    salida = BACKEND_DIR.parent / "docs" / "openapi.json"
    salida.parent.mkdir(parents=True, exist_ok=True)

    contrato = app.openapi()
    salida.write_text(json.dumps(contrato, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    rutas = contrato.get("paths", {})
    operaciones = sum(
        1 for metodos in rutas.values() for metodo in metodos if metodo in {"get", "post", "put", "patch", "delete"}
    )
    esquemas = len(contrato.get("components", {}).get("schemas", {}))
    print(f"OpenAPI exportado a {salida}")
    print(f"  Rutas: {len(rutas)} | Operaciones: {operaciones} | Esquemas: {esquemas}")


if __name__ == "__main__":
    main()
