"""TSP çözücü. Koordinat bilmez; yalnızca maliyet matrisi alır (asimetrik olabilir)."""
from ortools.constraint_solver import pywrapcp, routing_enums_pb2


class RouteNotFoundError(RuntimeError):
    pass


def default_time_limit(stop_count: int) -> int:
    if stop_count <= 10:
        return 1
    if stop_count <= 50:
        return 3
    return 10


def solve_tsp(matrix: list[list[int]], time_limit: int | None = None) -> list[int]:
    """İndeks 0 base'dir. Durakların ziyaret sırasını döner (base dahil edilmez)."""
    size = len(matrix)
    if size <= 2:
        return list(range(1, size))

    manager = pywrapcp.RoutingIndexManager(size, 1, 0)
    routing = pywrapcp.RoutingModel(manager)

    def cost(from_index: int, to_index: int) -> int:
        return matrix[manager.IndexToNode(from_index)][manager.IndexToNode(to_index)]

    routing.SetArcCostEvaluatorOfAllVehicles(routing.RegisterTransitCallback(cost))

    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    params.local_search_metaheuristic = (
        routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    )
    params.time_limit.seconds = time_limit or default_time_limit(size - 1)

    solution = routing.SolveWithParameters(params)
    if solution is None:
        raise RouteNotFoundError("Bu noktalar için rota bulunamadı.")

    order: list[int] = []
    index = solution.Value(routing.NextVar(routing.Start(0)))
    while not routing.IsEnd(index):
        order.append(manager.IndexToNode(index))
        index = solution.Value(routing.NextVar(index))
    return order
