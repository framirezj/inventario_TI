def test_admin_crea_y_lista_usuarios(client, admin_headers):
    resp = client.post(
        "/usuarios",
        json={"username": "nuevo", "nombre": "Nuevo Operador", "pin": "4321", "rol": "user"},
        headers=admin_headers,
    )
    assert resp.status_code == 201
    assert resp.json()["username"] == "nuevo"

    lista = client.get("/usuarios", headers=admin_headers)
    assert lista.status_code == 200
    assert len(lista.json()) == 3


def test_user_no_puede_acceder_a_usuarios(client, user_headers):
    assert client.get("/usuarios", headers=user_headers).status_code == 403
    assert (
        client.post(
            "/usuarios",
            json={"username": "x", "nombre": "X", "pin": "1111", "rol": "user"},
            headers=user_headers,
        ).status_code
        == 403
    )


def test_cambiar_pin_y_logearse(client, admin_headers):
    usuarios = client.get("/usuarios", headers=admin_headers).json()
    bodega = next(u for u in usuarios if u["username"] == "bodega")

    upd = client.patch(f"/usuarios/{bodega['id']}/pin", json={"pin": "7777"}, headers=admin_headers)
    assert upd.status_code == 200

    assert client.post("/auth/login", data={"username": "bodega", "password": "5678"}).status_code == 401
    assert client.post("/auth/login", data={"username": "bodega", "password": "7777"}).status_code == 200
