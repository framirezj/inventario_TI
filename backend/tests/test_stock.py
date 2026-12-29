def _seed_consumible(client, admin_headers, base_data, cantidad=10):
    resp = client.post(
        "/inventario-inicial/stock",
        json={
            "producto_id": base_data["mouse"]["id"],
            "ubicacion_id": base_data["bodega"]["id"],
            "cantidad": cantidad,
            "motivo": "Stock inicial test",
        },
        headers=admin_headers,
    )
    assert resp.status_code == 201


def test_stock_transferir_salida_y_ajuste(client, admin_headers, base_data):
    _seed_consumible(client, admin_headers, base_data, cantidad=10)
    pid = base_data["mouse"]["id"]
    bod = base_data["bodega"]["id"]
    ofi = base_data["oficina"]["id"]

    t = client.post(
        "/stock/transferir",
        json={"producto_id": pid, "ubicacion_origen_id": bod, "ubicacion_destino_id": ofi, "cantidad": 3},
        headers=admin_headers,
    )
    assert t.status_code == 201

    s = client.post(
        "/stock/salidas",
        json={"producto_id": pid, "ubicacion_id": ofi, "cantidad": 1, "asignado_a": "Ana"},
        headers=admin_headers,
    )
    assert s.status_code == 201

    a = client.post(
        "/stock/ajustes",
        json={"producto_id": pid, "ubicacion_id": bod, "delta": -2, "motivo": "Conteo físico"},
        headers=admin_headers,
    )
    assert a.status_code == 201

    kardex = client.get(f"/productos/{pid}/kardex", headers=admin_headers)
    assert kardex.status_code == 200
    assert len(kardex.json()) == 4


def test_stock_insuficiente_409(client, admin_headers, base_data):
    _seed_consumible(client, admin_headers, base_data, cantidad=2)
    resp = client.post(
        "/stock/salidas",
        json={
            "producto_id": base_data["mouse"]["id"],
            "ubicacion_id": base_data["bodega"]["id"],
            "cantidad": 99,
        },
        headers=admin_headers,
    )
    assert resp.status_code == 409


def test_stock_bajo_minimo(client, admin_headers, base_data):
    _seed_consumible(client, admin_headers, base_data, cantidad=2)  # stock_minimo = 5
    resp = client.get("/stock/bajo-minimo", headers=admin_headers)
    assert resp.status_code == 200
    skus = [item["sku"] for item in resp.json()]
    assert base_data["mouse"]["sku"] in skus
