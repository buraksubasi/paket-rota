"""Google Maps yol tarifi linkleri. Ara nokta sınırı yüzünden tur parçalara bölünür."""
from urllib.parse import urlencode

from .distance import Coordinate

MAX_WAYPOINTS = 9


def _fmt(point: Coordinate) -> str:
    return f"{point[0]:.6f},{point[1]:.6f}"


def build_maps_urls(route: list[Coordinate], waypoints: int = MAX_WAYPOINTS) -> list[str]:
    """`route` base ile başlayıp base ile biten nokta listesidir."""
    waypoints = max(0, min(waypoints, MAX_WAYPOINTS))
    step = waypoints + 1
    urls = []
    for start in range(0, len(route) - 1, step):
        part = route[start : start + step + 1]
        query = {
            "api": 1,
            "travelmode": "driving",
            "origin": _fmt(part[0]),
            "destination": _fmt(part[-1]),
        }
        if len(part) > 2:
            query["waypoints"] = "|".join(_fmt(p) for p in part[1:-1])
        urls.append("https://www.google.com/maps/dir/?" + urlencode(query))
    return urls
