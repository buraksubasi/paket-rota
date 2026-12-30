import itertools
import random

import pytest
from fastapi.testclient import TestClient

from app.distance import HaversineProvider
from app.main import app
from app.priority import solve_with_priority

client = TestClient(app)


def tour_cost(matrix, order):
    path = [0, *order, 0]
    return sum(matrix[a][b] for a, b in zip(path, path[1:]))


def best_with_prefix(matrix, priority):
    rest = [n for n in range(1, len(matrix)) if n not in priority]
    return min(tour_cost(matrix, [*priority, *p]) for p in itertools.permutations(rest))


def check(matrix, priority):
    order = solve_with_priority(matrix, priority)
    assert order[: len(priority)] == priority
    assert sorted(order) == list(range(1, len(matrix)))
    assert tour_cost(matrix, order) == best_with_prefix(matrix, priority)


@pytest.mark.parametrize("count", [1, 2, 3])
@pytest.mark.parametrize("seed", range(3))
def test_matches_brute_force(seed, count):
    rng = random.Random(seed)
    points = [(rng.uniform(40.9, 41.1), rng.uniform(28.8, 29.2)) for _ in range(9)]
    check(HaversineProvider().matrix(points), rng.sample(range(1, 9), count))


@pytest.mark.parametrize("seed", range(4))
def test_asymmetric_matrix(seed):
    rng = random.Random(seed)
    matrix = [[0 if i == j else rng.randint(1, 1000) for j in range(8)] for i in range(8)]
    check(matrix, rng.sample(range(1, 8), 2))


@pytest.mark.parametrize("points, priority", [
    ([(41, 29), (41.01, 29.01)], []),
    ([(41, 29), (41.01, 29.01)], [1]),
    ([(41, 29), (41.01, 29), (41.02, 29), (41.03, 29)], [3, 1, 2]),
    ([(41, 29), (41.01, 29), (41.02, 29), (41.03, 29)], [3, 1]),
    ([(41, 29), (41.01, 29), (41.01, 29), (41.01, 29)], [2]),
])
def test_edge_cases(points, priority):
    check(HaversineProvider().matrix(points), priority)


def body(**extra):
    stops = [{"id": f"s{i}", "lat": 41 + i / 100, "lng": 29} for i in range(1, 7)]
    return {"base": {"lat": 41, "lng": 29}, "stops": stops, **extra}


def test_api_keeps_priority_order():
    data = client.post("/api/optimize", json=body(priority_ids=["s6", "s2"])).json()
    stops = data["ordered_stops"]
    assert [s["id"] for s in stops[:2]] == ["s6", "s2"]
    assert [s["priority"] for s in stops] == [True, True, False, False, False, False]
    legs = sum(s["leg_distance_m"] for s in stops) + data["return_leg_distance_m"]
    assert legs == data["total_distance_m"]
    assert "41.060000%2C29.000000" in data["google_maps_urls"][0].split("waypoints=")[1].split("%7C")[0]


def test_api_without_priority_is_unchanged():
    data = client.post("/api/optimize", json=body()).json()
    assert not any(s["priority"] for s in data["ordered_stops"])


def test_api_accepts_generated_ids():
    request = body(priority_ids=["P2"])
    for stop in request["stops"]:
        del stop["id"]
    assert client.post("/api/optimize", json=request).json()["ordered_stops"][0]["id"] == "P2"


@pytest.mark.parametrize("ids", [["nope"], ["s1", "s1"], "s1"])
def test_api_rejects_bad_priority(ids):
    assert client.post("/api/optimize", json=body(priority_ids=ids)).status_code == 422
