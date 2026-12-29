def test_login_ok(client):
    resp = client.post("/auth/login", data={"username": "admin", "password": "1234"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["token_type"] == "bearer"
    assert body["usuario"]["username"] == "admin"
    assert body["usuario"]["rol"] == "admin"


def test_login_pin_incorrecto_401(client):
    resp = client.post("/auth/login", data={"username": "admin", "password": "9999"})
    assert resp.status_code == 401


def test_auth_me_con_y_sin_token(client, admin_headers):
    assert client.get("/auth/me").status_code == 401
    resp = client.get("/auth/me", headers=admin_headers)
    assert resp.status_code == 200
    assert resp.json()["username"] == "admin"
