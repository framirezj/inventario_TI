def test_carga_inicial_unidad_asignada(client, admin_headers, base_data):
    resp = client.post(
        "/inventario-inicial/unidades",
        json={
            "producto_id": base_data["laptop"]["id"],
            "numero_serie": "SN-INI-1",
            "ubicacion_id": base_data["oficina"]["id"],
            "estado": "asignado",
            "asignado_a": "María López",
            "motivo": "Inventario físico inicial",
        },
        headers=admin_headers,
    )
    assert resp.status_code == 201
    assert resp.json()["factura_linea_id"] is None
    assert resp.json()["asignado_a"] == "María López"


def test_carga_inicial_stock(client, admin_headers, base_data):
    resp = client.post(
        "/inventario-inicial/stock",
        json={
            "producto_id": base_data["mouse"]["id"],
            "ubicacion_id": base_data["bodega"]["id"],
            "cantidad": 8,
            "motivo": "Saldo inicial",
        },
        headers=admin_headers,
    )
    assert resp.status_code == 201
    assert resp.json()["tipo"] == "carga_inicial"


def test_carga_inicial_lote_todo_o_nada(client, admin_headers, base_data):
    # El segundo ítem repite serie -> todo el lote debe revertirse
    resp = client.post(
        "/inventario-inicial/lote",
        json={
            "unidades": [
                {
                    "producto_id": base_data["laptop"]["id"],
                    "numero_serie": "SN-LOTE-DUP",
                    "ubicacion_id": base_data["bodega"]["id"],
                    "estado": "en_bodega",
                    "motivo": "Lote",
                },
                {
                    "producto_id": base_data["laptop"]["id"],
                    "numero_serie": "SN-LOTE-DUP",
                    "ubicacion_id": base_data["bodega"]["id"],
                    "estado": "en_bodega",
                    "motivo": "Lote",
                },
            ],
            "stock": [
                {
                    "producto_id": base_data["mouse"]["id"],
                    "ubicacion_id": base_data["bodega"]["id"],
                    "cantidad": 5,
                    "motivo": "Lote",
                }
            ],
        },
        headers=admin_headers,
    )
    assert resp.status_code in (400, 409)
    assert client.get("/unidades", headers=admin_headers).json() == []
    assert client.get("/stock", headers=admin_headers).json() == []
