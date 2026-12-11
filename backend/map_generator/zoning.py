"""Regras de uso do solo: geração de parques, reserva de backlog e quadras vazias."""

import math

import numpy as np

from .config import (
    BACKLOG,
    Forma,
    Geo,
    MORPHOLOGY_PROFILES,
    PARQUE,
    PRACA_CIVICA,
    PlacedBuilding,
    TERRENO,
)
from .grid_ops import extrair_quadras_terreno


def gerar_parques(
    geo: Geo,
    grid: np.ndarray,
    quadras: list[list[tuple[int, int]]],
    forma: Forma,
    rng: np.random.Generator,
) -> None:
    """Converte quadras reais inteiras em parques arborizados (código 5)."""
    if forma.naturalidade <= 0.08 or not quadras:
        return

    terreno_total = sum(len(q) for q in quadras)
    fator_morf = MORPHOLOGY_PROFILES[forma.morfologia].park_area_factor
    alvo_celulas = int(round(forma.naturalidade * fator_morf * terreno_total))
    if alvo_celulas < 12:
        return

    candidatos: list[tuple[float, list[tuple[int, int]]]] = []
    for comp in quadras:
        area = len(comp)
        if area < 10 or area > 85:
            continue
        ym = sum(p[0] for p in comp) / area - geo.c
        xm = sum(p[1] for p in comp) / area - geo.c
        rn = math.hypot(xm, ym) / max(geo.borda_em(math.atan2(ym, xm)), 1e-6)
        if rn < 0.20 or rn > 0.90:
            continue
        prioridade = abs(rn - 0.56) + 0.70 * float(rng.random())
        candidatos.append((prioridade, comp))

    candidatos.sort(key=lambda t: t[0])
    pintadas = 0
    for _, comp in candidatos:
        if pintadas >= alvo_celulas:
            break
        if pintadas > 0 and pintadas + len(comp) > alvo_celulas * 1.35:
            continue
        for y, x in comp:
            if grid[y, x] == TERRENO:
                grid[y, x] = PARQUE
                pintadas += 1


def reservar_backlog(
    geo: Geo,
    grid: np.ndarray,
    n_celulas: int,
    ang_alvo: float,
) -> bool:
    """Reserva células de backlog (código 6) em quadras periféricas sem distorcer os setores do DNA."""
    if n_celulas <= 0:
        return True

    quadras = extrair_quadras_terreno(grid)
    disp = sum(len(q) for q in quadras)
    if disp < n_celulas:
        return False

    d = 0.76 * geo.borda_em(ang_alvo)
    px = geo.c + d * math.cos(ang_alvo)
    py = geo.c + d * math.sin(ang_alvo)

    def chave_quadra(comp: list[tuple[int, int]]) -> float:
        ym = sum(p[0] for p in comp) / len(comp)
        xm = sum(p[1] for p in comp) / len(comp)
        rn = math.hypot(xm - geo.c, ym - geo.c) / max(
            geo.borda_em(math.atan2(ym - geo.c, xm - geo.c)), 1e-6
        )
        penal_centro = max(0.0, 0.55 - rn) * 60.0
        return math.hypot(xm - px, ym - py) + penal_centro

    quadras_ord = sorted(quadras, key=chave_quadra)
    restante = n_celulas
    for comp in quadras_ord:
        if restante <= 0:
            break
        comp_ord = sorted(comp, key=lambda p: (p[0], p[1]))
        for y, x in comp_ord[:restante]:
            grid[y, x] = BACKLOG
        restante -= min(restante, len(comp_ord))

    return restante <= 0


def converter_quadras_vazias(
    geo: Geo,
    grid: np.ndarray,
    posicoes: list[PlacedBuilding],
    forma: Forma,
) -> None:
    """Transforma quadras inteiras sem nenhum prédio em parques costeiros/urbanos."""
    G = grid.shape[0]
    ocupado = np.zeros((G, G), dtype=bool)
    for b in posicoes:
        bw = b.w if b.w > 0 else b.footprint
        bd = b.d if b.d > 0 else b.footprint
        ocupado[max(0, b.y) : min(G, b.y + bd), max(0, b.x) : min(G, b.x + bw)] = True

    permite_praca = MORPHOLOGY_PROFILES[forma.morfologia].empty_block_plaza_center
    for comp in extrair_quadras_terreno(grid):
        if len(comp) < 6:
            continue
        if any(ocupado[y, x] for y, x in comp):
            continue
        ym = sum(p[0] for p in comp) / len(comp) - geo.c
        xm = sum(p[1] for p in comp) / len(comp) - geo.c
        rn = math.hypot(xm, ym) / max(geo.borda_em(math.atan2(ym, xm)), 1e-6)
        codigo = PRACA_CIVICA if (rn < 0.26 and permite_praca) else PARQUE
        for y, x in comp:
            grid[y, x] = codigo
