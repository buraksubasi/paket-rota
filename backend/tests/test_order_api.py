import base64
import time

import httpx
import pytest
from fastapi.testclient import TestClient

from app import auth, order_routes, trendyol
from app.main import app

from .samples import model1, model2

ENV = {
    "TGO_SUPPLIER_ID": "107385", "TGO_API_KEY": "key", "TGO_API_SECRET": "secret",
    "TGO_EXECUTOR_EMAIL": "me@example.com", "APP_PASSWORD": "parola",
    "SESSION_SECRET": "x" * 32, "COOKIE_SECURE": "false",
}


@pytest.fixture
def env(monkeypatch):
    for name, value in ENV.items():
        monkeypatch.setenv(name, value)


@pytest.fixture
def client(env):
    client = TestClient(app)
    assert client.post("/api/login", json={"password": "parola"}).status_code == 204
    return client


def fake(monkeypatch, handler):
    requests = []

    def record(request):
        requests.append(request)
        return handler(request)

    monkeypatch.setattr(trendyol, "transport", httpx.MockTransport(record))
    return requests


def page(content, total_pages=1):
    return httpx.Response(200, json={"content": content, "totalPages": total_pages})


def test_request_headers_params_and_sorting(client, monkeypatch):
    requests = fake(monkeypatch, lambda r: page(
        [model1(packageCreationDate=1), model2(packageCreationDate=2)]
    ))
    response = client.get("/api/orders?hours=72")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert [o["code"] for o in response.json()["orders"]] == ["1E2", "1E1"]
    request = requests[0]
    assert request.method == "GET"
    assert str(request.url).startswith(
        "https://api.tgoapis.com/integrator/order/meal/suppliers/107385/packages?"
    )
    assert request.headers["user-agent"] == "107385 - SelfIntegration"
    assert request.headers["x-agentname"] == "SelfIntegration"
    assert request.headers["x-executor-user"] == "me@example.com"
    assert request.headers["authorization"] == "Basic " + base64.b64encode(b"key:secret").decode()
    params = request.url.params
    assert params["size"] == "50"
    assert params["packageStatuses"] == "Created,Picking,Invoiced,Shipped"
    start, end = (int(params[f"packageModification{k}Date"]) for k in ("Start", "End"))
    assert end - start == 72 * 3_600_000


def test_all_pages_are_read_and_duplicates_removed(client, monkeypatch):
    pages = [[model1(id="a"), model1(id="b")], [model1(id="b"), model1(id="c")]]
    requests = fake(monkeypatch, lambda r: page(pages[int(r.url.params["page"])], 2))
    data = client.get("/api/orders?status=all").json()
    assert sorted(o["id"] for o in data["orders"]) == ["a", "b", "c"]
    assert data["truncated"] is False
    assert len(requests) == 2
    assert "packageStatuses" not in requests[0].url.params


def test_page_limit_is_reported(client, monkeypatch):
    fake(monkeypatch, lambda r: page([model1(id=r.url.params["page"])], 999))
    data = client.get("/api/orders").json()
    assert data["truncated"] is True
    assert len(data["orders"]) == trendyol.MAX_PAGES


def test_cache_avoids_second_call(client, monkeypatch):
    requests = fake(monkeypatch, lambda r: page([]))
    client.get("/api/orders")
    client.get("/api/orders")
    assert len(requests) == 1


def timeout(request):
    raise httpx.ReadTimeout("x", request=request)


@pytest.mark.parametrize("handler, status", [
    (lambda r: httpx.Response(401, json={}), 502),
    (lambda r: httpx.Response(403, text="no"), 502),
    (lambda r: httpx.Response(404, text="404 page not found"), 502),
    (lambda r: httpx.Response(429, text="too.many.requests"), 503),
    (lambda r: httpx.Response(500), 502),
    (lambda r: httpx.Response(200, text="<html>"), 502),
    (timeout, 502),
])
def test_trendyol_errors(client, monkeypatch, handler, status):
    fake(monkeypatch, handler)
    response = client.get("/api/orders")
    assert response.status_code == status
    assert "Trendyol" in response.json()["detail"]


def test_missing_trendyol_settings(client, monkeypatch):
    monkeypatch.delenv("TGO_API_KEY")
    monkeypatch.setenv("TGO_EXECUTOR_EMAIL", "  ")
    response = client.get("/api/orders")
    assert response.status_code == 503
    assert response.json()["detail"].endswith("Eksik: TGO_API_KEY, TGO_EXECUTOR_EMAIL")


def test_stores(client, monkeypatch):
    fake(monkeypatch, lambda r: httpx.Response(200, json={"totalPages": 1, "restaurants": [
        {"id": 153, "name": "R", "location": {"latitude": "41.0", "longitude": "29.0"}}
    ]}))
    assert client.get("/api/stores").json() == [{"id": 153, "name": "R", "lat": 41.0, "lng": 29.0}]


@pytest.mark.parametrize("url", ["/api/orders", "/api/stores"])
def test_protected_endpoints_need_a_session(env, url):
    client = TestClient(app)
    assert client.get(url).status_code == 401
    later = int(time.time()) + 60
    expired = auth.make_token(int(time.time()) - 1)
    for cookie in ["x", f"{later}.bad", ".abc", expired]:
        response = client.get(url, headers={"cookie": f"session={cookie}"})
        assert response.status_code == 401, cookie


def test_password_change_drops_sessions(client, monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "yeni")
    assert client.get("/api/orders").status_code == 401


def test_logout(client):
    assert client.post("/api/logout").status_code == 204
    assert client.get("/api/orders").status_code == 401


def test_cookie_flags(env, monkeypatch):
    monkeypatch.delenv("COOKIE_SECURE")
    cookie = TestClient(app).post("/api/login", json={"password": "parola"}).headers["set-cookie"]
    for flag in ("HttpOnly", "Secure", "SameSite=lax", "Max-Age="):
        assert flag in cookie


def test_wrong_password_and_rate_limit(env):
    client = TestClient(app)
    for _ in range(auth.MAX_FAILURES):
        assert client.post("/api/login", json={"password": "yanlış"}).status_code == 401
    assert client.post("/api/login", json={"password": "parola"}).status_code == 429


@pytest.mark.parametrize("missing", ["APP_PASSWORD", "SESSION_SECRET"])
def test_closed_without_auth_settings(client, monkeypatch, missing):
    monkeypatch.delenv(missing)
    assert client.get("/api/orders").status_code == 503
    assert client.post("/api/login", json={"password": "parola"}).status_code == 503


def test_route_optimization_stays_open():
    body = {"base": {"lat": 41, "lng": 29}, "stops": [{"lat": 41.01, "lng": 29.01}]}
    assert TestClient(app).post("/api/optimize", json=body).status_code == 200
