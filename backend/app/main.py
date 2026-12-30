import os

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from . import auth, order_routes
from .config import load_env_file
from .distance import HaversineProvider
from .maps_links import MAX_WAYPOINTS, build_maps_urls
from .orders import coordinates
from .priority import solve_with_priority
from .models import OptimizeRequest, OptimizeResponse, OrderedStop
from .solver import RouteNotFoundError

load_env_file()
app = FastAPI(title="Paket Rota Optimizasyonu")
app.include_router(auth.router)
app.include_router(order_routes.router)
provider = HaversineProvider()
maps_waypoints = int(os.getenv("MAPS_WAYPOINTS", MAX_WAYPOINTS))


@app.exception_handler(RequestValidationError)
def validation_error(_: Request, exc: RequestValidationError):
    # Girdiyi geri yansıtmaz: NaN/Infinity gibi değerler JSON'a yazılamaz.
    detail = [{"loc": list(e["loc"]), "msg": e["msg"]} for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": detail})


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/config")
def config():
    """Sabit başlangıç noktası. BASE_LOCATION boş veya hatalıysa base elle seçilir."""
    lat, _, lng = os.getenv("BASE_LOCATION", "").partition(",")
    lat, lng = coordinates(lat, lng)
    if lat is None:
        return {"base": None}
    name = os.getenv("BASE_NAME", "").strip() or "Restoran"
    return {"base": {"lat": lat, "lng": lng, "name": name[:200]}}


# Bilerek `def`: çözücü CPU'yu meşgul eder, FastAPI bunu ayrı bir iş parçacığında çalıştırır.
@app.post("/api/optimize", response_model=OptimizeResponse)
def optimize(request: OptimizeRequest):
    points = [(p.lat, p.lng) for p in [request.base, *request.stops]]
    matrix = provider.matrix(points)

    node_of = {stop.id: node for node, stop in enumerate(request.stops, start=1)}
    priority = [node_of[stop_id] for stop_id in request.priority_ids]
    try:
        order = solve_with_priority(matrix, priority)
    except RouteNotFoundError as error:
        raise HTTPException(status_code=500, detail=str(error)) from error

    path = [0, *order, 0]
    legs = [matrix[a][b] for a, b in zip(path, path[1:])]
    input_path = [*range(len(points)), 0]

    ordered = []
    for position, (node, leg) in enumerate(zip(order, legs), start=1):
        stop = request.stops[node - 1]
        ordered.append(
            OrderedStop(
                order=position,
                id=stop.id,
                name=stop.name,
                lat=stop.lat,
                lng=stop.lng,
                leg_distance_m=leg,
                priority=position <= len(priority),
            )
        )

    return OptimizeResponse(
        ordered_stops=ordered,
        return_leg_distance_m=legs[-1],
        total_distance_m=sum(legs),
        input_order_distance_m=sum(matrix[a][b] for a, b in zip(input_path, input_path[1:])),
        distance_type=provider.name,
        google_maps_urls=build_maps_urls([points[i] for i in path], maps_waypoints),
    )
