"""Öncelikli duraklar: verilen sırayla gidilir, kalanlar son öncelikli duraktan başlayarak çözülür."""
from .solver import solve_tsp


def solve_with_priority(matrix: list[list[int]], priority: list[int]) -> list[int]:
    """İndeks 0 base'dir. `priority` sırası korunacak durak indeksleridir. Tam ziyaret sırasını döner."""
    fixed = set(priority)
    remaining = [node for node in range(1, len(matrix)) if node not in fixed]
    if not remaining:
        return list(priority)

    # Alt problemde 0. düğüm çıkışta son öncelikli durak, dönüşte base'dir (matris asimetrik olur).
    start = priority[-1] if priority else 0
    nodes = [0, *remaining]
    sub = [
        [0 if i == j else matrix[start if i == 0 else a][b] for j, b in enumerate(nodes)]
        for i, a in enumerate(nodes)
    ]
    return [*priority, *(nodes[i] for i in solve_tsp(sub))]
