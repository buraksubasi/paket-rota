from pydantic import BaseModel, Field, model_validator

MAX_STOPS = 200


class Point(BaseModel):
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    name: str | None = Field(default=None, max_length=200)


class Stop(Point):
    id: str | None = Field(default=None, min_length=1, max_length=64)


class OptimizeRequest(BaseModel):
    base: Point
    stops: list[Stop] = Field(min_length=1, max_length=MAX_STOPS)
    priority_ids: list[str] = Field(default_factory=list, max_length=MAX_STOPS)

    @model_validator(mode="after")
    def assign_ids(self):
        used: set[str] = set()
        for stop in self.stops:
            if stop.id is None:
                continue
            if stop.id in used:
                raise ValueError(f"Tekrarlanan id: {stop.id}")
            used.add(stop.id)

        number = 1
        for stop in self.stops:
            if stop.id is None:
                while f"P{number}" in used:
                    number += 1
                stop.id = f"P{number}"
                used.add(stop.id)

        if len(set(self.priority_ids)) != len(self.priority_ids):
            raise ValueError("priority_ids içinde tekrar var")
        if not used.issuperset(self.priority_ids):
            raise ValueError("priority_ids içinde bilinmeyen id var")
        return self


class OrderedStop(BaseModel):
    order: int
    id: str
    name: str | None
    lat: float
    lng: float
    leg_distance_m: int
    priority: bool


class OptimizeResponse(BaseModel):
    ordered_stops: list[OrderedStop]
    return_leg_distance_m: int
    total_distance_m: int
    input_order_distance_m: int
    distance_type: str
    google_maps_urls: list[str]
