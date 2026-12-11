"""Geradores de malha viária por morfologia, anéis de praça e limpeza costeira."""

from typing import Callable

import numpy as np

from .config import AVENIDA, Forma, Geo, Morphology, PARQUE, PRACA_CIVICA, RUA_LOCAL, TERRENO
from .grid_ops import dilatar_4, extrair_componentes


def _dividir_intervalo(
    inicio: int, fim: int, b_min: int, b_max: int, rng: np.random.Generator
) -> list[int]:
    cortes: list[int] = []
    cur = inicio
    while fim - cur + 1 > b_max:
        restante = fim - cur + 1
        lo = cur + b_min
        hi = min(cur + b_max, fim - b_min)
        if lo > hi:
            break
        if restante <= b_max + b_min + 2:
            corte = (cur + fim) // 2
        else:
            corte = int(rng.integers(lo, hi + 1))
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
        if w > h * 1.2:
            cortar_x = True
        elif h > w * 1.2:
            cortar_x = False
        else:
            cortar_x = bool(rng.random() < 0.5)
    else:
        cortar_x = precisa_x

    if cortar_x:
        lo, hi = x0 + b_min, x1 - b_min
        meio = (lo + hi) * 0.5
        span = max(0.0, (hi - lo) * 0.5)
        sx = int(round(meio + (rng.random() - rng.random()) * span * (0.35 + 0.65 * org)))
        sx = max(lo, min(hi, sx))
        via_local[y0 : y1 + 1, sx] = True
        _subdividir_bsp(x0, sx - 1, y0, y1, b_min, b_max, org, rng, via_local)
        _subdividir_bsp(sx + 1, x1, y0, y1, b_min, b_max, org, rng, via_local)
    else:
        lo, hi = y0 + b_min, y1 - b_min
        meio = (lo + hi) * 0.5
        span = max(0.0, (hi - lo) * 0.5)
        sy = int(round(meio + (rng.random() - rng.random()) * span * (0.35 + 0.65 * org)))
        sy = max(lo, min(hi, sy))
        via_local[sy, x0 : x1 + 1] = True
        _subdividir_bsp(x0, x1, y0, sy - 1, b_min, b_max, org, rng, via_local)
        _subdividir_bsp(x0, x1, sy + 1, y1, b_min, b_max, org, rng, via_local)


def _faixas_entre_avenidas(eixos_av: list[int], G: int) -> list[tuple[int, int]]:
    faixas: list[tuple[int, int]] = []
    cur = 1
    for a in sorted(eixos_av):
        if a - 1 >= cur:
            faixas.append((cur, a - 1))
        cur = a + 2
    if cur <= G - 2:
        faixas.append((cur, G - 2))
    return faixas


def _malha_grade_planejada(
    geo: Geo,
    forma: Forma,
    avenida: np.ndarray,
    via_local: np.ndarray,
    canteiro_verde: np.ndarray,
    rng: np.random.Generator,
) -> None:
    """Blocos quadrados estritos L×L com avenidas arteriais a cada 2 blocos e boulevard monumental."""
    del rng
    G, c = geo.G, geo.c
    L = forma.lado_quadra

    if geo.pracas:
        pr = geo.pracas[0]
        ax_esq, ax_dir = pr.x0 - 2, pr.x1 + 1
        ay_top, ay_bot = pr.y0 - 2, pr.y1 + 1
    else:
        ax_esq, ax_dir = c - 2, c + 1
        ay_top, ay_bot = c - 2, c + 1

    def expandir_grade(av_neg: int, av_pos: int, eh_x: bool) -> None:
        p = av_pos
        while True:
            rua = p + 2 + L
            if rua > G - 3:
                break
            if eh_x:
                via_local[:, rua] = True
            else:
                via_local[rua, :] = True
            av_next = rua + 1 + L
            if av_next > G - 4:
                break
            if eh_x:
                avenida[:, av_next : av_next + 2] = True
            else:
                avenida[av_next : av_next + 2, :] = True
            p = av_next

        p = av_neg
        while True:
            rua = p - L - 1
            if rua < 2:
                break
            if eh_x:
                via_local[:, rua] = True
            else:
                via_local[rua, :] = True
            av_next = rua - L - 2
            if av_next < 2:
                break
            if eh_x:
                avenida[:, av_next : av_next + 2] = True
            else:
                avenida[av_next : av_next + 2, :] = True
            p = av_next

    avenida[:, ax_esq : ax_esq + 2] = True
    avenida[:, ax_dir : ax_dir + 2] = True
    avenida[ay_top : ay_top + 2, :] = True
    avenida[ay_bot : ay_bot + 2, :] = True

    expandir_grade(ax_esq, ax_dir, eh_x=True)
    expandir_grade(ay_top, ay_bot, eh_x=False)

    if forma.eixo_horizontal and ay_bot - (ay_top + 2) >= 2:
        ym0, ym1 = ay_top + 2, ay_bot - 1
        if ym1 - ym0 + 1 <= 4:
            canteiro_verde[ym0 : ym1 + 1, :] = True
    elif (not forma.eixo_horizontal) and ax_dir - (ax_esq + 2) >= 2:
        xm0, xm1 = ax_esq + 2, ax_dir - 1
        if xm1 - xm0 + 1 <= 4:
            canteiro_verde[:, xm0 : xm1 + 1] = True


def _malha_radial_central(
    geo: Geo,
    forma: Forma,
    avenida: np.ndarray,
    via_local: np.ndarray,
    canteiro_verde: np.ndarray,
    rng: np.random.Generator,
) -> None:
    """Anéis concêntricos de avenidas + cruz cardeal monumental + raios secundários externos."""
    del canteiro_verde, rng
    G, c = geo.G, geo.c
    if geo.pracas:
        pr = geo.pracas[0]
        r0 = max((pr.x1 - pr.x0 + 1) // 2, (pr.y1 - pr.y0 + 1) // 2) + 2
    else:
        r0 = 4

    avenida[:, c - 1 : c + 1] = True
    avenida[c - 1 : c + 1, :] = True

    passo_sub = 5 if geo.raio < 24.0 else forma.lado_quadra
    todos_aneis: list[int] = [r0]
    r_cur = r0
    while r_cur < G // 2 - 3:
        r_mid = r_cur + 1 + passo_sub
        if r_mid < G // 2 - 2:
            x0, x1 = max(2, c - r_mid), min(G - 3, c + r_mid - 1)
            y0, y1 = max(2, c - r_mid), min(G - 3, c + r_mid - 1)
            via_local[y0, x0 : x1 + 1] = True
            via_local[y1, x0 : x1 + 1] = True
            via_local[y0 : y1 + 1, x0] = True
            via_local[y0 : y1 + 1, x1] = True
            todos_aneis.append(r_mid)

        r_av = r_mid + 1 + passo_sub
        if r_av >= G // 2 - 2:
            break
        ax0, ax1 = max(2, c - r_av - 1), min(G - 4, c + r_av - 1)
        ay0, ay1 = max(2, c - r_av - 1), min(G - 4, c + r_av - 1)
        avenida[ay0 : ay0 + 2, ax0 : ax1 + 2] = True
        avenida[ay1 : ay1 + 2, ax0 : ax1 + 2] = True
        avenida[ay0 : ay1 + 2, ax0 : ax0 + 2] = True
        avenida[ay0 : ay1 + 2, ax1 : ax1 + 2] = True
        todos_aneis.append(r_av + 1)
        r_cur = r_av + 1

    passo_tangencial = passo_sub + 1
    for idx_anel, r_in in enumerate(todos_aneis):
        r_out = todos_aneis[idx_anel + 1] if idx_anel + 1 < len(todos_aneis) else (G // 2 - 2)
        offsets = list(range(passo_tangencial, max(passo_tangencial + 1, r_in - 1), passo_tangencial))
        for off in offsets:
            for sgn in (-1, 1):
                px = c + sgn * off
                py = c + sgn * off
                if 2 <= px < G - 2:
                    via_local[max(2, c - r_out) : max(2, c - r_in + 1), px] = True
                    via_local[min(G - 2, c + r_in) : min(G - 2, c + r_out + 1), px] = True
                if 2 <= py < G - 2:
                    via_local[py, max(2, c - r_out) : max(2, c - r_in + 1)] = True
                    via_local[py, min(G - 2, c + r_in) : min(G - 2, c + r_out + 1)] = True


def _malha_policentrica(
    geo: Geo,
    forma: Forma,
    avenida: np.ndarray,
    via_local: np.ndarray,
    canteiro_verde: np.ndarray,
    rng: np.random.Generator,
) -> None:
    """Conecta múltiplos subcentros distritais por anel/corredores arteriais e sub-malhas defasadas."""
    del canteiro_verde
    G, c = geo.G, geo.c
    centros = [((pr.x0 + pr.x1) // 2, (pr.y0 + pr.y1) // 2) for pr in geo.pracas]
    if not centros:
        centros = [(c, c)]

    for i in range(len(centros)):
        x_a, y_a = centros[i]
        x_b, y_b = centros[(i + 1) % len(centros)]
        xa0, xb0 = min(x_a, x_b), max(x_a, x_b)
        ya0, yb0 = min(y_a, y_b), max(y_a, y_b)
        if i % 2 == 0:
            avenida[y_a : min(G - 2, y_a + 2), xa0 : min(G - 2, xb0 + 2)] = True
            avenida[ya0 : min(G - 2, yb0 + 2), x_b : min(G - 2, x_b + 2)] = True
        else:
            avenida[ya0 : min(G - 2, yb0 + 2), x_a : min(G - 2, x_a + 2)] = True
            avenida[y_b : min(G - 2, y_b + 2), xa0 : min(G - 2, xb0 + 2)] = True

    passo_av = max(10, forma.lado_quadra * 2 + 2)
    min_sep = max(8, passo_av - 4)
    eixos_x = sorted({cx for cx, _ in centros})
    eixos_y = sorted({cy for _, cy in centros})

    def completar_eixos(base: list[int]) -> list[int]:
        todos = list(base)
        p = min(todos)
        while p - passo_av >= 4:
            p -= passo_av
            todos.append(p)
        p = max(todos)
        while p + passo_av <= G - 6:
            p += passo_av
            todos.append(p)
        filtrados: list[int] = []
        for v in sorted(todos):
            if not filtrados or v - filtrados[-1] >= min_sep:
                filtrados.append(v)
        return filtrados

    av_xs = completar_eixos(eixos_x)
    av_ys = completar_eixos(eixos_y)
    for ax in av_xs:
        avenida[:, ax : ax + 2] = True
    for ay in av_ys:
        avenida[ay : ay + 2, :] = True

    b_min = max(4, forma.lado_quadra - 1)
    b_max = max(5, forma.lado_quadra + 1)
    for y0, y1 in _faixas_entre_avenidas(av_ys, G):
        for x0, x1 in _faixas_entre_avenidas(av_xs, G):
            if not np.any(geo.terra[y0 : y1 + 1, x0 : x1 + 1]):
                continue
            xs_c = _dividir_intervalo(x0, x1, b_min, b_max, rng)
            ys_c = _dividir_intervalo(y0, y1, b_min, b_max, rng)
            for cx in xs_c:
                via_local[y0 : y1 + 1, cx] = True
            for cy in ys_c:
                via_local[cy, x0 : x1 + 1] = True


def _malha_eixo_linear(
    geo: Geo,
    forma: Forma,
    avenida: np.ndarray,
    via_local: np.ndarray,
    canteiro_verde: np.ndarray,
    rng: np.random.Generator,
) -> None:
    """Grande espinha dorsal longitudinal (boulevard duplo) + transversais costa a costa."""
    G, c = geo.G, geo.c
    passo_transv = max(10, forma.lado_quadra * 2 + 2)
    b_min = max(4, forma.lado_quadra - 1)
    b_max = max(5, forma.lado_quadra + 1)

    if forma.eixo_horizontal:
        avenida[c - 3 : c - 1, :] = True
        avenida[c + 1 : c + 3, :] = True
        canteiro_verde[c - 1 : c + 1, :] = True

        av_ys = [c - 3, c + 1]
        p = c - 3
        while p - 14 >= 4:
            p -= 14
            av_ys.append(p)
            avenida[p : p + 2, :] = True
        p = c + 1
        while p + 14 <= G - 6:
            p += 14
            av_ys.append(p)
            avenida[p : p + 2, :] = True

        av_xs = [c - 1]
        p = c - 1
        while p - passo_transv >= 4:
            p -= passo_transv
            av_xs.append(p)
        p = c - 1
        while p + passo_transv <= G - 6:
            p += passo_transv
            av_xs.append(p)
        for ax in av_xs:
            avenida[:, ax : ax + 2] = True
    else:
        avenida[:, c - 3 : c - 1] = True
        avenida[:, c + 1 : c + 3] = True
        canteiro_verde[:, c - 1 : c + 1] = True

        av_xs = [c - 3, c + 1]
        p = c - 3
        while p - 14 >= 4:
            p -= 14
            av_xs.append(p)
            avenida[:, p : p + 2] = True
        p = c + 1
        while p + 14 <= G - 6:
            p += 14
            av_xs.append(p)
            avenida[:, p : p + 2] = True

        av_ys = [c - 1]
        p = c - 1
        while p - passo_transv >= 4:
            p -= passo_transv
            av_ys.append(p)
        p = c - 1
        while p + passo_transv <= G - 6:
            p += passo_transv
            av_ys.append(p)
        for ay in av_ys:
            avenida[ay : ay + 2, :] = True

    for y0, y1 in _faixas_entre_avenidas(av_ys, G):
        for x0, x1 in _faixas_entre_avenidas(av_xs, G):
            if (y1 - y0 + 1) <= 3 or (x1 - x0 + 1) <= 3:
                continue
            if not np.any(geo.terra[y0 : y1 + 1, x0 : x1 + 1]):
                continue
            xs_c = _dividir_intervalo(x0, x1, b_min, b_max, rng)
            ys_c = _dividir_intervalo(y0, y1, b_min, b_max, rng)
            for cx in xs_c:
                via_local[y0 : y1 + 1, cx] = True
            for cy in ys_c:
                via_local[cy, x0 : x1 + 1] = True


def _malha_organica_sinuosa(
    geo: Geo,
    forma: Forma,
    avenida: np.ndarray,
    via_local: np.ndarray,
    canteiro_verde: np.ndarray,
    rng: np.random.Generator,
) -> None:
    """Avenidas escalonadas (desviam em L/T sem cruzar reto a ilha toda) + quadras BSP orgânicas."""
    del canteiro_verde
    G, c = geo.G, geo.c
    anc_x = (geo.pracas[0].x0 + geo.pracas[0].x1) // 2 if geo.pracas else c
    anc_y = (geo.pracas[0].y0 + geo.pracas[0].y1) // 2 if geo.pracas else c

    passo_base = max(11, forma.lado_quadra * 2 + 3)
    faixas_y_anc: list[int] = [anc_y]
    p = anc_y
    while p - passo_base >= 5:
        p -= passo_base + int(rng.integers(-2, 3))
        faixas_y_anc.append(p)
    p = anc_y
    while p + passo_base <= G - 7:
        p += passo_base + int(rng.integers(-2, 3))
        faixas_y_anc.append(p)
    av_ys = sorted(faixas_y_anc)

    faixas_x_anc: list[int] = [anc_x]
    p = anc_x
    while p - passo_base >= 5:
        p -= passo_base + int(rng.integers(-2, 3))
        faixas_x_anc.append(p)
    p = anc_x
    while p + passo_base <= G - 7:
        p += passo_base + int(rng.integers(-2, 3))
        faixas_x_anc.append(p)
    av_xs = sorted(faixas_x_anc)

    for ay in av_ys:
        avenida[ay : ay + 2, :] = True

    intervalos_y = _faixas_entre_avenidas(av_ys, G)
    for iy, (y0, y1) in enumerate(intervalos_y):
        xs_faixa: list[int] = []
        for ax in av_xs:
            desvio = 0 if abs(ax - anc_x) <= 2 else int(rng.integers(-3, 4)) * ((iy % 2) * 2 - 1)
            ax_jog = max(3, min(G - 5, ax + desvio))
            avenida[max(1, y0 - 2) : min(G - 1, y1 + 3), ax_jog : ax_jog + 2] = True
            xs_faixa.append(ax_jog)

        for x0, x1 in _faixas_entre_avenidas(xs_faixa, G):
            if not np.any(geo.terra[y0 : y1 + 1, x0 : x1 + 1]):
                continue
            _subdividir_bsp(
                x0,
                x1,
                y0,
                y1,
                max(4, forma.lado_quadra - 1),
                max(6, forma.lado_quadra + 2),
                max(0.45, forma.organicidade),
                rng,
                via_local,
            )


_ROAD_GENERATORS: dict[
    Morphology,
    Callable[[Geo, Forma, np.ndarray, np.ndarray, np.ndarray, np.random.Generator], None],
] = {
    "grade_planejada": _malha_grade_planejada,
    "radial_central": _malha_radial_central,
    "policentrica": _malha_policentrica,
    "eixo_linear": _malha_eixo_linear,
    "organica_sinuosa": _malha_organica_sinuosa,
}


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


def tracar_malha_urbana(
    geo: Geo,
    grid: np.ndarray,
    orla_mask: np.ndarray,
    forma: Forma,
    rng: np.random.Generator,
    use_avenues: bool = True,
) -> None:
    """Traça a malha viária completa da morfologia, anéis de praça e limpa pontas costeiras."""
    G = geo.G
    interior = (grid == TERRENO) & (~orla_mask)

    avenida = np.zeros((G, G), dtype=bool)
    via_local = np.zeros((G, G), dtype=bool)
    canteiro_verde = np.zeros((G, G), dtype=bool)

    _ROAD_GENERATORS[forma.morfologia](geo, forma, avenida, via_local, canteiro_verde, rng)

    praca_mask = np.zeros((G, G), dtype=bool)
    for pr in geo.pracas:
        praca_mask[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = True
        avenida[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = False
        via_local[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = False
        canteiro_verde[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = False

        w_anel = pr.largura_anel if use_avenues else 1
        rx0 = max(1, pr.x0 - w_anel)
        rx1 = min(G - 2, pr.x1 + w_anel)
        ry0 = max(1, pr.y0 - w_anel)
        ry1 = min(G - 2, pr.y1 + w_anel)

        buf = 2
        via_local[max(1, ry0 - buf) : min(G - 1, ry1 + buf + 1), max(1, rx0 - buf) : rx0] = False
        via_local[max(1, ry0 - buf) : min(G - 1, ry1 + buf + 1), rx1 + 1 : min(G - 1, rx1 + buf + 1)] = False
        via_local[max(1, ry0 - buf) : ry0, max(1, rx0 - buf) : min(G - 1, rx1 + buf + 1)] = False
        via_local[ry1 + 1 : min(G - 1, ry1 + buf + 1), max(1, rx0 - buf) : min(G - 1, rx1 + buf + 1)] = False

        alvo = avenida if (w_anel >= 2 and use_avenues) else via_local
        alvo[ry0 : pr.y0, rx0 : rx1 + 1] = True
        alvo[pr.y1 + 1 : ry1 + 1, rx0 : rx1 + 1] = True
        alvo[ry0 : ry1 + 1, rx0 : pr.x0] = True
        alvo[ry0 : ry1 + 1, pr.x1 + 1 : rx1 + 1] = True

    if not use_avenues:
        # Em Vilas (< 30 jogos), afina corredores arteriais duplos para ruas locais acolhedoras
        av_thin = np.zeros_like(avenida)
        for y in range(1, G - 1):
            for x in range(1, G - 1):
                if not avenida[y, x]:
                    continue
                if avenida[y - 1, x] and not avenida[y + 1, x] and not avenida[y, x - 1] and not avenida[y, x + 1]:
                    continue
                if avenida[y - 1, x] and (y % 2 == 1) and (avenida[y, x - 1] or avenida[y, x + 1]):
                    continue
                if avenida[y, x - 1] and (x % 2 == 1) and (avenida[y - 1, x] or avenida[y + 1, x]):
                    continue
                av_thin[y, x] = True
        via_local |= av_thin
        avenida[:] = False

    canteiro_verde &= interior & (~avenida) & (~via_local) & (~praca_mask)
    grid[canteiro_verde] = PARQUE
    grid[via_local & interior & (~praca_mask) & (~avenida)] = RUA_LOCAL
    grid[avenida & interior & (~praca_mask)] = AVENIDA
    grid[praca_mask & interior] = PRACA_CIVICA

    podar_pontas_costeiras(grid, orla_mask)
    manter_maior_componente_viaria(grid)
