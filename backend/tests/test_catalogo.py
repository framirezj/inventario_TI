# Categorías
def test_categorias_crear_duplicada_y_desactivar(client, admin_headers):
    c = client.post("/categorias", json={"nombre": "Redes"}, headers=admin_headers)
    assert c.status_code == 201
    cid = c.json()["id"]

    dup = client.post("/categorias", json={"nombre": "Redes"}, headers=admin_headers)
    assert dup.status_code == 409

    off = client.patch(f"/categorias/{cid}", json={"activo": False}, headers=admin_headers)
    assert off.status_code == 200
    assert off.json()["activo"] is False


def test_categorias_user_solo_lectura(client, admin_headers, user_headers):
    client.post("/categorias", json={"nombre": "Cables"}, headers=admin_headers)
    assert client.get("/categorias", headers=user_headers).status_code == 200
    assert client.post("/categorias", json={"nombre": "Nope"}, headers=user_headers).status_code == 403


# Proveedores
def test_proveedores_crear_buscar_y_editar(client, admin_headers):
    p = client.post(
        "/proveedores",
        json={"nombre": "Andina Tech", "nit": "900123456"},
        headers=admin_headers,
    )
    assert p.status_code == 201
    pid = p.json()["id"]

    search = client.get("/proveedores", params={"q": "900123"}, headers=admin_headers)
    assert search.status_code == 200
    assert len(search.json()) == 1

    upd = client.patch(f"/proveedores/{pid}", json={"telefono": "555-0100"}, headers=admin_headers)
    assert upd.status_code == 200
    assert upd.json()["telefono"] == "555-0100"


def test_proveedores_user_no_puede_crear(client, user_headers):
    resp = client.post("/proveedores", json={"nombre": "X"}, headers=user_headers)
    assert resp.status_code == 403


# Productos
def test_productos_sku_duplicado_y_filtros(client, admin_headers, base_data):
    dup = client.post(
        "/productos",
        json={
            "sku": base_data["laptop"]["sku"],
            "nombre": "Otra Laptop",
            "categoria_id": base_data["categoria"]["id"],
            "tipo_seguimiento": "serializado",
        },
        headers=admin_headers,
    )
    assert dup.status_code == 409

    seriales = client.get(
        "/productos", params={"tipo_seguimiento": "serializado"}, headers=admin_headers
    )
    assert seriales.status_code == 200
    assert len(seriales.json()) == 1
    assert seriales.json()[0]["sku"] == "LAP-TEST"


def test_productos_desactivar(client, admin_headers, base_data):
    pid = base_data["mouse"]["id"]
    resp = client.patch(f"/productos/{pid}", json={"activo": False}, headers=admin_headers)
    assert resp.status_code == 200
    assert resp.json()["activo"] is False


# Ubicaciones
def test_ubicaciones_arbol_y_ciclo_prohibido(client, admin_headers, base_data):
    bodega_id = base_data["bodega"]["id"]
    oficina_id = base_data["oficina"]["id"]

    # Evitar ciclo: bodega no puede ser hija de su propia oficina
    ciclo = client.patch(
        f"/ubicaciones/{bodega_id}",
        json={"parent_id": oficina_id},
        headers=admin_headers,
    )
    assert ciclo.status_code == 400


def test_ubicaciones_codigo_duplicado(client, admin_headers, base_data):
    dup = client.post(
        "/ubicaciones",
        json={"nombre": "Otra Bodega", "tipo": "bodega", "codigo": base_data["bodega"]["codigo"]},
        headers=admin_headers,
    )
    assert dup.status_code == 409
