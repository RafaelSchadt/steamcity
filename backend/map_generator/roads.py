"""
Motor viário v2.0 (Híbrido Top-Down):
  Fase 1 (`tracar_esqueleto_arterial`): traça apenas o esqueleto arterial (AVENIDA, praças,
  anéis de praça e canteiros) com macro-quadras dimensionadas à demanda em cada uma das
  5 morfologias (critério Distance-to-Boundary de Yang et al. 2013).
  Fase 3 (`subdividir_sobras_em_ruas_locais`): após a alocação dos lotes macro (F5–F8 e marcos),
  subdivide adaptativamente com RUA_LOCAL apenas as macro-quadras e fatias livres restantes,
  respeitando a assinatura de cada morfologia sem nunca invadir prédios já alocados.
"""

from dataclasses import dataclass
from typing import Callable

import numpy as np

from .config import (
    AVENIDA,
    Forma,
    Geo,
    MARGEM_SUPERQUADRA,
    Morphology,
    PARQUE,
    PRACA_CIVICA,
    RUA_LOCAL,
    TERRENO,
)
from .grid_ops import dilatar_4, extrair_componentes


@dataclass(frozen=True)
class SuperblockSpec:
    """Especificação das dimensões livres das macro-quadras arteriais conforme a demanda."""

    lado_super: int = 0
    lado_medio: int = 0
    n_aneis_super: int = 0
    min_superquadras: int = 0


def montar_superblock_spec(
    forma: Forma,
    max_lot_side: int = 0,
    mid_lot_side: int = 0,
    n_mega_lots: int = 0,
) -> SuperblockSpec:
    """Calcula as dimensões livres exigidas para as macro-quadras centrais."""
    L = forma.lado_quadra
    lado_super = (max_lot_side + MARGEM_SUPERQUADRA) if max_lot_side > L else 0
    lado_medio = max(12, mid_lot_side + MARGEM_SUPERQUADRA) if mid_lot_side > L else 0
    if lado_super > 0 and lado_medio >= lado_super:
        lado_medio = 0
    n_aneis = (1 if n_mega_lots <= 4 else 2) if lado_super > 0 else 0
    min_sq = max(1, min(n_mega_lots, 6)) if lado_super > 0 else 0
    return SuperblockSpec(
        lado_super=lado_super,
        lado_medio=lado_medio,
        n_aneis_super=n_aneis,
        min_superquadras=min_sq,
    )


def _passo_arterial(base: int, anel: int, sb: SuperblockSpec, extra_core: int = 0) -> int:
    """Define o espaçamento entre avenidas por anel (núcleo -> transição -> externo)."""
    if sb.lado_super > 0 and anel < sb.n_aneis_super:
        return max(base, sb.lado_super + 2 + extra_core)
    if sb.lado_medio > 0 and anel == sb.n_aneis_super:
        return max(base, sb.lado_medio + 2)
    return base


# ---------------------------------------------------------------------------
# FASE 1: ESQUELETOS ARTERIAIS POR MORFOLOGIA (apenas AVENIDA + canteiros)
# ---------------------------------------------------------------------------


def _esqueleto_grade_planejada(
    geo: Geo,
    forma: Forma,
    avenida: np.ndarray,
    canteiro: np.ndarray,
    rng: np.random.Generator,
    sb: SuperblockSpec,
) -> None:
    """Grade ortogonal estrita ancorada na praça central com macro-quadras no núcleo."""
    del rng
    G, c = geo.G, geo.c
    passo_ext = forma.lado_quadra * 2 + 3

    if geo.pracas:
        pr = geo.pracas[0]
        ax_esq, ax_dir = pr.x0 - 2, pr.x1 + 1
        ay_top, ay_bot = pr.y0 - 2, pr.y1 + 1
    else:
        ax_esq, ax_dir = c - 2, c + 1
        ay_top, ay_bot = c - 2, c + 1

    avenida[:, ax_esq : ax_esq + 2] = True
    avenida[:, ax_dir : ax_dir + 2] = True
    avenida[ay_top : ay_top + 2, :] = True
    avenida[ay_bot : ay_bot + 2, :] = True

    def expandir(p_neg: int, p_pos: int, eh_x: bool) -> None:
        p, anel = p_pos, 0
        while True:
            p += _passo_arterial(passo_ext, anel, sb)
            if p > G - 4:
                break
            if eh_x:
                avenida[:, p : p + 2] = True
            else:
                avenida[p : p + 2, :] = True
            anel += 1

        p, anel = p_neg, 0
        while True:
            p -= _passo_arterial(passo_ext, anel, sb)
            if p < 2:
                break
            if eh_x:
                avenida[:, p : p + 2] = True
            else:
                avenida[p : p + 2, :] = True
            anel += 1

    expandir(ax_esq, ax_dir, eh_x=True)
    expandir(ay_top, ay_bot, eh_x=False)

    if forma.eixo_horizontal and 2 <= ay_bot - (ay_top + 2) <= 4:
        canteiro[ay_top + 2 : ay_bot, :] = True
    elif (not forma.eixo_horizontal) and 2 <= ax_dir - (ax_esq + 2) <= 4:
        canteiro[:, ax_esq + 2 : ax_dir] = True


def _esqueleto_radial_central(
    geo: Geo,
    forma: Forma,
    avenida: np.ndarray,
    canteiro: np.ndarray,
    rng: np.random.Generator,
    sb: SuperblockSpec,
) -> None:
    """Cruz cardeal monumental + anéis arteriais concêntricos adaptados ao maior lote."""
    del canteiro, rng
    G, c = geo.G, geo.c
    r0 = (
        max(
            (geo.pracas[0].x1 - geo.pracas[0].x0 + 1) // 2,
            (geo.pracas[0].y1 - geo.pracas[0].y0 + 1) // 2,
        )
        + 2
        if geo.pracas
        else 4
    )
    avenida[:, c - 1 : c + 1] = True
    avenida[c - 1 : c + 1, :] = True

    passo_ext = (5 if geo.raio < 24.0 else forma.lado_quadra) * 2 + 2
    r_cur, anel = r0, 0
    while r_cur < G // 2 - 4:
        if sb.lado_super > 0 and anel < sb.n_aneis_super:
            r_av = r_cur + sb.lado_super + 1
        elif sb.lado_medio > 0 and anel == sb.n_aneis_super:
            r_av = r_cur + sb.lado_medio + 1
        else:
            r_av = r_cur + passo_ext
        if r_av >= G // 2 - 2:
            break
        ax0, ax1 = max(2, c - r_av - 1), min(G - 4, c + r_av - 1)
        ay0, ay1 = max(2, c - r_av - 1), min(G - 4, c + r_av - 1)
        avenida[ay0 : ay0 + 2, ax0 : ax1 + 2] = True
        avenida[ay1 : ay1 + 2, ax0 : ax1 + 2] = True
        avenida[ay0 : ay1 + 2, ax0 : ax0 + 2] = True
        avenida[ay0 : ay1 + 2, ax1 : ax1 + 2] = True
        r_cur = r_av + 1
        anel += 1


def _esqueleto_policentrica(
    geo: Geo,
    forma: Forma,
    avenida: np.ndarray,
    canteiro: np.ndarray,
    rng: np.random.Generator,
    sb: SuperblockSpec,
) -> None:
    """Conecta múltiplos polos distritais por eixos arteriais preservando macro-quadras no núcleo."""
    del canteiro, rng
    G, c = geo.G, geo.c
    centros = [((pr.x0 + pr.x1) // 2, (pr.y0 + pr.y1) // 2) for pr in geo.pracas] or [(c, c)]

    passo_ext = max(12, forma.lado_quadra * 2 + 2)
    tem_super = sb.lado_super > forma.lado_quadra
    min_sep_core = max(10, sb.lado_super + 2) if tem_super else max(9, passo_ext - 3)
    min_sep_ext = max(9, passo_ext - 3)
    raio_core_px = max(sb.lado_super * max(1, sb.n_aneis_super) + 6, int(geo.raio * 0.45))

    def construir_eixos(base: list[int]) -> list[int]:
        filtrados: list[int] = []
        for v in sorted(set(base), key=lambda z: abs(z - c)):
            sep = min_sep_core if abs(v - c) <= raio_core_px else min_sep_ext
            if all(abs(v - u) >= sep for u in filtrados):
                filtrados.append(v)
        todos = sorted(filtrados) if filtrados else [c]

        p, anel = min(todos), 0
        while True:
            passo = _passo_arterial(passo_ext, anel, sb, extra_core=2)
            if p - passo < 4:
                break
            p -= passo
            todos.append(p)
            anel += 1

        p, anel = max(todos), 0
        while True:
            passo = _passo_arterial(passo_ext, anel, sb, extra_core=2)
            if p + passo > G - 6:
                break
            p += passo
            todos.append(p)
            anel += 1
        return sorted(set(todos))

    for ax in construir_eixos([cx for cx, _ in centros]):
        avenida[:, ax : ax + 2] = True
    for ay in construir_eixos([cy for _, cy in centros]):
        avenida[ay : ay + 2, :] = True


def _esqueleto_eixo_linear(
    geo: Geo,
    forma: Forma,
    avenida: np.ndarray,
    canteiro: np.ndarray,
    rng: np.random.Generator,
    sb: SuperblockSpec,
) -> None:
    """Boulevard longitudinal duplo + transversais costa a costa com macro-quadras centrais."""
    del rng
    G, c = geo.G, geo.c
    passo_par_ext = 14
    passo_tr_ext = max(12, forma.lado_quadra * 2 + 2)

    def gerar_faixas(anc_neg: int, anc_pos: int, passo_ext: int) -> list[int]:
        eixos = [anc_neg] if anc_neg == anc_pos else [anc_neg, anc_pos]
        p, anel = anc_neg, 0
        while True:
            passo = _passo_arterial(passo_ext, anel, sb)
            if p - passo < 4:
                break
            p -= passo
            eixos.append(p)
            anel += 1
        p, anel = anc_pos, 0
        while True:
            passo = _passo_arterial(passo_ext, anel, sb)
            if p + passo > G - 6:
                break
            p += passo
            eixos.append(p)
            anel += 1
        return sorted(set(eixos))

    if forma.eixo_horizontal:
        canteiro[c - 1 : c + 1, :] = True
        for ay in gerar_faixas(c - 3, c + 1, passo_par_ext):
            avenida[ay : ay + 2, :] = True
        for ax in gerar_faixas(c - 1, c - 1, passo_tr_ext):
            avenida[:, ax : ax + 2] = True
    else:
        canteiro[:, c - 1 : c + 1] = True
        for ax in gerar_faixas(c - 3, c + 1, passo_par_ext):
            avenida[:, ax : ax + 2] = True
        for ay in gerar_faixas(c - 1, c - 1, passo_tr_ext):
            avenida[ay : ay + 2, :] = True


def _esqueleto_organica_sinuosa(
    geo: Geo,
    forma: Forma,
    avenida: np.ndarray,
    canteiro: np.ndarray,
    rng: np.random.Generator,
    sb: SuperblockSpec,
) -> None:
    """Avenidas escalonadas em L/T (desviam entre faixas) preservando macro-quadras centrais."""
    del canteiro
    G, c = geo.G, geo.c
    anc_x = (geo.pracas[0].x0 + geo.pracas[0].x1) // 2 if geo.pracas else c
    anc_y = (geo.pracas[0].y0 + geo.pracas[0].y1) // 2 if geo.pracas else c
    folga_praca = (max((pr.x1 - pr.x0 + 1) for pr in geo.pracas) // 2 + 3) if geo.pracas else 0
    passo_ext = max(12, forma.lado_quadra * 2 + 3)
    tem_super = sb.lado_super > forma.lado_quadra

    def gerar_eixos_org(anc: int) -> list[int]:
        eixos = [anc]
        for sgn in (-1, 1):
            p, anel = anc, 0
            while True:
                extra = (folga_praca + 2) if (tem_super and anel == 0) else 2
                passo = _passo_arterial(passo_ext, anel, sb, extra_core=extra)
                if not (tem_super and anel < sb.n_aneis_super):
                    passo += int(rng.integers(-2, 3))
                p_next = p + sgn * max(8, passo)
                if p_next < 5 or p_next > G - 7:
                    break
                p = p_next
                eixos.append(p)
                anel += 1
        return sorted(set(eixos))

    av_ys = gerar_eixos_org(anc_y)
    av_xs = gerar_eixos_org(anc_x)
    for ay in av_ys:
        avenida[ay : ay + 2, :] = True

    raio_estavel = (sb.lado_super * max(1, sb.n_aneis_super) + folga_praca + 6) if tem_super else 2
    faixas_y: list[tuple[int, int]] = []
    cur = 1
    for ay in av_ys:
        if ay - 1 >= cur:
            faixas_y.append((cur, ay - 1))
        cur = ay + 2
    if cur <= G - 2:
        faixas_y.append((cur, G - 2))

    for iy, (y0, y1) in enumerate(faixas_y):
        for ax in av_xs:
            desvio = 0 if abs(ax - anc_x) <= raio_estavel else int(rng.integers(-3, 4)) * ((iy % 2) * 2 - 1)
            ax_jog = max(3, min(G - 5, ax + desvio))
            avenida[max(1, y0 - 2) : min(G - 1, y1 + 3), ax_jog : ax_jog + 2] = True


_ARTERIAL_GENERATORS: dict[
    Morphology,
    Callable[[Geo, Forma, np.ndarray, np.ndarray, np.random.Generator, SuperblockSpec], None],
] = {
    "grade_planejada": _esqueleto_grade_planejada,
    "radial_central": _esqueleto_radial_central,
    "policentrica": _esqueleto_policentrica,
    "eixo_linear": _esqueleto_eixo_linear,
    "organica_sinuosa": _esqueleto_organica_sinuosa,
}


# ---------------------------------------------------------------------------
# FASE 3: SUBDIVISÃO ADAPTATIVA DE SOBRAS EM RUAS LOCAIS (pós-alocação macro)
# ---------------------------------------------------------------------------


def _dividir_intervalo(inicio: int, fim: int, b_min: int, b_max: int, rng: np.random.Generator) -> list[int]:
    cortes: list[int] = []
    cur = inicio
    while fim - cur + 1 > b_max:
        restante = fim - cur + 1
        lo = cur + b_min
        hi = min(cur + b_max, fim - b_min)
        if lo > hi:
            break
        corte = (cur + fim) // 2 if restante <= b_max + b_min + 2 else int(rng.integers(lo, hi + 1))
        cortes.append(corte)
        cur = corte + 1
    return cortes


def _subdividir_bsp(
    x0: int,
    x1: int,
    y0: int,
    y1: int,
    b_min: int,
    b_max: int,
    org: float,
    rng: np.random.Generator,
    via_local: np.ndarray,
) -> None:
    w = x1 - x0 + 1
    h = y1 - y0 + 1
    pode_x = w >= 2 * b_min + 1
    pode_y = h >= 2 * b_min + 1
    precisa_x = w > b_max and pode_x
    precisa_y = h > b_max and pode_y
    if not precisa_x and not precisa_y:
        return

    if precisa_x and precisa_y:
        cortar_x = True if w > h * 1.2 else (False if h > w * 1.2 else bool(rng.random() < 0.5))
    else:
        cortar_x = precisa_x

    if cortar_x:
        lo, hi = x0 + b_min, x1 - b_min
        meio = (lo + hi) * 0.5
        span = max(0.0, (hi - lo) * 0.5)
        sx = max(lo, min(hi, int(round(meio + (rng.random() - rng.random()) * span * (0.35 + 0.65 * org)))))
        via_local[y0 : y1 + 1, sx] = True
        _subdividir_bsp(x0, sx - 1, y0, y1, b_min, b_max, org, rng, via_local)
        _subdividir_bsp(sx + 1, x1, y0, y1, b_min, b_max, org, rng, via_local)
    else:
        lo, hi = y0 + b_min, y1 - b_min
        meio = (lo + hi) * 0.5
        span = max(0.0, (hi - lo) * 0.5)
        sy = max(lo, min(hi, int(round(meio + (rng.random() - rng.random()) * span * (0.35 + 0.65 * org)))))
        via_local[sy, x0 : x1 + 1] = True
        _subdividir_bsp(x0, x1, y0, sy - 1, b_min, b_max, org, rng, via_local)
        _subdividir_bsp(x0, x1, sy + 1, y1, b_min, b_max, org, rng, via_local)


def _extrair_retangulos_livres_grandes(
    mascara_livre: np.ndarray,
    lado_min: int,
) -> list[tuple[int, int, int, int]]:
    """
    Decompõe uma região livre (mesmo em L, após colocação de lote F5–F8) em
    retângulos disjuntos `(x0, y0, x1, y1)` via histograma O(H*W).
    """
    H, W = mascara_livre.shape
    restante = mascara_livre.copy()
    rects: list[tuple[int, int, int, int]] = []

    for _ in range(4):
        if int(np.count_nonzero(restante)) < lado_min * lado_min:
            break
        alt = np.zeros(W, dtype=np.int32)
        melhor = (0, 0, 0, 0, 0)
        for y in range(H):
            row = restante[y]
            alt = np.where(row, alt + 1, 0)
            pilha: list[tuple[int, int]] = []
            for x in range(W + 1):
                h_cur = int(alt[x]) if x < W else 0
                inicio = x
                while pilha and pilha[-1][1] > h_cur:
                    idx_s, h_s = pilha.pop()
                    w_s = x - idx_s
                    if w_s >= lado_min and h_s >= lado_min:
                        area_s = w_s * h_s
                        if area_s > melhor[0]:
                            melhor = (area_s, idx_s, y - h_s + 1, x - 1, y)
                    inicio = idx_s
                pilha.append((inicio, h_cur))
        if melhor[0] <= 0:
            break
        _, rx0, ry0, rx1, ry1 = melhor
        rects.append((rx0, ry0, rx1, ry1))
        restante[ry0 : ry1 + 1, rx0 : rx1 + 1] = False

    return rects


def podar_dead_ends_locais(
    grid: np.ndarray,
    livre: np.ndarray,
    orla_mask: np.ndarray,
) -> None:
    """
    Remove tocos de RUA_LOCAL com grau <= 1 em células originalmente livres,
    sem jamais desconectar ou remover frente de prédios já alocados (`~livre` fora de vias/orla/parque).
    """
    G = grid.shape[0]
    ocupado_estatico = (~livre) & (grid == TERRENO)
    perto_predio = dilatar_4(ocupado_estatico, 1)

    def eh_via(y: int, x: int) -> bool:
        return 0 <= y < G and 0 <= x < G and int(grid[y, x]) in (RUA_LOCAL, AVENIDA, PRACA_CIVICA)

    for _ in range(10):
        mudou = False
        candidatas = (grid == RUA_LOCAL) & livre & (~orla_mask) & (~perto_predio)
        ys, xs = np.nonzero(candidatas)
        if ys.size == 0:
            break
        for y, x in zip(ys.tolist(), xs.tolist()):
            if int(grid[y, x]) != RUA_LOCAL:
                continue
            grau = int(eh_via(y - 1, x)) + int(eh_via(y + 1, x)) + int(eh_via(y, x - 1)) + int(eh_via(y, x + 1))
            if grau <= 1:
                grid[y, x] = TERRENO
                mudou = True
        if not mudou:
            break


def subdividir_sobras_em_ruas_locais(
    geo: Geo,
    grid: np.ndarray,
    livre: np.ndarray,
    orla_mask: np.ndarray,
    forma: Forma,
    rng: np.random.Generator,
) -> None:
    """
    Subdivide com `RUA_LOCAL` apenas as macro-quadras e fatias de `TERRENO` ainda livres
    (`livre == True`) após a alocação dos lotes macro (F5–F8), preservando a assinatura
    morfológica de cada cidade sem nunca encostar ou invadir prédios já posicionados.
    """
    G = geo.G
    L = max(4, forma.lado_quadra)
    b_min = max(4, L - 1)
    b_max = max(6, L + 1)
    limiar_sub = 2 * b_min + 1

    via_local = np.zeros((G, G), dtype=bool)
    componentes = extrair_componentes(livre & (grid == TERRENO) & (~orla_mask))

    for comp in componentes:
        if len(comp) < b_min * limiar_sub:
            continue
        ys = [p[0] for p in comp]
        xs = [p[1] for p in comp]
        y0, y1 = min(ys), max(ys)
        x0, x1 = min(xs), max(xs)
        bh, bw = y1 - y0 + 1, x1 - x0 + 1
        if bw < limiar_sub and bh < limiar_sub:
            continue

        sub_mask = np.zeros((bh, bw), dtype=bool)
        for py, px in comp:
            sub_mask[py - y0, px - x0] = True

        rects = _extrair_retangulos_livres_grandes(sub_mask, b_min)
        for rx0_l, ry0_l, rx1_l, ry1_l in rects:
            rx0, rx1 = x0 + rx0_l, x0 + rx1_l
            ry0, ry1 = y0 + ry0_l, y0 + ry1_l
            rw, rh = rx1 - rx0 + 1, ry1 - ry0 + 1
            if rw < limiar_sub and rh < limiar_sub:
                continue

            if forma.morfologia == "organica_sinuosa":
                _subdividir_bsp(
                    rx0, rx1, ry0, ry1, b_min, b_max + 1, max(0.45, forma.organicidade), rng, via_local
                )
            elif forma.morfologia == "grade_planejada":
                for cx in range(rx0 + L, rx1 - b_min + 1, L + 1):
                    via_local[ry0 : ry1 + 1, cx] = True
                for cy in range(ry0 + L, ry1 - b_min + 1, L + 1):
                    via_local[cy, rx0 : rx1 + 1] = True
            elif forma.morfologia == "radial_central":
                passo_r = L
                if abs((rx0 + rx1) * 0.5 - geo.c) >= abs((ry0 + ry1) * 0.5 - geo.c):
                    for cx in range(rx0 + passo_r, rx1 - b_min + 1, passo_r + 1):
                        via_local[ry0 : ry1 + 1, cx] = True
                    for cy in _dividir_intervalo(ry0, ry1, b_min, b_max, rng):
                        via_local[cy, rx0 : rx1 + 1] = True
                else:
                    for cy in range(ry0 + passo_r, ry1 - b_min + 1, passo_r + 1):
                        via_local[cy, rx0 : rx1 + 1] = True
                    for cx in _dividir_intervalo(rx0, rx1, b_min, b_max, rng):
                        via_local[ry0 : ry1 + 1, cx] = True
            elif forma.morfologia == "eixo_linear":
                if forma.eixo_horizontal:
                    for cx in _dividir_intervalo(rx0, rx1, b_min, b_max, rng):
                        via_local[ry0 : ry1 + 1, cx] = True
                    for cy in _dividir_intervalo(ry0, ry1, b_min + 1, b_max + 2, rng):
                        via_local[cy, rx0 : rx1 + 1] = True
                else:
                    for cy in _dividir_intervalo(ry0, ry1, b_min, b_max, rng):
                        via_local[cy, rx0 : rx1 + 1] = True
                    for cx in _dividir_intervalo(rx0, rx1, b_min + 1, b_max + 2, rng):
                        via_local[ry0 : ry1 + 1, cx] = True
            else:
                for cx in _dividir_intervalo(rx0, rx1, b_min, b_max, rng):
                    via_local[ry0 : ry1 + 1, cx] = True
                for cy in _dividir_intervalo(ry0, ry1, b_min, b_max, rng):
                    via_local[cy, rx0 : rx1 + 1] = True

    novas_ruas = via_local & livre & (grid == TERRENO) & (~orla_mask)
    grid[novas_ruas] = RUA_LOCAL
    podar_pontas_costeiras(grid, orla_mask)
    podar_dead_ends_locais(grid, livre, orla_mask)
    manter_maior_componente_viaria(grid)


# ---------------------------------------------------------------------------
# LIMPEZA COSTEIRA, CONECTIVIDADE E ENTRADA PRINCIPAL
# ---------------------------------------------------------------------------


def podar_pontas_costeiras(grid: np.ndarray, orla_mask: np.ndarray) -> None:
    """Remove tocos de rua local (1 cél.) e avenida (2 cél.) sem saída perto da orla."""
    G = grid.shape[0]
    perto_orla = dilatar_4(orla_mask, 6)

    def eh_via(y: int, x: int) -> bool:
        return 0 <= y < G and 0 <= x < G and int(grid[y, x]) in (RUA_LOCAL, AVENIDA, PRACA_CIVICA)

    for _ in range(8):
        mudou = False
        if int(np.count_nonzero((grid == RUA_LOCAL) | (grid == AVENIDA))) <= 45:
            break

        ys, xs = np.nonzero(perto_orla & ((grid == RUA_LOCAL) | (grid == AVENIDA)))
        for y, x in zip(ys.tolist(), xs.tolist()):
            if int(grid[y, x]) not in (RUA_LOCAL, AVENIDA):
                continue
            grau = int(eh_via(y - 1, x)) + int(eh_via(y + 1, x)) + int(eh_via(y, x - 1)) + int(eh_via(y, x + 1))
            if grau <= 1:
                grid[y, x] = TERRENO
                mudou = True

        for y, x in zip(ys.tolist(), xs.tolist()):
            if x + 1 >= G or not perto_orla[y, x + 1]:
                continue
            if int(grid[y, x]) not in (RUA_LOCAL, AVENIDA) or int(grid[y, x + 1]) not in (RUA_LOCAL, AVENIDA):
                continue
            if eh_via(y, x - 1) or eh_via(y, x + 2):
                continue
            topo_livre = (not eh_via(y - 1, x)) and (not eh_via(y - 1, x + 1))
            base_livre = (not eh_via(y + 1, x)) and (not eh_via(y + 1, x + 1))
            if topo_livre or base_livre:
                grid[y, x] = TERRENO
                grid[y, x + 1] = TERRENO
                mudou = True

        for y, x in zip(ys.tolist(), xs.tolist()):
            if y + 1 >= G or not perto_orla[y + 1, x]:
                continue
            if int(grid[y, x]) not in (RUA_LOCAL, AVENIDA) or int(grid[y + 1, x]) not in (RUA_LOCAL, AVENIDA):
                continue
            if eh_via(y - 1, x) or eh_via(y + 2, x):
                continue
            esq_livre = (not eh_via(y, x - 1)) and (not eh_via(y + 1, x - 1))
            dir_livre = (not eh_via(y, x + 1)) and (not eh_via(y + 1, x + 1))
            if esq_livre or dir_livre:
                grid[y, x] = TERRENO
                grid[y + 1, x] = TERRENO
                mudou = True

        if not mudou:
            break


def manter_maior_componente_viaria(grid: np.ndarray) -> None:
    """Converte eventuais trechos viários desconectados em TERRENO."""
    rua = (grid == RUA_LOCAL) | (grid == AVENIDA)
    componentes = extrair_componentes(rua)
    if len(componentes) <= 1:
        return
    maior = max(componentes, key=len)
    for comp in componentes:
        if comp is maior:
            continue
        for y, x in comp:
            grid[y, x] = TERRENO


def tracar_esqueleto_arterial(
    geo: Geo,
    grid: np.ndarray,
    orla_mask: np.ndarray,
    forma: Forma,
    rng: np.random.Generator,
    use_avenues: bool = True,
    superblock_spec: SuperblockSpec | None = None,
) -> None:
    """Fase 1 v2.0: traça o esqueleto arterial (AVENIDA + praças + canteiros), formando macro-quadras."""
    G = geo.G
    interior = (grid == TERRENO) & (~orla_mask)
    sb = superblock_spec if superblock_spec is not None else SuperblockSpec()

    avenida = np.zeros((G, G), dtype=bool)
    via_local = np.zeros((G, G), dtype=bool)
    canteiro = np.zeros((G, G), dtype=bool)

    _ARTERIAL_GENERATORS[forma.morfologia](geo, forma, avenida, canteiro, rng, sb)

    praca_mask = np.zeros((G, G), dtype=bool)
    for pr in geo.pracas:
        praca_mask[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = True
        avenida[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = False
        canteiro[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = False

        w_anel = pr.largura_anel if use_avenues else 1
        rx0 = max(1, pr.x0 - w_anel)
        rx1 = min(G - 2, pr.x1 + w_anel)
        ry0 = max(1, pr.y0 - w_anel)
        ry1 = min(G - 2, pr.y1 + w_anel)

        alvo = avenida if (w_anel >= 2 and use_avenues) else via_local
        alvo[ry0 : pr.y0, rx0 : rx1 + 1] = True
        alvo[pr.y1 + 1 : ry1 + 1, rx0 : rx1 + 1] = True
        alvo[ry0 : ry1 + 1, rx0 : pr.x0] = True
        alvo[ry0 : ry1 + 1, pr.x1 + 1 : rx1 + 1] = True

    if not use_avenues:
        # Afina corredores arteriais de 2 células preservando conectividade total nas esquinas
        keep_h = (
            avenida
            & (~np.pad(avenida[:-1, :], ((1, 0), (0, 0))))
            & (np.pad(avenida[:, 1:], ((0, 0), (0, 1))) | np.pad(avenida[:, :-1], ((0, 0), (1, 0))))
        )
        keep_v = (
            avenida
            & (~np.pad(avenida[:, :-1], ((0, 0), (1, 0))))
            & (np.pad(avenida[1:, :], ((0, 1), (0, 0))) | np.pad(avenida[:-1, :], ((1, 0), (0, 0))))
        )
        av_thin = keep_h | keep_v
        # Fallback: mantém qualquer célula isolada que não caiu nos filtros horizontais/verticais
        av_thin |= avenida & (~np.pad(avenida[:-1, :], ((1, 0), (0, 0)))) & (~np.pad(avenida[:, :-1], ((0, 0), (1, 0))))
        via_local |= av_thin
        avenida[:] = False

    canteiro &= interior & (~avenida) & (~via_local) & (~praca_mask)
    grid[canteiro] = PARQUE
    grid[via_local & interior & (~praca_mask) & (~avenida)] = RUA_LOCAL
    grid[avenida & interior & (~praca_mask)] = AVENIDA
    grid[praca_mask & interior] = PRACA_CIVICA

    podar_pontas_costeiras(grid, orla_mask)
    if not use_avenues and np.count_nonzero(grid == RUA_LOCAL) < 40:
        # Garante cruz cardeal mínima em vilas muito pequenas com macro-lote
        c = geo.c
        cross = np.zeros((G, G), dtype=bool)
        cross[c, :] = True
        cross[:, c] = True
        grid[cross & interior & (~praca_mask)] = RUA_LOCAL
    manter_maior_componente_viaria(grid)


def tracar_malha_urbana(
    geo: Geo,
    grid: np.ndarray,
    orla_mask: np.ndarray,
    forma: Forma,
    rng: np.random.Generator,
    use_avenues: bool = True,
    superblock_spec: SuperblockSpec | None = None,
) -> None:
    """Compatibilidade direta: traça o esqueleto arterial + subdivisão completa."""
    tracar_esqueleto_arterial(
        geo, grid, orla_mask, forma, rng, use_avenues=use_avenues, superblock_spec=superblock_spec
    )
    subdividir_sobras_em_ruas_locais(geo, grid, grid == TERRENO, orla_mask, forma, rng)
