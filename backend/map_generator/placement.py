"""Heurísticas de posicionamento retangular (w×d), zoneamento por quarteirão e facing."""

import math

import numpy as np

from urbanista_net import DISTRICTS, District

from .config import (
    AVENIDA,
    BuildingClass,
    Forma,
    GAP_LIMITE,
    GameSpec,
    Geo,
    LANDMARK_PLOT_MAX,
    MORPHOLOGY_PROFILES,
    PLOT_MAX,
    PRACA_CIVICA,
    PlacedBuilding,
    RUA_LOCAL,
    TERRENO,
    W_ANG,
    W_AV,
    W_COES,
    W_Q,
    W_RUIDO,
    interpolar_parametros_urbanidade,
)
from .geometry import dif_angular
from .grid_ops import extrair_quadras_terreno, mapa_cabe_rect, mapa_face_rua_rect
from .zoning import converter_quadras_vazias

_DISTRICT_TO_IDX: dict[District, int] = {d: i for i, d in enumerate(DISTRICTS)}


def min_contato_frente(f: int) -> int:
    if f <= 3:
        return f
    return f - 1


def avaliar_frente_e_facing_rect(
    rua: np.ndarray,
    avenida: np.ndarray,
    praca: np.ndarray,
    x: int,
    y: int,
    w: int,
    h: int,
    min_c: int,
    c_grid: int,
    eixo_frente: str = "any",
) -> tuple[bool, int, int, int, int]:
    """
    Avalia um lote retangular w (X) × h (Y) em (x, y) e escolhe a melhor face voltada para a via.
    Retorna (valido, av_contato, max_rua_contato, tot_rua_contato, facing)
    onde facing: 0 = Sul (+Z), 1 = Leste (+X), 2 = Norte (-Z), 3 = Oeste (-X).
    """
    G = rua.shape[0]
    c_sul = int(rua[y + h, x : x + w].sum()) if y + h < G else 0
    c_les = int(rua[y : y + h, x + w].sum()) if x + w < G else 0
    c_nor = int(rua[y - 1, x : x + w].sum()) if y > 0 else 0
    c_oes = int(rua[y : y + h, x - 1].sum()) if x > 0 else 0

    contatos_rua = (c_sul, c_les, c_nor, c_oes)
    if eixo_frente == "ns":
        dirs_validas = (0, 2)
    elif eixo_frente == "ew":
        dirs_validas = (1, 3)
    else:
        dirs_validas = (0, 1, 2, 3)

    max_f = max(contatos_rua[d] for d in dirs_validas)
    if max_f < min_c:
        return False, 0, 0, 0, 0

    av_sul = int(avenida[y + h, x : x + w].sum()) if y + h < G else 0
    av_les = int(avenida[y : y + h, x + w].sum()) if x + w < G else 0
    av_nor = int(avenida[y - 1, x : x + w].sum()) if y > 0 else 0
    av_oes = int(avenida[y : y + h, x - 1].sum()) if x > 0 else 0
    contatos_av = (av_sul, av_les, av_nor, av_oes)

    pr_sul = int(praca[min(G, y + h + 1) : min(G, y + h + 4), x : x + w].sum())
    pr_les = int(praca[y : y + h, min(G, x + w + 1) : min(G, x + w + 4)].sum())
    pr_nor = int(praca[max(0, y - 3) : max(0, y), x : x + w].sum())
    pr_oes = int(praca[y : y + h, max(0, x - 3) : max(0, x)].sum())
    contatos_pr = (pr_sul, pr_les, pr_nor, pr_oes)

    dx_c = c_grid - (x + w * 0.5)
    dy_c = c_grid - (y + h * 0.5)
    vies_centro = (
        0.05 if dy_c > 0 else 0.0,
        0.05 if dx_c > 0 else 0.0,
        0.05 if dy_c < 0 else 0.0,
        0.05 if dx_c < 0 else 0.0,
    )

    f_ref = max(w, h)
    melhor_facing = dirs_validas[0]
    melhor_nota = -1.0
    for d_idx in dirs_validas:
        if contatos_rua[d_idx] < min_c:
            continue
        nota = (
            contatos_rua[d_idx] * 1.0
            + contatos_av[d_idx] * 2.4
            + min(contatos_pr[d_idx], f_ref) * 1.8
            + vies_centro[d_idx]
        )
        if nota > melhor_nota:
            melhor_nota = nota
            melhor_facing = d_idx

    return True, max(contatos_av[d] for d in dirs_validas), max_f, sum(contatos_rua), melhor_facing


def avaliar_frente_e_facing(
    rua: np.ndarray,
    avenida: np.ndarray,
    praca: np.ndarray,
    x: int,
    y: int,
    f: int,
    min_c: int,
    c_grid: int,
) -> tuple[bool, int, int, int, int]:
    """Compatibilidade para avaliação de lote quadrado f×f."""
    return avaliar_frente_e_facing_rect(rua, avenida, praca, x, y, f, f, min_c, c_grid, "any")


# Faixas radiais dos 3 anéis de densidade: Núcleo -> Anel Médio -> Periferia
_RING_BANDS: dict[BuildingClass, tuple[float, float]] = {
    "tower": (0.04, 0.34),
    "palace": (0.06, 0.38),
    "midrise": (0.24, 0.66),
    "compound": (0.26, 0.70),
    "rowhouse": (0.44, 0.84),
    "house": (0.62, 0.96),
}


def atribuir_rho(
    regs: list[GameSpec],
    cent: float,
    forma: Forma,
    rng: np.random.Generator,
) -> None:
    """Distribui alvos radiais `rho` combinando os 3 anéis de densidade, horas e centralidade."""
    n = len(regs)
    if n == 0:
        return
    por_horas = sorted(regs, key=lambda r: -r.horas)
    profile = MORPHOLOGY_PROFILES[forma.morfologia]

    cent_ref = profile.radial_cent_override if profile.radial_cent_override is not None else cent
    cent_ajustada = float(np.clip(0.55 * cent + 0.45 * cent_ref, 0.05, 0.96))
    forca = abs(cent_ajustada - 0.5) * 2.0

    chaves = []
    for i in range(n):
        p = i / max(n - 1, 1)
        p_dir = p if cent_ajustada >= 0.5 else 1.0 - p
        chaves.append((1.0 - forca) * float(rng.random()) + forca * p_dir)

    ordem = np.argsort(chaves, kind="stable")
    u_rank = (np.arange(n) + 0.1 + 0.8 * rng.random(n)) / n
    for pos, i in enumerate(ordem):
        spec = por_horas[int(i)]
        r_lo, r_hi = _RING_BANDS.get(spec.building_class, (0.30, 0.80))
        band_target = r_lo + (r_hi - r_lo) * float(u_rank[pos])
        rho_blended = 0.70 * band_target + 0.30 * float(u_rank[pos])
        if spec.marco:
            spec.rho = float(np.clip(rho_blended * profile.rho_scale, 0.06, 0.24))
        else:
            spec.rho = float(np.clip(rho_blended * profile.rho_scale, 0.03, 0.98))


def _construir_zoneamento_por_quarteirao(
    geo: Geo,
    grid: np.ndarray,
    setores: dict[District, tuple[float, float]],
) -> tuple[np.ndarray, np.ndarray]:
    """
    Atribui cada quarteirão inteiro a um distrito primário e identifica quadras de fronteira
    (distrito secundário adjacente) para uma transição orgânica ~70/30 entre bairros.
    """
    G = geo.G
    block_primary = np.full((G, G), -1, dtype=np.int8)
    block_secondary = np.full((G, G), -1, dtype=np.int8)
    quadras = extrair_quadras_terreno(grid)

    setor_info = [
        (_DISTRICT_TO_IDX[d], (setores[d][0] + setores[d][1]) * 0.5, (setores[d][1] - setores[d][0]) * 0.5)
        for d in DISTRICTS
    ]

    for comp in quadras:
        area = len(comp)
        if area == 0:
            continue
        ym = sum(p[0] for p in comp) / area - geo.c
        xm = sum(p[1] for p in comp) / area - geo.c
        ang = math.atan2(ym, xm)

        dists = sorted(
            (max(abs(float(dif_angular(ang, meio))) - meia, 0.0), d_idx)
            for d_idx, meio, meia in setor_info
        )
        primary_idx = dists[0][1]
        secondary_idx = dists[1][1] if (len(dists) > 1 and dists[1][0] <= 0.28) else -1

        for y, x in comp:
            block_primary[y, x] = primary_idx
            block_secondary[y, x] = secondary_idx

    return block_primary, block_secondary


def _gerar_tamanhos_tentativa(fw: int, fd: int) -> list[tuple[int, int]]:
    """Gera sequência de fallback de (largura_frontal, profundidade) preservando formato horizontal."""
    w, d = max(1, fw), max(1, fd)
    seq: list[tuple[int, int]] = [(w, d)]
    seen = {(w, d)}
    while w > 1 or d > 1:
        if w > d:
            w -= 1
        elif d > w:
            d -= 1
        else:
            w -= 1
            d -= 1
        pair = (max(1, w), max(1, d))
        if pair not in seen:
            seq.append(pair)
            seen.add(pair)
    return seq


def _custo_radial_policentrico(
    cx: np.ndarray,
    cy: np.ndarray,
    rn2_vals: np.ndarray,
    rho: float,
    dist: District,
    hubs_distrito: dict[District, tuple[float, float]],
    raio: float,
) -> np.ndarray:
    if dist in hubs_distrito:
        hx, hy = hubs_distrito[dist]
        dist_hub = np.hypot(cx - hx, cy - hy) / max(raio * 0.75, 1.0)
        return 0.65 * np.abs(dist_hub - rho * 0.7) + 0.35 * np.abs(rn2_vals - rho)
    return np.abs(rn2_vals - rho)


def _custo_radial_linear(
    cx: np.ndarray,
    cy: np.ndarray,
    rn2_vals: np.ndarray,
    rho: float,
    eixo_norm: np.ndarray,
) -> np.ndarray:
    return 0.62 * np.abs(eixo_norm[cy, cx] - rho * 0.65) + 0.38 * np.abs(rn2_vals - rho)


def alocar_predios(
    geo: Geo,
    grid: np.ndarray,
    registros: list[GameSpec],
    setores: dict[District, tuple[float, float]],
    forma: Forma,
    rng: np.random.Generator,
) -> list[PlacedBuilding] | None:
    """Aloca lotes quadrados e retangulares (w×d) sobre o grid com zoneamento híbrido."""
    G = geo.G
    livre = grid == TERRENO
    avenida = grid == AVENIDA
    rua = (grid == RUA_LOCAL) | avenida
    praca = grid == PRACA_CIVICA

    profile = MORPHOLOGY_PROFILES[forma.morfologia]
    if profile.block_zoning:
        block_primary, block_secondary = _construir_zoneamento_por_quarteirao(geo, grid, setores)
    else:
        block_primary, block_secondary = None, None

    cand_livre: dict[tuple[int, int], np.ndarray] = {}
    face_rua_cache: dict[tuple[int, int, str], np.ndarray] = {}
    face_av_cache: dict[tuple[int, int, str], np.ndarray] = {}

    def get_cand_livre(pw: int, ph: int) -> np.ndarray:
        key = (pw, ph)
        arr = cand_livre.get(key)
        if arr is None:
            arr = mapa_cabe_rect(livre, pw, ph)
            cand_livre[key] = arr
        return arr

    def get_face_rua(pw: int, ph: int, eixo: str) -> np.ndarray:
        key = (pw, ph, eixo)
        arr = face_rua_cache.get(key)
        if arr is None:
            arr = mapa_face_rua_rect(rua, pw, ph, eixo)
            face_rua_cache[key] = arr
        return arr

    def get_face_av(pw: int, ph: int, eixo: str) -> np.ndarray:
        key = (pw, ph, eixo)
        arr = face_av_cache.get(key)
        if arr is None:
            arr = mapa_face_rua_rect(avenida, pw, ph, eixo)
            face_av_cache[key] = arr
        return arr

    RN2 = geo.RN**2
    viz = np.zeros((G, G), dtype=np.float32)

    hubs_distrito: dict[District, tuple[float, float]] = {}
    if forma.morfologia == "policentrica":
        for pr in geo.pracas:
            if pr.distrito is not None:
                hubs_distrito[pr.distrito] = ((pr.x0 + pr.x1) * 0.5, (pr.y0 + pr.y1) * 0.5)

    eixo_norm = np.abs(geo.DY if forma.eixo_horizontal else geo.DX) / max(geo.raio, 1.0)
    w_av_efetivo = W_AV * profile.w_av_mult
    w_coes_efetivo = W_COES * profile.w_coes_mult

    # Aloca primeiro os marcos e maiores áreas horizontais
    marcos = [r for r in registros if r.marco]
    marco_apex = max(marcos, key=lambda r: (r.horas, r.fp_w * r.fp_d)) if marcos else None
    ordem = sorted(registros, key=lambda r: (not r.marco, -(r.fp_w * r.fp_d), -r.fp, -r.horas))
    posicoes: list[PlacedBuilding] = []

    for reg in ordem:
        dist = reg.distrito
        dist_idx = _DISTRICT_TO_IDX[dist]
        s0, s1 = setores[dist]
        meio, meia = (s0 + s1) / 2.0, (s1 - s0) / 2.0
        eh_marco_apex = reg is marco_apex
        eh_mega_marco = reg.marco and (reg.fp_w * reg.fp_d >= 35)
        quer_av = reg.marco or (reg.fp_w * reg.fp_d) >= 6 or reg.fp >= 3
        # ~30% das construções não-marco podem misturar em quadras de fronteira com o distrito vizinho
        permite_transicao = (not reg.marco) and (float(rng.random()) < 0.30)
        achou = None
        eh_superquadra = False

        tamanhos = _gerar_tamanhos_tentativa(reg.fp_w, reg.fp_d)
        plot_max = LANDMARK_PLOT_MAX if reg.marco else PLOT_MAX

        # Busca de superquadra no centro para Mega-Marcos (lote + moldura de 1 célula sobre RUA_LOCAL)
        if eh_mega_marco:
            super_livre = livre | (grid == RUA_LOCAL)
            for fw, fd in tamanhos:
                if fw * fd < 24:
                    break
                orientacoes = [(fw, fd, "ns")] if fw == fd else [(fw, fd, "ns"), (fd, fw, "ew")]
                melhor_super = None
                for gw, gh, eixo in orientacoes:
                    sw = gw + 2
                    sh = gh + 2
                    if sw > plot_max or sh > plot_max:
                        continue
                    cl_super = mapa_cabe_rect(super_livre, sw, sh)
                    if cl_super.size == 0:
                        continue
                    fr_super = mapa_face_rua_rect(rua, sw, sh, eixo)
                    mask_super = cl_super & (fr_super >= 1)
                    ys, xs = np.nonzero(mask_super)
                    if ys.size == 0:
                        continue

                    cy = ys + sh // 2
                    cx = xs + sw // 2
                    rn2_vals = RN2[cy, cx]
                    if eh_marco_apex:
                        fora = np.zeros(ys.size, dtype=np.float64)
                        custo_radial = rn2_vals
                    else:
                        fora_ang = np.maximum(np.abs(dif_angular(geo.ANG[cy, cx], meio)) - meia, 0.0)
                        if block_primary is not None:
                            mesmo_bloco = block_primary[cy, cx] == dist_idx
                            fora = np.where(mesmo_bloco, 0.0, 0.45 + fora_ang)
                        else:
                            fora = fora_ang
                        if forma.morfologia == "policentrica":
                            custo_radial = _custo_radial_policentrico(
                                cx, cy, rn2_vals, reg.rho, dist, hubs_distrito, geo.raio
                            )
                        elif forma.morfologia == "eixo_linear":
                            custo_radial = _custo_radial_linear(cx, cy, rn2_vals, reg.rho, eixo_norm)
                        else:
                            custo_radial = np.abs(rn2_vals - reg.rho)

                    fa_super = mapa_face_rua_rect(avenida, sw, sh, eixo)
                    score = (
                        W_Q * custo_radial
                        + (0.0 if eh_marco_apex else W_ANG) * fora
                        - w_av_efetivo * (fa_super[ys, xs] >= 1).astype(np.float64)
                        + W_RUIDO * rng.random(ys.size)
                    )
                    top_k = min(20, int(ys.size))
                    if top_k < ys.size:
                        melhores_idx = np.argpartition(score, top_k - 1)[:top_k]
                        melhores_idx = melhores_idx[np.argsort(score[melhores_idx])]
                    else:
                        melhores_idx = np.argsort(score)

                    for k in melhores_idx:
                        cand_score = float(score[k])
                        if melhor_super is not None and cand_score >= melhor_super[0]:
                            break
                        sx, sy = int(xs[k]), int(ys[k])
                        valido, _, _, _, facing_esc = avaliar_frente_e_facing_rect(
                            rua, avenida, praca, sx, sy, sw, sh, 1, geo.c, eixo
                        )
                        if not valido:
                            continue
                        melhor_super = (
                            cand_score,
                            sx,
                            sy,
                            sw,
                            sh,
                            sx + 1,
                            sy + 1,
                            gw,
                            gh,
                            facing_esc,
                        )
                        break

                if melhor_super is not None:
                    _, tx, ty, pw, ph, bx, by, gw, gh, facing_esc = melhor_super
                    achou = (tx, ty, pw, ph, bx, by, gw, gh, facing_esc)
                    eh_superquadra = True
                    break

        if achou is None:
            for fw, fd in tamanhos:
                min_c = min_contato_frente(fw)
                eh_original = fw == reg.fp_w and fd == reg.fp_d
                gap_ini = reg.gap if eh_original else min(1, GAP_LIMITE)

                for gap in range(gap_ini, -1, -1):
                    if fw == fd:
                        orientacoes = [(fw, fd, "any")]
                    else:
                        orientacoes = [(fw, fd, "ns"), (fd, fw, "ew")]

                    melhor_cand = None  # (score_val, tx, ty, pw, ph, bx, by, gw, gh, facing)

                    for gw, gh, eixo in orientacoes:
                        gap_x = min(gap, 1) if gw == 1 and gh > 1 else gap
                        gap_y = min(gap, 1) if gh == 1 and gw > 1 else gap
                        pw = gw + gap_x
                        ph = gh + gap_y
                        if pw > plot_max or ph > plot_max:
                            continue

                        cl = get_cand_livre(pw, ph)
                        if cl.size == 0:
                            continue
                        fr = get_face_rua(pw, ph, eixo)
                        mask = cl & (fr >= min_c)
                        ys, xs = np.nonzero(mask)
                        if ys.size == 0:
                            continue

                        cy = ys + ph // 2
                        cx = xs + pw // 2
                        rn2_vals = RN2[cy, cx]
                        if eh_marco_apex:
                            fora = np.zeros(ys.size, dtype=np.float64)
                            custo_radial = rn2_vals
                        else:
                            fora_ang = np.maximum(np.abs(dif_angular(geo.ANG[cy, cx], meio)) - meia, 0.0)
                            if block_primary is not None:
                                mesmo_bloco = block_primary[cy, cx] == dist_idx
                                if permite_transicao and block_secondary is not None:
                                    na_fronteira = block_secondary[cy, cx] == dist_idx
                                    fora = np.where(mesmo_bloco, 0.0, np.where(na_fronteira, 0.05, 0.45 + fora_ang))
                                else:
                                    fora = np.where(mesmo_bloco, 0.0, 0.45 + fora_ang)
                            else:
                                fora = fora_ang

                            if forma.morfologia == "policentrica":
                                custo_radial = _custo_radial_policentrico(
                                    cx, cy, rn2_vals, reg.rho, dist, hubs_distrito, geo.raio
                                )
                            elif forma.morfologia == "eixo_linear":
                                custo_radial = _custo_radial_linear(cx, cy, rn2_vals, reg.rho, eixo_norm)
                            else:
                                custo_radial = np.abs(rn2_vals - reg.rho)

                        score = (
                            W_Q * custo_radial
                            + (0.0 if eh_marco_apex else W_ANG) * fora
                            - w_coes_efetivo * np.minimum(viz[cy, cx], 6.0) / 6.0
                            + W_RUIDO * rng.random(ys.size)
                        )
                        if quer_av:
                            fa = get_face_av(pw, ph, eixo)
                            score -= w_av_efetivo * (fa[ys, xs] >= min_c).astype(np.float64)

                        top_k = min(14, int(ys.size))
                        if top_k < ys.size:
                            melhores_idx = np.argpartition(score, top_k - 1)[:top_k]
                            melhores_idx = melhores_idx[np.argsort(score[melhores_idx])]
                        else:
                            melhores_idx = np.argsort(score)

                        max_ox = pw - gw
                        max_oy = ph - gh
                        for k in melhores_idx:
                            cand_score = float(score[k])
                            if melhor_cand is not None and cand_score >= melhor_cand[0]:
                                break
                            tx, ty = int(xs[k]), int(ys[k])
                            opcoes: list[tuple[int, int, int, int, int, int]] = []
                            for oy in range(max_oy + 1):
                                for ox in range(max_ox + 1):
                                    bx, by = tx + ox, ty + oy
                                    valido, av_f, max_f, tot_f, facing = avaliar_frente_e_facing_rect(
                                        rua, avenida, praca, bx, by, gw, gh, min_c, geo.c, eixo
                                    )
                                    if valido:
                                        opcoes.append(
                                            (av_f if quer_av else 0, max_f, tot_f, ox, oy, facing)
                                        )
                            if not opcoes:
                                continue
                            melhor_chave = max((o[0], o[1], o[2]) for o in opcoes)
                            empatados = [
                                (o[3], o[4], o[5])
                                for o in opcoes
                                if (o[0], o[1], o[2]) == melhor_chave
                            ]
                            ox_esc, oy_esc, facing_esc = empatados[int(rng.integers(len(empatados)))]
                            melhor_cand = (
                                cand_score,
                                tx,
                                ty,
                                pw,
                                ph,
                                tx + ox_esc,
                                ty + oy_esc,
                                gw,
                                gh,
                                facing_esc,
                            )
                            break

                    if melhor_cand is not None:
                        _, tx, ty, pw, ph, bx, by, gw, gh, facing_esc = melhor_cand
                        achou = (tx, ty, pw, ph, bx, by, gw, gh, facing_esc)
                        break
                if achou is not None:
                    break

        if achou is None:
            return None

        tx, ty, pw, ph, bx, by, gw, gh, facing_esc = achou
        # Gradiente radial de skyline: altura cai suavemente do núcleo para a periferia
        u_params = interpolar_parametros_urbanidade(forma.urbanidade)
        bcy = min(G - 1, by + gh // 2)
        bcx = min(G - 1, bx + gw // 2)
        if forma.morfologia == "policentrica" and dist in hubs_distrito:
            hx, hy = hubs_distrito[dist]
            rn_pos = float(np.clip(math.hypot(bcx - hx, bcy - hy) / max(geo.raio * 0.72, 1.0), 0.0, 1.0))
        elif forma.morfologia == "eixo_linear":
            rn_pos = float(np.clip(0.60 * eixo_norm[bcy, bcx] + 0.40 * geo.RN[bcy, bcx], 0.0, 1.0))
        else:
            rn_pos = float(np.clip(geo.RN[bcy, bcx], 0.0, 1.0))

        altura_final = reg.altura
        if reg.building_class in ("tower", "midrise") and u_params.skyline_strength > 0.01:
            sky_mult = 1.18 - 0.56 * rn_pos
            fator = 1.0 + (sky_mult - 1.0) * u_params.skyline_strength
            altura_final = round(min(u_params.max_height_cap, max(2.2, reg.altura * fator)), 2)

        posicoes.append(
            PlacedBuilding(
                spec=reg,
                x=bx,
                y=by,
                footprint=max(gw, gh),
                facing=facing_esc,
                w=gw,
                d=gh,
                altura=altura_final,
            )
        )
        livre[ty : ty + ph, tx : tx + pw] = False
        if eh_superquadra:
            grid[ty : ty + ph, tx : tx + pw] = PRACA_CIVICA
            grid[by : by + gh, bx : bx + gw] = TERRENO
            rua[ty : ty + ph, tx : tx + pw] = False
            praca[ty : ty + ph, tx : tx + pw] = True
            praca[by : by + gh, bx : bx + gw] = False
            face_rua_cache.clear()
        for (cw, ch), arr in cand_livre.items():
            y0, y1 = max(0, ty - ch + 1), min(G - ch, ty + ph - 1)
            x0, x1 = max(0, tx - cw + 1), min(G - cw, tx + pw - 1)
            if y0 <= y1 and x0 <= x1:
                arr[y0 : y1 + 1, x0 : x1 + 1] = False
        viz[max(0, ty - 5) : ty + ph + 5, max(0, tx - 5) : tx + pw + 5] += 1.0

    converter_quadras_vazias(geo, grid, posicoes, forma)
    return posicoes
