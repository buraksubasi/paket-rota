import random
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.maps_links import build_maps_urls

client = TestClient(app)
BASE = {"lat": 41.0082, "lng": 28.9784, "name": "Depo"}


def stops(count, seed=1):
    rng = random.Random(seed)
    return [
        {"lat": rng.uniform(40.95, 41.1), "lng": rng.uniform(28.85, 29.15)} for _ in range(count)
    ]


def post(body):
    return client.post("/api/optimize", json=body)


def test_health():
    assert client.get("/api/health").json() == {"status": "ok"}


def test_optimize_response_is_consistent():
    response = post({"base": BASE, "stops": stops(15)})
    assert response.status_code == 200
    data = response.json()
    legs = [s["leg_distance_m"] for s in data["ordered_stops"]]
    assert sum(legs) + data["return_leg_distance_m"] == data["total_distance_m"]
    assert data["total_distance_m"] <= data["input_order_distance_m"]
    assert [s["order"] for s in data["ordered_stops"]] == list(range(1, 16))
    assert sorted(s["id"] for s in data["ordered_stops"]) == sorted(f"P{i}" for i in range(1, 16))
    assert data["distance_type"] == "haversine"


def test_generated_ids_do_not_collide_with_given_ids():
    body = {"base": BASE, "stops": [{**s} for s in stops(3)]}
    body["stops"][1]["id"] = "P1"
    ids = [s["id"] for s in post(body).json()["ordered_stops"]]
    assert sorted(ids) == ["P1", "P2", "P3"]


@pytest.mark.parametrize(
    "body",
    [
        {"base": BASE, "stops": []},
        {"base": BASE, "stops": stops(201)},
        {"stops": stops(2)},
        {"base": BASE, "stops": [{"lat": 91, "lng": 29}]},
        {"base": BASE, "stops": [{"lat": 41, "lng": 181}]},
        {"base": {"lat": -91, "lng": 0}, "stops": stops(1)},
        {"base": BASE, "stops": [{**s, "id": "A"} for s in stops(2)]},
    ],
)
def test_invalid_input_returns_422(body):
    assert post(body).status_code == 422


def test_nan_returns_422_not_500():
    raw = '{"base":{"lat":NaN,"lng":29},"stops":[{"lat":41,"lng":29}]}'
    response = client.post(
        "/api/optimize", content=raw, headers={"content-type": "application/json"}
    )
    assert response.status_code == 422


@pytest.mark.parametrize("count", [1, 2, 9, 10, 11, 12, 25])
@pytest.mark.parametrize("waypoints", [3, 9])
def test_maps_urls_cover_whole_tour(count, waypoints):
    base = (41.0, 29.0)
    route = [base, *[(41 + i / 1000, 29.0) for i in range(1, count + 1)], base]
    covered = []
    for url in build_maps_urls(route, waypoints):
        query = parse_qs(urlparse(url).query)
        middle = query["waypoints"][0].split("|") if "waypoints" in query else []
        assert len(middle) <= waypoints
        part = [query["origin"][0], *middle, query["destination"][0]]
        if covered:
            assert part[0] == covered[-1]
            part = part[1:]
        covered += part
    assert covered == [f"{a:.6f},{b:.6f}" for a, b in route]


@pytest.mark.parametrize("value, expected", [
    ("41.0082, 28.9784", {"lat": 41.0082, "lng": 28.9784, "name": "Restoran"}),
    ("", None),
    ("41,0082, 28,9784", None),
    ("91, 29", None),
    ("41.0", None),
])
def test_config_base(monkeypatch, value, expected):
    monkeypatch.setenv("BASE_LOCATION", value)
    monkeypatch.delenv("BASE_NAME", raising=False)
    assert client.get("/api/config").json() == {"base": expected}
