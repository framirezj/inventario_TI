def test_factura_abierta_no_afecta_stock_y_falla_sin_series(client, admin_headers, base_data):
    fac = client.post(
        "/facturas",
        json={"proveedor_id": base_data["proveedor"]["id"], "numero_factura": "F-100"},
        headers=admin_headers,
    )
    assert fac.status_code == 201
    fid = fac.json()["id"]

    # Línea serializada con 1 de 2 series
    linea = client.post(
        f"/facturas/{fid}/lineas",
        json={
            "producto_id": base_data["laptop"]["id"],
            "cantidad": 2,
            "costo_unitario": "1000.00",
            "ubicacion_destino_id": base_data["bodega"]["id"],
            "series": ["SN-LAP-1"],
        },
        headers=admin_headers,
    )
    assert linea.status_code == 201

    # Mientras está abierta no hay stock ni unidades
    assert client.get("/stock", headers=admin_headers).json() == []
    assert client.get("/unidades", headers=admin_headers).json() == []

    # Cerrar sin completar series -> 409 sin cambios parciales
    cierre = client.post(f"/facturas/{fid}/cerrar", headers=admin_headers)
    assert cierre.status_code == 409
    assert client.get("/unidades", headers=admin_headers).json() == []


def test_factura_cerrar_completa_crea_unidades_y_stock(client, admin_headers, base_data):
    fac = client.post(
        "/facturas",
        json={"proveedor_id": base_data["proveedor"]["id"], "numero_factura": "F-200"},
        headers=admin_headers,
    ).json()
    fid = fac["id"]

    linea = client.post(
        f"/facturas/{fid}/lineas",
        json={
            "producto_id": base_data["laptop"]["id"],
            "cantidad": 2,
            "costo_unitario": "900.00",
            "ubicacion_destino_id": base_data["bodega"]["id"],
            "series": ["SN-F200-1"],
        },
        headers=admin_headers,
    ).json()
    client.post(
        f"/facturas/{fid}/lineas/{linea['id']}/series",
        json={"numeros": ["SN-F200-2"]},
        headers=admin_headers,
    )
    client.post(
        f"/facturas/{fid}/lineas",
        json={
            "producto_id": base_data["mouse"]["id"],
            "cantidad": 10,
            "costo_unitario": "10.00",
            "ubicacion_destino_id": base_data["bodega"]["id"],
        },
        headers=admin_headers,
    )

    cerrada = client.post(f"/facturas/{fid}/cerrar", headers=admin_headers)
    assert cerrada.status_code == 200
    assert cerrada.json()["estado"] == "cerrada"
    assert len(client.get("/unidades", headers=admin_headers).json()) == 2

    # Cerrada no se anula
    assert (
        client.post(f"/facturas/{fid}/anular", json={"motivo": "error"}, headers=admin_headers).status_code
        == 409
    )


def test_factura_anular_abierta_libera_series(client, admin_headers, base_data):
    fac = client.post(
        "/facturas",
        json={"proveedor_id": base_data["proveedor"]["id"], "numero_factura": "F-300"},
        headers=admin_headers,
    ).json()
    fid = fac["id"]

    client.post(
        f"/facturas/{fid}/lineas",
        json={
            "producto_id": base_data["laptop"]["id"],
            "cantidad": 1,
            "costo_unitario": "500.00",
            "ubicacion_destino_id": base_data["bodega"]["id"],
            "series": ["SN-LIBRE-1"],
        },
        headers=admin_headers,
    )

    anulada = client.post(
        f"/facturas/{fid}/anular",
        json={"motivo": "Factura duplicada"},
        headers=admin_headers,
    )
    assert anulada.status_code == 200
    assert anulada.json()["estado"] == "anulada"
    assert anulada.json()["motivo_anulacion"] == "Factura duplicada"
