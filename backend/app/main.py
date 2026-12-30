import os

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .distance import HaversineProvider
from .maps_links import MAX_WAYPOINTS, build_maps_urls
from .models import OptimizeRequest, OptimizeResponse, OrderedStop
from .solver import RouteNotFoundError, solve_tsp

app = FastAPI(title="Paket Rota Optimizasyonu")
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


# Bilerek `def`: çözücü CPU'yu meşgul eder, FastAPI bunu ayrı bir iş parçacığında çalıştırır.
@app.post("/api/optimize", response_model=OptimizeResponse)
def optimize(request: OptimizeRequest):
    points = [(p.lat, p.lng) for p in [request.base, *request.stops]]
    matrix = provider.matrix(points)

    try:
        order = solve_tsp(matrix)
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
