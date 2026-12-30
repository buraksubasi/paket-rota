"""Mesafe sağlayıcıları. Her sağlayıcı metre cinsinden tam sayı NxN matris döner."""
import math
from typing import Protocol

Coordinate = tuple[float, float]  # (enlem, boylam)

EARTH_RADIUS_M = 6_371_008.8


def haversine_m(a: Coordinate, b: Coordinate) -> float:
    lat1, lng1 = map(math.radians, a)
    lat2, lng2 = map(math.radians, b)
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(min(1.0, h)))


class DistanceProvider(Protocol):
    name: str

    def matrix(self, points: list[Coordinate]) -> list[list[int]]: ...


class HaversineProvider:
    """Kuş uçuşu mesafe."""

    name = "haversine"

    def matrix(self, points: list[Coordinate]) -> list[list[int]]:
        return [[round(haversine_m(a, b)) for b in points] for a in points]
