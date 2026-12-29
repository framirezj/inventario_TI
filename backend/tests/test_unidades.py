def _crear_unidad(client, admin_headers, base_data, serie="SN-UNI-1"):
    resp = client.post(
        "/inventario-inicial/unidades",
        json={
            "producto_id": base_data["laptop"]["id"],
            "numero_serie": serie,
            "ubicacion_id": base_data["bodega"]["id"],
            "estado": "en_bodega",
            "motivo": "Alta test",
        },
        headers=admin_headers,
    )
    assert resp.status_code == 201
    return resp.json()


def test_unidad_ciclo_completo_estados(client, admin_headers, base_data):
    u = _crear_unidad(client, admin_headers, base_data)
    uid = u["id"]

    # asignar
    r = client.post(
        f"/unidades/{uid}/asignar",
        json={"ubicacion_id": base_data["oficina"]["id"], "asignado_a": "Carlos"},
        headers=admin_headers,
    )
    assert r.status_code == 200 and r.json()["estado"] == "asignado"

    # reparar
    r = client.post(
        f"/unidades/{uid}/reparar",
        json={"ubicacion_id": base_data["taller"]["id"], "motivo": "Falla teclado"},
        headers=admin_headers,
    )
    assert r.status_code == 200 and r.json()["estado"] == "en_reparo"

    # devolver
    r = client.post(
        f"/unidades/{uid}/devolver",
        json={"ubicacion_id": base_data["bodega"]["id"]},
        headers=admin_headers,
    )
    assert r.status_code == 200 and r.json()["estado"] == "en_bodega"

    # baja -> reactivar
    r = client.post(f"/unidades/{uid}/baja", json={"motivo": "Obsoleto"}, headers=admin_headers)
    assert r.status_code == 200 and r.json()["estado"] == "dado_de_baja"
    assert r.json()["ubicacion_actual_id"] is None

    r = client.post(
        f"/unidades/{uid}/reactivar",
        json={"ubicacion_id": base_data["bodega"]["id"], "motivo": "Recuperado"},
        headers=admin_headers,
    )
    assert r.status_code == 200 and r.json()["estado"] == "en_bodega"

    hist = client.get(f"/unidades/{uid}/historial", headers=admin_headers)
    assert hist.status_code == 200
    assert len(hist.json()) == 6


def test_unidad_transicion_invalida_409(client, admin_headers, base_data):
    u = _crear_unidad(client, admin_headers, base_data, serie="SN-UNI-2")
    # No se puede devolver una unidad que ya está en_bodega
    r = client.post(
        f"/unidades/{u['id']}/devolver",
        json={"ubicacion_id": base_data["bodega"]["id"]},
        headers=admin_headers,
    )
    assert r.status_code == 409


def test_unidad_patch_no_permite_editar_serie(client, admin_headers, base_data):
    u = _crear_unidad(client, admin_headers, base_data, serie="SN-UNI-3")
    ok = client.patch(
        f"/unidades/{u['id']}",
        json={"codigo_activo": "ACT-999"},
        headers=admin_headers,
    )
    assert ok.status_code == 200 and ok.json()["codigo_activo"] == "ACT-999"

    bad = client.patch(
        f"/unidades/{u['id']}",
        json={"numero_serie": "OTRA"},
        headers=admin_headers,
    )
    assert bad.status_code == 422
