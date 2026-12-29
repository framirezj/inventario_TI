from collections.abc import Generator

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

import app.models  # noqa: F401
from app.core.db import get_db
from app.core.security import hash_pin
from app.features.usuarios.models import Usuario
from app.main import app


@pytest.fixture()
def db_session(tmp_path) -> Generator[Session, None, None]:
    """Crea una BD SQLite aislada aplicando las migraciones reales de Alembic."""
    db_file = tmp_path / "test_inventario.db"
    db_url = f"sqlite:///{db_file.as_posix()}"

    alembic_cfg = Config("alembic.ini")
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(db_url, connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_conn, _connection_record):
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(
        bind=engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    session = TestingSessionLocal()
    try:
        # Usuarios base: admin (1234) y user (5678)
        session.add_all(
            [
                Usuario(
                    username="admin",
                    nombre="Administrador",
                    pin_hash=hash_pin("1234"),
                    rol="admin",
                    activo=True,
                ),
                Usuario(
                    username="bodega",
                    nombre="Operador Bodega",
                    pin_hash=hash_pin("5678"),
                    rol="user",
                    activo=True,
                ),
            ]
        )
        session.commit()
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _login(client: TestClient, username: str, pin: str) -> dict[str, str]:
    resp = client.post(
        "/auth/login",
        data={"username": username, "password": pin},
    )
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def admin_headers(client: TestClient) -> dict[str, str]:
    return _login(client, "admin", "1234")


@pytest.fixture()
def user_headers(client: TestClient) -> dict[str, str]:
    return _login(client, "bodega", "5678")


@pytest.fixture()
def base_data(client: TestClient, admin_headers: dict[str, str]) -> dict:
    """Crea categoría, proveedor, ubicaciones y dos productos (serializado y cantidad)."""
    cat = client.post("/categorias", json={"nombre": "Hardware"}, headers=admin_headers).json()
    prov = client.post("/proveedores", json={"nombre": "TecnoTest S.A."}, headers=admin_headers).json()
    bodega = client.post(
        "/ubicaciones",
        json={"nombre": "Bodega Central", "tipo": "bodega", "codigo": "BOD-1"},
        headers=admin_headers,
    ).json()
    oficina = client.post(
        "/ubicaciones",
        json={"nombre": "Oficina TI", "tipo": "oficina", "parent_id": bodega["id"]},
        headers=admin_headers,
    ).json()
    taller = client.post(
        "/ubicaciones",
        json={"nombre": "Servicio Técnico", "tipo": "zona"},
        headers=admin_headers,
    ).json()
    laptop = client.post(
        "/productos",
        json={
            "sku": "LAP-TEST",
            "nombre": "Laptop Test",
            "categoria_id": cat["id"],
            "tipo_seguimiento": "serializado",
            "stock_minimo": 1,
        },
        headers=admin_headers,
    ).json()
    mouse = client.post(
        "/productos",
        json={
            "sku": "MOU-TEST",
            "nombre": "Mouse Test",
            "categoria_id": cat["id"],
            "tipo_seguimiento": "cantidad",
            "stock_minimo": 5,
        },
        headers=admin_headers,
    ).json()
    return {
        "categoria": cat,
        "proveedor": prov,
        "bodega": bodega,
        "oficina": oficina,
        "taller": taller,
        "laptop": laptop,
        "mouse": mouse,
    }
