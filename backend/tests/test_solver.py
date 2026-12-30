import itertools
import math
import random

import pytest

from app.distance import HaversineProvider, haversine_m
from app.solver import default_time_limit, solve_tsp

provider = HaversineProvider()


def tour_cost(matrix, order):
    path = [0, *order, 0]
    return sum(matrix[a][b] for a, b in zip(path, path[1:]))


def brute_force(matrix):
    return min(tour_cost(matrix, p) for p in itertools.permutations(range(1, len(matrix))))


def test_haversine_known_distance():
    # İstanbul (Sultanahmet) - Ankara (Kızılay): yaklaşık 350 km
    assert haversine_m((41.0082, 28.9784), (39.9208, 32.8541)) == pytest.approx(350_000, rel=0.01)
    # Ekvatorda 1 derece boylam
    assert haversine_m((0, 0), (0, 1)) == pytest.approx(111_195, rel=0.001)


@pytest.mark.parametrize("seed", range(20))
def test_matches_brute_force(seed):
    rng = random.Random(seed)
    points = [(rng.uniform(40.9, 41.1), rng.uniform(28.8, 29.2)) for _ in range(9)]
    matrix = provider.matrix(points)
    order = solve_tsp(matrix)
    assert sorted(order) == list(range(1, 9))
    assert tour_cost(matrix, order) == brute_force(matrix)


@pytest.mark.parametrize("seed", range(5))
def test_asymmetric_matrix_matches_brute_force(seed):
    rng = random.Random(seed)
    matrix = [[0 if i == j else rng.randint(1, 1000) for j in range(8)] for i in range(8)]
    assert tour_cost(matrix, solve_tsp(matrix)) == brute_force(matrix)


def test_points_on_circle_are_visited_in_circle_order():
    count = 14
    ring = [
        (41 + 0.05 * math.sin(2 * math.pi * i / count), 29 + 0.05 * math.cos(2 * math.pi * i / count))
        for i in range(count)
    ]
    rest = list(range(1, count))
    random.Random(7).shuffle(rest)
    ring_index = [0, *rest]
    order = solve_tsp(provider.matrix([ring[i] for i in ring_index]))
    visited = [ring_index[n] for n in order]
    assert visited in (list(range(1, count)), list(range(count - 1, 0, -1)))


@pytest.mark.parametrize(
    "points",
    [
        [(41, 29), (41.01, 29.01)],
        [(41, 29), (41.01, 29.01), (41.02, 29.0)],
        [(41, 29), (41.01, 29.01), (41.01, 29.01), (41.01, 29.01)],
        [(41, 29), (41, 29), (41, 29)],
    ],
)
def test_small_and_duplicate_inputs(points):
    order = solve_tsp(provider.matrix(points))
    assert sorted(order) == list(range(1, len(points)))


def test_time_limits():
    assert [default_time_limit(n) for n in (10, 11, 50, 51, 200)] == [1, 3, 3, 10, 10]
