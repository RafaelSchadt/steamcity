"""Métricas objetivas de qualidade urbana (inspiradas em Yang et al. 2013, Seção 7)."""

from typing import Any

import numpy as np

from .config import AGUA, AVENIDA, ORLA, PARQUE, PRACA_CIVICA, RUA_LOCAL, TERRENO


def calcular_metricas_urbanas(cidade: dict[str, Any]) -> dict[str, Any]:
    """
    Calcula indicadores objetivos de uso do solo, rede viária e fidelidade dos lotes
    a partir do dicionário exportado por `gerar_cidade_com_urbanista`.
    """
    grid = np.asarray(cidade["grid"], dtype=np.int32)
    buildings: list[dict[str, Any]] = list(cidade.get("buildings") or [])

    terra = grid != AGUA
    n_terra = max(1, int(np.count_nonzero(terra)))

    mask_av = grid == AVENIDA
    mask_rua_local = grid == RUA_LOCAL
    mask_vias = mask_av | mask_rua_local
    mask_praca = grid == PRACA_CIVICA
    mask_parque = grid == PARQUE
    mask_orla = grid == ORLA

    ocupado = np.zeros_like(terra, dtype=bool)
    ideal_ok = 0
    distorcoes: list[float] = []
    pequenos_total = 0
    pequenos_fileira = 0

    for b in buildings:
        x = int(b["x"])
        y = int(b["y"])
        w = max(1, int(b["width"]))
        d = max(1, int(b["depth"]))
        ocupado[y : y + d, x : x + w] = True

        iw = max(1, int(b.get("ideal_width", w)))
        id_ = max(1, int(b.get("ideal_depth", d)))
        if sorted((w, d)) == sorted((iw, id_)):
            ideal_ok += 1
        distorcoes.append((iw * id_) / float(w * d))

        if b.get("tier_id") in ("F0", "F1", "F2"):
            pequenos_total += 1
            if b.get("adjacent_left") or b.get("adjacent_right"):
                pequenos_fileira += 1

    n_lotes = int(np.count_nonzero(ocupado))
    n_ocioso = int(np.count_nonzero((grid == TERRENO) & (~ocupado)))

    via_ou_praca = mask_vias | mask_praca
    vp_pad = np.pad(via_ou_praca.astype(np.int8), 1)
    grau = vp_pad[:-2, 1:-1] + vp_pad[2:, 1:-1] + vp_pad[1:-1, :-2] + vp_pad[1:-1, 2:]
    dead_ends = int(np.count_nonzero(mask_vias & (grau <= 1)))

    n_buildings = len(buildings)
    return {
        "vias_pct": round(100.0 * int(np.count_nonzero(mask_vias)) / n_terra, 1),
        "avenidas_pct": round(100.0 * int(np.count_nonzero(mask_av)) / n_terra, 1),
        "ruas_locais_pct": round(100.0 * int(np.count_nonzero(mask_rua_local)) / n_terra, 1),
        "lotes_pct": round(100.0 * n_lotes / n_terra, 1),
        "parques_pct": round(100.0 * int(np.count_nonzero(mask_parque)) / n_terra, 1),
        "pracas_pct": round(100.0 * int(np.count_nonzero(mask_praca)) / n_terra, 1),
        "orla_pct": round(100.0 * int(np.count_nonzero(mask_orla)) / n_terra, 1),
        "ocioso_pct": round(100.0 * n_ocioso / n_terra, 1),
        "dead_ends": dead_ends,
        "ideal_pct": round(100.0 * ideal_ok / max(1, n_buildings), 1),
        "area_distortion_avg": round(float(np.mean(distorcoes)) if distorcoes else 1.0, 3),
        "rowhouse_grouped_pct": round(100.0 * pequenos_fileira / max(1, pequenos_total), 1),
    }
