"""Morfologia urbana, geometria polar/superelipse da ilha, limpeza costeira e praças."""

from collections import deque
import math
from typing import Callable

import numpy as np

from ml.urbanista_net import DISTRICTS, District, UrbanOutput

from .config import Forma, Geo, Morphology, PracaRect
from .grid_ops import contar_vizinhos_4, erodir_4, extrair_componentes


def stretch(val: float, centro: float, ganho: float) -> float:
    return float(np.clip(0.5 + 0.5 * math.tanh((float(val) - centro) * ganho), 0.0, 1.0))


def entropia_distribuicao(pesos: list[float]) -> float:
    arr = np.maximum(0.0, np.array(pesos, dtype=np.float64))
    s = float(arr.sum())
    if s <= 1e-12 or len(arr) <= 1:
        return 0.0
    p = arr / s
    m = p > 1e-12
    return float(np.clip(-np.sum(p[m] * np.log(p[m])) / math.log(len(arr)), 0.0, 1.0))


def dif_angular(a: np.ndarray | float, b: float) -> np.ndarray | float:
    return (a - b + np.pi) % (2.0 * np.pi) - np.pi


def calcular_setores_angulares(pesos: dict[District, float]) -> dict[District, tuple[float, float]]:
    soma = sum(pesos.values())
    angulo = -math.pi
    setores: dict[District, tuple[float, float]] = {}
    for d in DISTRICTS:
        largura = (pesos[d] / soma) * (2.0 * math.pi)
        setores[d] = (angulo, angulo + largura)
        angulo += largura
    return setores


def escolher_morfologia(
    bp: UrbanOutput,
    genre_pct: dict[District, float],
    top20_weights: dict[District, float],
    total_jogos: int,
) -> tuple[Morphology, dict[str, float]]:
    """Seleciona a morfologia da cidade e retorna métricas derivadas do DNA + Blueprint."""
    g = {d: float(genre_pct.get(d, 0.0)) for d in DISTRICTS}
    t20 = {d: float(top20_weights.get(d, g[d])) for d in DISTRICTS}

    org_eff = stretch(bp.dna_organicidade, 0.51, 4.4)
    mod_eff = stretch(bp.dna_modernidade, 0.51, 4.6)
    mon_eff = stretch(bp.dna_monumentalidade, 0.31, 4.0)
    nat_eff = stretch(bp.dna_naturalidade, 0.54, 4.0)

    entropia = entropia_distribuicao(list(g.values()))
    g_ord = sorted(g.values(), reverse=True)
    t20_ord = sorted(t20.values(), reverse=True)

    foco = float(np.clip((0.55 * g_ord[0] + 0.45 * t20_ord[0] - 0.16) / 0.28, 0.0, 1.0))
    bimodal = float(np.clip(((g_ord[0] + g_ord[1]) - 1.75 * g_ord[2] - 0.14) / 0.26, 0.0, 1.0))
    n_ativos = sum(1 for v in g.values() if v >= 0.115)
    ecletico = float(np.clip((n_ativos - 2.5) / 3.0, 0.0, 1.0)) * entropia

    g_plan = g["simulacao"] + g["estrategia"] + 0.35 * (t20["simulacao"] + t20["estrategia"])
    g_org = g["aventura"] + g["indie_casual"] + 0.35 * (t20["aventura"] + t20["indie_casual"])
    g_core = g["rpg"] + g["acao"] + 0.30 * (t20["rpg"] + t20["acao"])
    g_lin = (
        g["esportes_corrida"]
        + g["terror_sobrevivencia"]
        + 0.45 * (t20["esportes_corrida"] + t20["terror_sobrevivencia"])
    )

    ordem = float(np.clip(0.55 * mod_eff + 0.45 * (1.0 - org_eff), 0.0, 1.0))
    centralizacao = float(np.clip(0.55 * mon_eff + 0.45 * foco, 0.0, 1.0))

    scores: dict[Morphology, float] = {
        "grade_planejada": 1.44 * g_plan + 0.59 * mod_eff + 0.28 * (1.0 - org_eff) - 0.06 * ecletico,
        "radial_central": 0.86 * foco + 0.58 * mon_eff + 0.54 * g_core - 0.28 * ecletico,
        "policentrica": (
            (1.10 * ecletico + 0.59 * entropia - 0.52 * foco + 0.19 * (1.0 - mon_eff))
            if total_jogos >= 40
            else -1.0
        ),
        "organica_sinuosa": 1.26 * g_org + 0.62 * org_eff + 0.34 * nat_eff - 0.30 * mod_eff,
        "eixo_linear": 1.60 * g_lin + 0.76 * bimodal + 0.34 * (g["acao"] + g["esportes_corrida"]) + 0.10 * (1.0 - centralizacao),
    }
    morfologia: Morphology = max(scores, key=lambda k: scores[k])

    metricas = {
        "ordem": ordem,
        "centralizacao": centralizacao,
        "org_eff": org_eff,
        "nat_eff": nat_eff,
        "foco": foco,
        "bimodal": bimodal,
        "g_lin": g_lin,
    }
    return morfologia, metricas


def _params_grade_planejada(
    m: dict[str, float],
    bp: UrbanOutput,
    total_jogos: int,
    eixo_horizontal: bool,
    rng: np.random.Generator,
) -> tuple[float, float, float, float, int]:
    del total_jogos, rng
    p = 3.5 + 1.3 * m["ordem"]
    e = 1.06 + 0.16 * m["ordem"]
    phi = 0.0 if eixo_horizontal else (math.pi / 2.0)
    dom_frac = 0.04 * m["foco"]
    lado = 6 if float(bp.visual_densidade_predial) >= 0.55 else 7
    return p, e, phi, dom_frac, lado


def _params_radial_central(
    m: dict[str, float],
    bp: UrbanOutput,
    total_jogos: int,
    eixo_horizontal: bool,
    rng: np.random.Generator,
) -> tuple[float, float, float, float, int]:
    del bp, total_jogos, eixo_horizontal, rng
    return 2.08 + 0.25 * m["ordem"], 1.0 + 0.06 * (1.0 - m["centralizacao"]), 0.0, 0.0, 6


def _params_policentrica(
    m: dict[str, float],
    bp: UrbanOutput,
    total_jogos: int,
    eixo_horizontal: bool,
    rng: np.random.Generator,
) -> tuple[float, float, float, float, int]:
    del bp, eixo_horizontal
    p = 2.15 + 0.35 * m["ordem"]
    e = 1.08 + 0.14 * m["org_eff"]
    phi = float(rng.uniform(0.0, math.pi))
    dom_frac = 0.06 * m["foco"]
    lado = 6 if total_jogos < 260 else 7
    return p, e, phi, dom_frac, lado


def _params_eixo_linear(
    m: dict[str, float],
    bp: UrbanOutput,
    total_jogos: int,
    eixo_horizontal: bool,
    rng: np.random.Generator,
) -> tuple[float, float, float, float, int]:
    del bp, total_jogos, rng
    p = 2.55 + 0.55 * m["ordem"]
    e = 1.62 + 0.28 * float(np.clip(m["bimodal"] + m["g_lin"], 0.0, 1.0))
    phi = 0.0 if eixo_horizontal else (math.pi / 2.0)
    dom_frac = 0.08 * m["foco"]
    return p, e, phi, dom_frac, 6


def _params_organica_sinuosa(
    m: dict[str, float],
    bp: UrbanOutput,
    total_jogos: int,
    eixo_horizontal: bool,
    rng: np.random.Generator,
) -> tuple[float, float, float, float, int]:
    del total_jogos, eixo_horizontal
    p = 2.0
    e = 1.16 + 0.32 * m["org_eff"]
    phi = float(rng.uniform(0.0, math.pi))
    dom_frac = 0.16 * m["foco"]
    lado = 6 if float(bp.visual_densidade_predial) >= 0.6 else 7
    return p, e, phi, dom_frac, lado


_FORMA_PARAMS_DISPATCH: dict[
    Morphology,
    Callable[[dict[str, float], UrbanOutput, int, bool, np.random.Generator], tuple[float, float, float, float, int]],
] = {
    "grade_planejada": _params_grade_planejada,
    "radial_central": _params_radial_central,
    "policentrica": _params_policentrica,
    "eixo_linear": _params_eixo_linear,
    "organica_sinuosa": _params_organica_sinuosa,
}


def construir_forma(
    morfologia: Morphology,
    metricas: dict[str, float],
    bp: UrbanOutput,
    genre_pct: dict[District, float],
    setores: dict[District, tuple[float, float]],
    total_jogos: int,
    rng: np.random.Generator,
    urbanidade: float = 0.5,
) -> Forma:
    """Constrói o objeto Forma completo a partir da morfologia, setores e índice contínuo u."""
    u = float(np.clip(urbanidade, 0.0, 1.0))
    g = {d: float(genre_pct.get(d, 0.0)) for d in DISTRICTS}
    d_dom = max(DISTRICTS, key=lambda d: g[d])
    dom_ang = (setores[d_dom][0] + setores[d_dom][1]) / 2.0

    # Escala o número de subcentros policêntricos conforme o índice de urbanidade u
    n_polos = 1 if u < 0.26 else (2 if u < 0.52 else 3)
    mais_fortes = sorted(
        DISTRICTS, key=lambda d: -(0.6 * g[d] + 0.4 * (setores[d][1] - setores[d][0]))
    )[:n_polos]
    policentros = [(d, (setores[d][0] + setores[d][1]) / 2.0) for d in mais_fortes]

    eixo_horizontal = bool(abs(math.cos(dom_ang)) >= abs(math.sin(dom_ang)))
    ang_desloc = float(rng.uniform(-math.pi, math.pi))

    p, e, phi, dom_frac, lado_base = _FORMA_PARAMS_DISPATCH[morfologia](
        metricas, bp, total_jogos, eixo_horizontal, rng
    )
    if u < 0.38:
        lado_quadra = max(4, min(5, lado_base - 2))
    elif u < 0.62:
        lado_quadra = max(5, min(6, lado_base - 1))
    else:
        lado_quadra = lado_base

    area_unit = 4.0 * math.gamma(1.0 + 1.0 / p) ** 2 / math.gamma(1.0 + 2.0 / p)
    k = math.sqrt(math.pi / area_unit)

    return Forma(
        morfologia=morfologia,
        ordem=metricas["ordem"],
        centralizacao=metricas["centralizacao"],
        organicidade=metricas["org_eff"],
        naturalidade=metricas["nat_eff"],
        e=e,
        phi=phi,
        p=p,
        k=k,
        dom_ang=dom_ang,
        dom_frac=dom_frac,
        ang_desloc=ang_desloc,
        policentros=policentros,
        eixo_horizontal=eixo_horizontal,
        lado_quadra=lado_quadra,
        urbanidade=u,
    )


def limpar_mascara_terra(terra: np.ndarray) -> np.ndarray:
    """Mantém apenas a maior ilha conexa, fecha furos internos de água e remove dentes de 1 célula."""
    G = terra.shape[0]
    out = terra.copy()
    out[0, :] = out[-1, :] = out[:, 0] = out[:, -1] = False

    componentes = extrair_componentes(out)
    maior = max(componentes, key=len) if componentes else []

    out[:] = False
    for y, x in maior:
        out[y, x] = True

    # Fecha lagos internos (água não alcançável pelas bordas do grid vira terra)
    mar_ext = np.zeros((G, G), dtype=bool)
    fila_mar: deque[tuple[int, int]] = deque()
    for i in range(G):
        for y0, x0 in ((0, i), (G - 1, i), (i, 0), (i, G - 1)):
            if not out[y0, x0] and not mar_ext[y0, x0]:
                mar_ext[y0, x0] = True
                fila_mar.append((y0, x0))
    while fila_mar:
        y, x = fila_mar.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < G and 0 <= nx < G and not out[ny, nx] and not mar_ext[ny, nx]:
                mar_ext[ny, nx] = True
                fila_mar.append((ny, nx))
    out |= ~mar_ext

    # Suaviza espigões de 1 pixel (célula de terra com <= 1 vizinho cardeal de terra)
    for _ in range(2):
        out &= contar_vizinhos_4(out) >= 2

    return out


def _mod_costa_grade(forma: Forma, th: np.ndarray, ang: np.ndarray, fases: np.ndarray) -> np.ndarray:
    del ang
    return 0.018 * (1.0 - 0.7 * forma.ordem) * np.sin(4.0 * th + fases[0])


def _mod_costa_radial(forma: Forma, th: np.ndarray, ang: np.ndarray, fases: np.ndarray) -> np.ndarray:
    del ang
    return 0.022 * np.cos(4.0 * th) + 0.015 * forma.organicidade * np.sin(3.0 * th + fases[1])


def _mod_costa_policentrica(forma: Forma, th: np.ndarray, ang: np.ndarray, fases: np.ndarray) -> np.ndarray:
    lobos = np.zeros_like(th)
    for _, ang_p in forma.policentros:
        lobos += np.exp(-0.5 * (dif_angular(ang, ang_p) / 0.58) ** 2)
    lobos = lobos - np.mean(lobos)
    return 0.11 * lobos + 0.04 * forma.organicidade * np.sin(5.0 * th + fases[2])


def _mod_costa_linear(forma: Forma, th: np.ndarray, ang: np.ndarray, fases: np.ndarray) -> np.ndarray:
    del ang
    return 0.055 * forma.organicidade * np.sin(3.0 * th + fases[0]) + 0.03 * np.cos(2.0 * th + fases[3])


def _mod_costa_organica(forma: Forma, th: np.ndarray, ang: np.ndarray, fases: np.ndarray) -> np.ndarray:
    del ang
    amp = 0.08 + 0.09 * forma.organicidade
    return (
        amp * np.sin(2.0 * th + fases[0]) * np.cos(3.0 * th + fases[1])
        + 0.055 * forma.organicidade * np.sin(5.0 * th + fases[2])
        + 0.03 * np.cos(4.0 * th + fases[4])
    )


_MOD_COSTA_DISPATCH: dict[
    Morphology, Callable[[Forma, np.ndarray, np.ndarray, np.ndarray], np.ndarray]
] = {
    "grade_planejada": _mod_costa_grade,
    "radial_central": _mod_costa_radial,
    "policentrica": _mod_costa_policentrica,
    "eixo_linear": _mod_costa_linear,
    "organica_sinuosa": _mod_costa_organica,
}


def _pracas_radial(
    raio: float,
    c: int,
    forma: Forma,
    borda_em: Callable[[float], float],
    criar_praca: Callable[[int, int, int, int, District | None], PracaRect | None],
) -> list[PracaRect]:
    del borda_em
    u = forma.urbanidade
    anel = 1 if u < 0.44 else 2
    if u < 0.28 and raio < 17.5:
        hr = 1
    elif raio < 22.0 or u < 0.50:
        hr = 2
    elif raio < 30.0:
        hr = 3
    else:
        hr = int(np.clip(round(2.4 + forma.centralizacao * 1.8 + 0.025 * raio), 3, 5))
    pr = criar_praca(c, c, hr, anel, None)
    return [pr] if pr else []


def _pracas_grade(
    raio: float,
    c: int,
    forma: Forma,
    borda_em: Callable[[float], float],
    criar_praca: Callable[[int, int, int, int, District | None], PracaRect | None],
) -> list[PracaRect]:
    del borda_em
    u = forma.urbanidade
    anel = 1 if u < 0.44 else 2
    if u < 0.30:
        hr = 1
    elif u < 0.55:
        hr = 2
    else:
        hr = int(np.clip(round(2.2 + forma.centralizacao * 1.8 + 0.02 * raio), 2, 4))
    pr = criar_praca(c, c, hr, anel, None)
    return [pr] if pr else []


def _pracas_policentrica(
    raio: float,
    c: int,
    forma: Forma,
    borda_em: Callable[[float], float],
    criar_praca: Callable[[int, int, int, int, District | None], PracaRect | None],
) -> list[PracaRect]:
    pracas: list[PracaRect] = []
    u = forma.urbanidade
    anel = 1 if u < 0.46 else 2
    if u < 0.44:
        hr = 1
    elif u < 0.72:
        hr = 2
    else:
        hr = int(np.clip(round(1.8 + forma.centralizacao * 1.3 + 0.018 * raio), 2, 3))
    dist_frac = 0.34 if u < 0.46 else 0.40
    for dist_d, ang_p in forma.policentros:
        d = dist_frac * borda_em(ang_p)
        cx = int(round(c + d * math.cos(ang_p)))
        cy = int(round(c + d * math.sin(ang_p)))
        pr = criar_praca(cx, cy, hr, anel, dist_d)
        if pr:
            pracas.append(pr)
    return pracas


def _pracas_linear(
    raio: float,
    c: int,
    forma: Forma,
    borda_em: Callable[[float], float],
    criar_praca: Callable[[int, int, int, int, District | None], PracaRect | None],
) -> list[PracaRect]:
    del raio
    pracas: list[PracaRect] = []
    u = forma.urbanidade
    anel = 1 if u < 0.44 else 2
    hr = 1 if u < 0.34 else int(np.clip(round(1.8 + forma.centralizacao * 1.4), 2, 3))
    pr0 = criar_praca(c, c, hr, anel, None)
    if pr0:
        pracas.append(pr0)
    span = 0.42 * (borda_em(0.0) if forma.eixo_horizontal else borda_em(math.pi / 2.0))
    if span >= 14.0 and u >= 0.48:
        for sgn in (-1, 1):
            cx = int(round(c + (sgn * span if forma.eixo_horizontal else 0.0)))
            cy = int(round(c + (0.0 if forma.eixo_horizontal else sgn * span)))
            pr_s = criar_praca(cx, cy, 1 if u < 0.65 else 2, 1, None)
            if pr_s:
                pracas.append(pr_s)
    return pracas


def _pracas_organica(
    raio: float,
    c: int,
    forma: Forma,
    borda_em: Callable[[float], float],
    criar_praca: Callable[[int, int, int, int, District | None], PracaRect | None],
) -> list[PracaRect]:
    del raio
    u = forma.urbanidade
    anel = 1 if u < 0.44 else 2
    hr = 1 if u < 0.34 else int(np.clip(round(1.8 + forma.centralizacao * 1.4), 2, 3))
    d = 0.24 * borda_em(forma.ang_desloc)
    cx = int(round(c + d * math.cos(forma.ang_desloc)))
    cy = int(round(c + d * math.sin(forma.ang_desloc)))
    pr = criar_praca(cx, cy, hr, anel, None)
    return [pr] if pr else []


_PRACAS_DISPATCH: dict[Morphology, Callable[..., list[PracaRect]]] = {
    "radial_central": _pracas_radial,
    "grade_planejada": _pracas_grade,
    "policentrica": _pracas_policentrica,
    "eixo_linear": _pracas_linear,
    "organica_sinuosa": _pracas_organica,
}


def criar_geo(raio: float, forma: Forma, fases: np.ndarray) -> Geo:
    """Gera a geometria polar/superelipse da ilha, contornos costeiros e praças cívicas."""
    a = raio * forma.k * math.sqrt(forma.e)
    b = raio * forma.k / math.sqrt(forma.e)
    sx = forma.dom_frac * raio * math.cos(forma.dom_ang)
    sy = forma.dom_frac * raio * math.sin(forma.dom_ang)
    diag = 2.0 ** (0.5 - 1.0 / forma.p) if forma.p > 2.0 else 1.0
    extensao = max(a, b) * diag * 1.22 + math.hypot(sx, sy)
    G = 2 * int(math.ceil(extensao)) + 11
    c = G // 2

    eixo = np.arange(G, dtype=np.float64) - c
    DX, DY = np.meshgrid(eixo, eixo)
    DIST = np.hypot(DX, DY)
    ANG = np.arctan2(DY, DX)

    rx, ry = DX - sx, DY - sy
    cp, sp = math.cos(forma.phi), math.sin(forma.phi)
    u = rx * cp + ry * sp
    v = -rx * sp + ry * cp
    th = np.arctan2(ry, rx)

    mod_costa = _MOD_COSTA_DISPATCH[forma.morfologia](forma, th, ANG, fases)

    rho = (np.abs(u / max(a, 1.0)) ** forma.p + np.abs(v / max(b, 1.0)) ** forma.p) ** (1.0 / forma.p)
    terra = limpar_mascara_terra(rho <= (1.0 + mod_costa))

    ang_tab = np.linspace(-np.pi, np.pi, 1440, endpoint=False)
    rr = np.arange(0.0, G * 0.78, 0.25)
    px = np.rint(c + np.cos(ang_tab)[:, None] * rr[None, :]).astype(np.int64)
    py = np.rint(c + np.sin(ang_tab)[:, None] * rr[None, :]).astype(np.int64)
    dentro = (px >= 0) & (px < G) & (py >= 0) & (py < G)
    val = np.zeros(px.shape, dtype=bool)
    val[dentro] = terra[py[dentro], px[dentro]]
    idx_ult = val.shape[1] - 1 - np.argmax(val[:, ::-1], axis=1)
    sem_terra = ~np.any(val, axis=1)
    r_tab = rr[idx_ult]
    r_tab[sem_terra] = 1.0

    BORDA = np.interp(ANG, ang_tab, r_tab, period=2.0 * np.pi)
    RN = DIST / np.maximum(BORDA, 1e-6)

    def borda_em(ang: float) -> float:
        return float(np.interp(ang, ang_tab, r_tab, period=2.0 * np.pi))

    terra_segura = erodir_4(terra, 4)

    def criar_praca(
        cx: int, cy: int, hr: int, anel: int, dist: District | None = None
    ) -> PracaRect | None:
        if not (0 <= cy < G and 0 <= cx < G and terra_segura[cy, cx]):
            ys_s, xs_s = np.nonzero(terra_segura)
            if ys_s.size == 0:
                return None
            idx_min = int(np.argmin((xs_s - cx) ** 2 + (ys_s - cy) ** 2))
            cx, cy = int(xs_s[idx_min]), int(ys_s[idx_min])
        x0 = max(4, min(G - 5 - 2 * hr, cx - hr))
        y0 = max(4, min(G - 5 - 2 * hr, cy - hr))
        x1, y1 = x0 + 2 * hr - 1, y0 + 2 * hr - 1
        if np.mean(terra[y0 : y1 + 1, x0 : x1 + 1]) < 0.95:
            return None
        return PracaRect(x0, x1, y0, y1, anel, dist)

    pracas = _PRACAS_DISPATCH[forma.morfologia](raio, c, forma, borda_em, criar_praca)
    return Geo(raio, G, c, DX, DY, DIST, ANG, BORDA, RN, terra, ang_tab, r_tab, pracas)
