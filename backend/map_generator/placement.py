"""
Motor de alocação v2.0 (Block-First `Quadra` + Tetris / Strip Subdivision):
  - Fase 2 (Macro Key Elements): aloca marcos e lotes F5–F8 nas macro-quadras centrais.
  - Fase 3 (Subdivisão adaptativa): abre RUA_LOCAL nas sobras livres, gera parques e backlog
    apenas em quadras desocupadas.
  - Fase 4 (Micro / Médio): extrai quarteirões refinados e aloca F4 -> F3 -> F2 -> F1 -> F0
    (com coesão de fileiras rowhouses nas bordas de rua).
  - Fase 5 (Pós-processamento): consolida adjacências laterais simétricas e converte miolos
    sem acesso à rua em parque/praça (Vanegas et al. 2012 / Yang et al. 2013).
"""

from dataclasses import dataclass
import math
from typing import Any

import numpy as np

from ml.urbanista_net import DISTRICTS, District

from .config import (
    AVENIDA,
    BuildingClass,
    Forma,
    GAP_LIMITE,
    GameSpec,
    Geo,
    LANDMARK_PLOT_MAX,
    MORPHOLOGY_PROFILES,
    ORLA,
    PARQUE,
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
from .grid_ops import extrair_componentes, extrair_quadras_terreno, integral
from .roads import subdividir_sobras_em_ruas_locais
from .zoning import converter_quadras_vazias, gerar_parques, reservar_backlog

_DISTRICT_TO_IDX: dict[District, int] = {d: i for i, d in enumerate(DISTRICTS)}

_TIER_PRIORITY: dict[str, int] = {
    "F0": 0,
    "F1": 1,
    "F2": 2,
    "F3": 3,
    "F4": 4,
    "F5": 5,
    "F6": 6,
    "F7": 7,
    "F8": 8,
}

_MACRO_TIERS: frozenset[str] = frozenset({"F5", "F6", "F7", "F8"})
_SMALL_ROW_TIERS: frozenset[str] = frozenset({"F0", "F1", "F2"})


@dataclass
class Quadra:
    """Representa um quarteirão ou macro-quadra com bounding box e contadores locais."""

    id: int
    x0: int
    y0: int
    x1: int
    y1: int
    free_count: int
    primary_idx: int
    secondary_idx: int
    touches_avenue: bool
    cx: float
    cy: float
    rn2: float
    ang: float
    building_count: int = 0
    small_count: int = 0
    is_macro_split: bool = False


def min_contato_frente(f: int) -> int:
    if f <= 3:
        return f
    return max(3, f - 2) if f >= 8 else (f - 1)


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
    c_grid_y: int | None = None,
) -> tuple[bool, int, int, int, int]:
    """
    Avalia um lote retangular w (X) × h (Y) em (x, y) e escolhe a melhor face voltada para a via.
    Retorna (valido, av_contato, max_rua_contato, tot_rua_contato, facing)
    onde facing: 0 = Sul (+Z), 1 = Leste (+X), 2 = Norte (-Z), 3 = Oeste (-X).
    """
    H, W = rua.shape
    c_sul = int(rua[y + h, x : x + w].sum()) if y + h < H else 0
    c_les = int(rua[y : y + h, x + w].sum()) if x + w < W else 0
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

    av_sul = int(avenida[y + h, x : x + w].sum()) if y + h < H else 0
    av_les = int(avenida[y : y + h, x + w].sum()) if x + w < W else 0
    av_nor = int(avenida[y - 1, x : x + w].sum()) if y > 0 else 0
    av_oes = int(avenida[y : y + h, x - 1].sum()) if x > 0 else 0
    contatos_av = (av_sul, av_les, av_nor, av_oes)

    pr_sul = int(praca[min(H, y + h + 1) : min(H, y + h + 4), x : x + w].sum())
    pr_les = int(praca[y : y + h, min(W, x + w + 1) : min(W, x + w + 4)].sum())
    pr_nor = int(praca[max(0, y - 3) : max(0, y), x : x + w].sum())
    pr_oes = int(praca[y : y + h, max(0, x - 3) : max(0, x)].sum())
    contatos_pr = (pr_sul, pr_les, pr_nor, pr_oes)

    cy_ref = c_grid if c_grid_y is None else c_grid_y
    dx_c = c_grid - (x + w * 0.5)
    dy_c = cy_ref - (y + h * 0.5)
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
        if spec.tier_id in ("F7", "F8"):
            r_lo, r_hi = 0.03, 0.28
        elif spec.tier_id == "F6":
            r_lo, r_hi = min(r_lo, 0.10), min(r_hi, 0.48)
        band_target = r_lo + (r_hi - r_lo) * float(u_rank[pos])
        rho_blended = 0.70 * band_target + 0.30 * float(u_rank[pos])
        if spec.marco:
            spec.rho = float(np.clip(rho_blended * profile.rho_scale, 0.06, 0.24))
        else:
            spec.rho = float(np.clip(rho_blended * profile.rho_scale, 0.03, 0.98))


def _gerar_tamanhos_permitidos(
    fp_w: int,
    fp_d: int,
    min_fp_w: int,
    min_fp_d: int,
) -> list[tuple[int, int]]:
    """
    Gera a sequência ordenada de pegadas `(fw, fd)` permitidas da ideal `(fp_w, fp_d)`
    até a mínima `(min_fp_w, min_fp_d)`, sem jamais ultrapassar o teto ou violar o piso.
    """
    w_max = max(1, int(fp_w))
    d_max = max(1, int(fp_d))
    w_min = int(np.clip(min_fp_w, 1, w_max))
    d_min = int(np.clip(min_fp_d, 1, d_max))

    w, d = w_max, d_max
    seq: list[tuple[int, int]] = [(w, d)]
    seen = {(w, d)}

    while w > w_min or d > d_min:
        rem_w = w - w_min
        rem_d = d - d_min
        if rem_w > rem_d:
            w -= 1
        elif rem_d > rem_w:
            d -= 1
        else:
            inter = (w - 1, d)
            if inter[0] >= w_min and inter[0] >= inter[1] and inter not in seen:
                seq.append(inter)
                seen.add(inter)
            w -= 1
            d -= 1
        par = (max(w_min, w), max(d_min, d))
        if par not in seen:
            seq.append(par)
            seen.add(par)

    return seq


def _cabe_rect_por_integral(S_livre: np.ndarray, H: int, W: int, pw: int, ph: int) -> np.ndarray:
    """Consulta O(1) por célula na soma de prefixos `S_livre` para retângulo `pw (X) × ph (Y)`."""
    ny = H - ph + 1
    nx = W - pw + 1
    if ny <= 0 or nx <= 0:
        return np.zeros((0, 0), dtype=bool)
    soma = (
        S_livre[ph : ph + ny, pw : pw + nx]
        - S_livre[0:ny, pw : pw + nx]
        - S_livre[ph : ph + ny, 0:nx]
        + S_livre[0:ny, 0:nx]
    )
    return soma == pw * ph


def _face_por_integral_pad(
    S_pad: np.ndarray,
    H: int,
    W: int,
    pw: int,
    ph: int,
    eixo: str = "any",
) -> np.ndarray:
    """Máximo de células adjacentes a uma face de `pw × ph` usando integral de matriz com pad=1."""
    ny = H - ph + 1
    nx = W - pw + 1
    if ny <= 0 or nx <= 0:
        return np.zeros((0, 0), dtype=np.int16)

    def blk(dy: int, dx: int) -> np.ndarray:
        return S_pad[dy : dy + ny, dx : dx + nx]

    topo = blk(1, pw + 1) - blk(0, pw + 1) - blk(1, 1) + blk(0, 1)
    base = blk(ph + 2, pw + 1) - blk(ph + 1, pw + 1) - blk(ph + 2, 1) + blk(ph + 1, 1)
    if eixo == "ns":
        return np.maximum(topo, base).astype(np.int16)

    esq = blk(ph + 1, 1) - blk(1, 1) - blk(ph + 1, 0) + blk(1, 0)
    dir_ = blk(ph + 1, pw + 2) - blk(1, pw + 2) - blk(ph + 1, pw + 1) + blk(1, pw + 1)
    if eixo == "ew":
        return np.maximum(esq, dir_).astype(np.int16)

    return np.maximum(np.maximum(topo, base), np.maximum(esq, dir_)).astype(np.int16)


def _detectar_adjacencia_lateral(
    ocupado_predio: np.ndarray,
    bx: int,
    by: int,
    gw: int,
    gh: int,
    facing: int,
) -> tuple[bool, bool]:
    """
    Retorna `(adjacent_left, adjacent_right)` no referencial local 3D do prédio (frente em +Z):
      - facing 0 (Sul, +Y):   left = Oeste (bx - 1),    right = Leste (bx + gw)
      - facing 1 (Leste, +X): left = Sul (by + gh),     right = Norte (by - 1)
      - facing 2 (Norte, -Y): left = Leste (bx + gw),   right = Oeste (bx - 1)
      - facing 3 (Oeste, -X): left = Norte (by - 1),    right = Sul (by + gh)
    """
    H, W = ocupado_predio.shape
    toca_oeste = bx > 0 and bool(np.any(ocupado_predio[by : by + gh, bx - 1]))
    toca_leste = (bx + gw < W) and bool(np.any(ocupado_predio[by : by + gh, bx + gw]))
    toca_norte = by > 0 and bool(np.any(ocupado_predio[by - 1, bx : bx + gw]))
    toca_sul = (by + gh < H) and bool(np.any(ocupado_predio[by + gh, bx : bx + gw]))

    mapa_lados = {
        0: (toca_oeste, toca_leste),
        1: (toca_sul, toca_norte),
        2: (toca_leste, toca_oeste),
        3: (toca_norte, toca_sul),
    }
    return mapa_lados.get(int(facing) % 4, (False, False))


def _atualizar_adjacencias_laterais(posicoes: list[PlacedBuilding], H: int, W: int) -> None:
    """Atualiza simetricamente `adjacent_left` e `adjacent_right` após todas as alocações."""
    ocup_id = np.full((H, W), -1, dtype=np.int32)
    for idx, p in enumerate(posicoes):
        ocup_id[p.y : p.y + p.d, p.x : p.x + p.w] = idx

    for idx, p in enumerate(posicoes):
        bx, by, gw, gh = p.x, p.y, p.w, p.d
        toca_oeste = bx > 0 and bool(np.any((ocup_id[by : by + gh, bx - 1] >= 0) & (ocup_id[by : by + gh, bx - 1] != idx)))
        toca_leste = (bx + gw < W) and bool(
            np.any((ocup_id[by : by + gh, bx + gw] >= 0) & (ocup_id[by : by + gh, bx + gw] != idx))
        )
        toca_norte = by > 0 and bool(np.any((ocup_id[by - 1, bx : bx + gw] >= 0) & (ocup_id[by - 1, bx : bx + gw] != idx)))
        toca_sul = (by + gh < H) and bool(
            np.any((ocup_id[by + gh, bx : bx + gw] >= 0) & (ocup_id[by + gh, bx : bx + gw] != idx))
        )
        mapa_lados = {
            0: (toca_oeste, toca_leste),
            1: (toca_sul, toca_norte),
            2: (toca_leste, toca_oeste),
            3: (toca_norte, toca_sul),
        }
        p.adjacent_left, p.adjacent_right = mapa_lados.get(int(p.facing) % 4, (False, False))


def _extrair_intencao_campos(intencao: GameSpec | dict[str, Any]) -> dict[str, Any]:
    """Lê os atributos de intenção sem mutar `intencao` (aceita `GameSpec` ou `dict`)."""
    if isinstance(intencao, dict):
        fp_w = int(intencao.get("fp_w", intencao.get("ideal_width", 1)))
        fp_d = int(intencao.get("fp_d", intencao.get("ideal_depth", 1)))
        min_w = int(intencao.get("min_fp_w", intencao.get("min_width", 1)))
        min_d = int(intencao.get("min_fp_d", intencao.get("min_depth", 1)))
        tier_id = str(intencao.get("tier_id", "F1"))
        b_class = str(intencao.get("building_class", "house"))
        gap = int(intencao.get("gap", 0))
        marco = bool(intencao.get("marco", intencao.get("is_landmark", False)))
    else:
        fp_w = int(intencao.fp_w)
        fp_d = int(intencao.fp_d)
        min_w = int(intencao.min_fp_w)
        min_d = int(intencao.min_fp_d)
        tier_id = str(intencao.tier_id)
        b_class = str(intencao.building_class)
        gap = int(intencao.gap)
        marco = bool(intencao.marco)

    fp_w = max(1, fp_w)
    fp_d = max(1, fp_d)
    min_w = int(np.clip(min_w, 1, fp_w))
    min_d = int(np.clip(min_d, 1, fp_d))
    return {
        "fp_w": fp_w,
        "fp_d": fp_d,
        "min_fp_w": min_w,
        "min_fp_d": min_d,
        "tier_id": tier_id,
        "building_class": b_class,
        "gap": int(np.clip(gap, 0, GAP_LIMITE)),
        "marco": marco,
    }


def _extrair_contexto_frente(
    espaco_livre: np.ndarray,
    frente_disponivel: np.ndarray | dict[str, Any],
) -> dict[str, Any]:
    """Normaliza `frente_disponivel` (matriz 2D ou dicionário de contexto) sem mutação."""
    H, W = espaco_livre.shape
    if isinstance(frente_disponivel, dict):
        rua = np.asarray(frente_disponivel["rua"], dtype=bool)
        avenida = (
            np.asarray(frente_disponivel["avenida"], dtype=bool)
            if "avenida" in frente_disponivel and frente_disponivel["avenida"] is not None
            else np.zeros((H, W), dtype=bool)
        )
        praca = (
            np.asarray(frente_disponivel["praca"], dtype=bool)
            if "praca" in frente_disponivel and frente_disponivel["praca"] is not None
            else np.zeros((H, W), dtype=bool)
        )
        ocupado = (
            np.asarray(frente_disponivel["ocupado_predio"], dtype=bool)
            if "ocupado_predio" in frente_disponivel and frente_disponivel["ocupado_predio"] is not None
            else ((~espaco_livre) & (~rua) & (~praca))
        )
        c_xy = frente_disponivel.get("c_grid_xy")
        if c_xy is not None:
            c_grid_x, c_grid_y = int(c_xy[0]), int(c_xy[1])
        else:
            c_grid_x = int(frente_disponivel.get("c_grid", W // 2))
            c_grid_y = int(frente_disponivel.get("c_grid", H // 2))
        return {
            "rua": rua,
            "avenida": avenida,
            "praca": praca,
            "ocupado_predio": ocupado,
            "custo_mapa": frente_disponivel.get("custo_mapa"),
            "quer_avenida": bool(frente_disponivel.get("quer_avenida", False)),
            "w_av": float(frente_disponivel.get("w_av", W_AV)),
            "c_grid_x": c_grid_x,
            "c_grid_y": c_grid_y,
            "plot_max": int(frente_disponivel.get("plot_max", max(H, W))),
            "S_rua_pad": frente_disponivel.get("S_rua_pad"),
            "S_av_pad": frente_disponivel.get("S_av_pad"),
        }

    arr = np.asarray(frente_disponivel)
    if arr.dtype == bool:
        rua = arr
        avenida = np.zeros((H, W), dtype=bool)
        praca = np.zeros((H, W), dtype=bool)
    else:
        tem_codigos_grid = bool(np.any((arr == RUA_LOCAL) | (arr == AVENIDA)))
        if tem_codigos_grid:
            avenida = arr == AVENIDA
            rua = (arr == RUA_LOCAL) | avenida
            praca = arr == PRACA_CIVICA
        else:
            rua = arr > 0
            avenida = np.zeros((H, W), dtype=bool)
            praca = np.zeros((H, W), dtype=bool)

    ocupado = (~espaco_livre) & (~rua) & (~praca)
    return {
        "rua": rua,
        "avenida": avenida,
        "praca": praca,
        "ocupado_predio": ocupado,
        "custo_mapa": None,
        "quer_avenida": False,
        "w_av": W_AV,
        "c_grid_x": W // 2,
        "c_grid_y": H // 2,
        "plot_max": max(H, W),
        "S_rua_pad": None,
        "S_av_pad": None,
    }


def resolver_construcao(
    intencao: GameSpec | dict[str, Any],
    espaco_livre: np.ndarray,
    frente_disponivel: np.ndarray | dict[str, Any],
    rng: np.random.Generator,
) -> dict[str, Any] | None:
    """
    Função pura de resolução de lote dentro do quarteirão (estilo Tetris / Strip Subdivision):
    - Testa pegadas permitidas da ideal `(fp_w, fp_d)` até a mínima `(min_fp_w, min_fp_d)`,
      incluindo rotação de 90° quando válido.
    - Jamais ultrapassa o teto de porte do jogo nem encolhe abaixo do piso mínimo.
    - Alinha jogos pequenos (`F0`–`F2`) na frente da quadra como fileiras (rowhouses) com
      `gap=0`, preenchendo `adjacent_left` e `adjacent_right` no referencial local da fachada.
    """
    livre = np.asarray(espaco_livre, dtype=bool)
    if livre.ndim != 2 or livre.size == 0 or not np.any(livre):
        return None

    H, W = livre.shape
    meta = _extrair_intencao_campos(intencao)
    ctx = _extrair_contexto_frente(livre, frente_disponivel)

    fp_w, fp_d = meta["fp_w"], meta["fp_d"]
    min_w, min_d = meta["min_fp_w"], meta["min_fp_d"]
    tier_id = meta["tier_id"]
    b_class = meta["building_class"]
    eh_pequeno = tier_id in _SMALL_ROW_TIERS

    rua: np.ndarray = ctx["rua"]
    avenida: np.ndarray = ctx["avenida"]
    praca: np.ndarray = ctx["praca"]
    ocupado_predio: np.ndarray = ctx["ocupado_predio"]
    custo_mapa: np.ndarray | None = ctx["custo_mapa"]
    quer_av = bool(ctx["quer_avenida"]) or meta["marco"] or (fp_w * fp_d >= 6)
    w_av_efetivo = float(ctx["w_av"])
    c_grid_x = int(ctx["c_grid_x"])
    c_grid_y = int(ctx["c_grid_y"])
    plot_max = int(ctx["plot_max"])

    S_livre = integral(livre)
    S_rua_pad = ctx["S_rua_pad"] if ctx["S_rua_pad"] is not None else integral(np.pad(rua, 1))
    S_av_pad = (
        ctx["S_av_pad"]
        if ctx["S_av_pad"] is not None
        else (integral(np.pad(avenida, 1)) if quer_av else None)
    )
    S_ocup_pad = integral(np.pad(ocupado_predio, 1))

    tamanhos = _gerar_tamanhos_permitidos(fp_w, fp_d, min_w, min_d)

    for fw, fd in tamanhos:
        eh_original = fw == fp_w and fd == fp_d
        if eh_pequeno:
            gaps_tentar = [0]
        else:
            gap_ini = meta["gap"] if eh_original else min(1, meta["gap"], GAP_LIMITE)
            gaps_tentar = list(range(gap_ini, -1, -1))

        if fw == fd:
            grupos_orientacao = [[(fw, fd, "any", min_contato_frente(fw), False)]]
        else:
            primario = [
                (fw, fd, "ns", min_contato_frente(fw), False),
                (fd, fw, "ew", min_contato_frente(fw), True),
            ]
            grupos_orientacao = [primario]
            if b_class != "rowhouse":
                secundario_90 = [
                    (fd, fw, "ns", min_contato_frente(fd), True),
                    (fw, fd, "ew", min_contato_frente(fd), False),
                ]
                grupos_orientacao.append(secundario_90)

        for gap in gaps_tentar:
            for orientacoes in grupos_orientacao:
                melhor_cand: tuple[float, int, int, int, int, int, int, int, int, int, bool, bool, bool] | None = None

                for gw, gh, eixo, min_c, rot90 in orientacoes:
                    if eh_pequeno:
                        gap_x, gap_y = 0, 0
                    else:
                        gap_x = min(gap, 1) if gw == 1 and gh > 1 else gap
                        gap_y = min(gap, 1) if gh == 1 and gw > 1 else gap

                    pw = gw + gap_x
                    ph = gh + gap_y
                    if pw > plot_max or ph > plot_max or pw > W or ph > H:
                        continue

                    cl = _cabe_rect_por_integral(S_livre, H, W, pw, ph)
                    if cl.size == 0:
                        continue
                    fr = _face_por_integral_pad(S_rua_pad, H, W, pw, ph, eixo)
                    mask = cl & (fr >= min_c)
                    ys, xs = np.nonzero(mask)
                    if ys.size == 0:
                        continue

                    cy = ys + ph // 2
                    cx = xs + pw // 2
                    score = (
                        custo_mapa[cy, cx].astype(np.float64).copy()
                        if custo_mapa is not None
                        else np.zeros(ys.size, dtype=np.float64)
                    )
                    score += W_RUIDO * rng.random(ys.size)

                    if quer_av and S_av_pad is not None:
                        fa = _face_por_integral_pad(S_av_pad, H, W, pw, ph, eixo)
                        score -= w_av_efetivo * (fa[ys, xs] >= min_c).astype(np.float64)

                    # Bônus Tetris (canto/parede preservando sobra retangular limpa) e Strip F0–F2
                    eixo_lat = "ew" if eixo == "ns" else ("ns" if eixo == "ew" else "any")
                    lat_ocup = _face_por_integral_pad(S_ocup_pad, H, W, pw, ph, eixo_lat)[ys, xs]
                    if eh_pequeno:
                        score -= 0.48 * np.minimum(lat_ocup, 2).astype(np.float64)
                        if eixo != "any":
                            fr_perp = _face_por_integral_pad(S_rua_pad, H, W, pw, ph, eixo_lat)[ys, xs]
                            score -= 0.14 * (fr_perp >= 1).astype(np.float64)
                    else:
                        score -= 0.18 * (lat_ocup >= 1).astype(np.float64)
                        if eixo != "any":
                            fr_perp = _face_por_integral_pad(S_rua_pad, H, W, pw, ph, eixo_lat)[ys, xs]
                            score -= 0.22 * (fr_perp >= 1).astype(np.float64)

                    top_k = min(20, int(ys.size))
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
                        opcoes: list[tuple[int, int, int, int, int, int, int, bool, bool]] = []
                        for oy in range(max_oy + 1):
                            for ox in range(max_ox + 1):
                                bx, by = tx + ox, ty + oy
                                valido, av_f, max_f, tot_f, facing = avaliar_frente_e_facing_rect(
                                    rua,
                                    avenida,
                                    praca,
                                    bx,
                                    by,
                                    gw,
                                    gh,
                                    min_c,
                                    c_grid_x,
                                    eixo,
                                    c_grid_y=c_grid_y,
                                )
                                if not valido:
                                    continue
                                adj_l, adj_r = _detectar_adjacencia_lateral(
                                    ocupado_predio, bx, by, gw, gh, facing
                                )
                                adj_bonus = (int(adj_l) + int(adj_r)) if eh_pequeno else 0
                                opcoes.append(
                                    (
                                        adj_bonus,
                                        av_f if quer_av else 0,
                                        max_f,
                                        tot_f,
                                        ox,
                                        oy,
                                        facing,
                                        adj_l,
                                        adj_r,
                                    )
                                )
                        if not opcoes:
                            continue
                        melhor_chave = max((o[0], o[1], o[2], o[3]) for o in opcoes)
                        empatados = [
                            (o[4], o[5], o[6], o[7], o[8])
                            for o in opcoes
                            if (o[0], o[1], o[2], o[3]) == melhor_chave
                        ]
                        ox_esc, oy_esc, facing_esc, adj_l_esc, adj_r_esc = empatados[
                            int(rng.integers(len(empatados)))
                        ]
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
                            rot90,
                            adj_l_esc,
                            adj_r_esc,
                        )
                        break

                if melhor_cand is not None:
                    (
                        _,
                        tx,
                        ty,
                        pw,
                        ph,
                        bx,
                        by,
                        gw,
                        gh,
                        facing_esc,
                        rot90_esc,
                        adj_l_esc,
                        adj_r_esc,
                    ) = melhor_cand
                    return {
                        "x": int(bx),
                        "y": int(by),
                        "width": int(gw),
                        "depth": int(gh),
                        "footprint": int(max(gw, gh)),
                        "facing": int(facing_esc),
                        "reserved_x": int(tx),
                        "reserved_y": int(ty),
                        "reserved_w": int(pw),
                        "reserved_h": int(ph),
                        "gap": 0 if eh_pequeno else int(gap),
                        "rotated_90": bool(rot90_esc),
                        "adjacent_left": bool(adj_l_esc),
                        "adjacent_right": bool(adj_r_esc),
                        "tier_id": tier_id,
                        "building_class": b_class,
                    }

    return None


# ---------------------------------------------------------------------------
# OBJETOS `Quadra` + ALOCAÇÃO BLOCK-FIRST EM 2 FASES
# ---------------------------------------------------------------------------


def _construir_quadras(
    geo: Geo,
    grid: np.ndarray,
    livre: np.ndarray,
    avenida: np.ndarray,
    setores: dict[District, tuple[float, float]],
    ocupado_predio: np.ndarray | None = None,
    use_block_zoning: bool = True,
) -> tuple[list[Quadra], np.ndarray, np.ndarray, np.ndarray]:
    """
    Extrai objetos `Quadra` a partir das componentes conexas de `livre & (grid == TERRENO)`,
    retornando `(quadras, block_id, cell_primary, cell_secondary)`.
    """
    G = geo.G
    block_id = np.full((G, G), -1, dtype=np.int32)
    cell_primary = np.full((G, G), -1, dtype=np.int8)
    cell_secondary = np.full((G, G), -1, dtype=np.int8)

    setor_info = [
        (_DISTRICT_TO_IDX[d], (setores[d][0] + setores[d][1]) * 0.5, (setores[d][1] - setores[d][0]) * 0.5)
        for d in DISTRICTS
    ]
    componentes = extrair_componentes(livre & (grid == TERRENO))
    quadras: list[Quadra] = []

    for qid, comp in enumerate(componentes):
        area = len(comp)
        if area == 0:
            continue
        ys = [p[0] for p in comp]
        xs = [p[1] for p in comp]
        y0, y1 = min(ys), max(ys)
        x0, x1 = min(xs), max(xs)
        ym = sum(ys) / area
        xm = sum(xs) / area
        dx, dy = xm - geo.c, ym - geo.c
        ang = math.atan2(dy, dx)

        dists = sorted(
            (max(abs(float(dif_angular(ang, meio))) - meia, 0.0), d_idx)
            for d_idx, meio, meia in setor_info
        )
        primary_idx = dists[0][1]
        secondary_idx = dists[1][1] if (len(dists) > 1 and dists[1][0] <= 0.28) else -1

        is_macro_split = use_block_zoning and area >= 90
        for py, px in comp:
            block_id[py, px] = qid
            if is_macro_split:
                ang_cel = float(geo.ANG[py, px])
                d_cel = sorted(
                    (max(abs(float(dif_angular(ang_cel, meio))) - meia, 0.0), d_idx)
                    for d_idx, meio, meia in setor_info
                )
                cell_primary[py, px] = d_cel[0][1]
                cell_secondary[py, px] = d_cel[1][1] if (len(d_cel) > 1 and d_cel[1][0] <= 0.28) else -1
            else:
                cell_primary[py, px] = primary_idx
                cell_secondary[py, px] = secondary_idx

        av_slice = avenida[max(0, y0 - 1) : min(G, y1 + 2), max(0, x0 - 1) : min(G, x1 + 2)]
        touches_av = bool(np.any(av_slice))

        cy_i = min(G - 1, max(0, int(round(ym))))
        cx_i = min(G - 1, max(0, int(round(xm))))
        rn2 = float(geo.RN[cy_i, cx_i] ** 2)

        b_cnt = 0
        if ocupado_predio is not None:
            by0, by1 = max(0, y0 - 1), min(G, y1 + 2)
            bx0, bx1 = max(0, x0 - 1), min(G, x1 + 2)
            if np.any(ocupado_predio[by0:by1, bx0:bx1]):
                b_cnt = 1

        quadras.append(
            Quadra(
                id=qid,
                x0=x0,
                y0=y0,
                x1=x1,
                y1=y1,
                free_count=area,
                primary_idx=primary_idx,
                secondary_idx=secondary_idx,
                touches_avenue=touches_av,
                cx=xm,
                cy=ym,
                rn2=rn2,
                ang=ang,
                building_count=b_cnt,
                small_count=0,
                is_macro_split=is_macro_split,
            )
        )

    return quadras, block_id, cell_primary, cell_secondary


def _custo_radial_policentrico(
    cx: np.ndarray | float,
    cy: np.ndarray | float,
    rn2_vals: np.ndarray | float,
    rho: float,
    dist: District,
    hubs_distrito: dict[District, tuple[float, float]],
    raio: float,
) -> np.ndarray | float:
    if dist in hubs_distrito:
        hx, hy = hubs_distrito[dist]
        dist_hub = np.hypot(cx - hx, cy - hy) / max(raio * 0.75, 1.0)
        return 0.65 * np.abs(dist_hub - rho * 0.7) + 0.35 * np.abs(rn2_vals - rho)
    return np.abs(rn2_vals - rho)


def _custo_radial_linear(
    cx: int | np.ndarray,
    cy: int | np.ndarray,
    rn2_vals: np.ndarray | float,
    rho: float,
    eixo_norm: np.ndarray,
) -> np.ndarray | float:
    return 0.62 * np.abs(eixo_norm[cy, cx] - rho * 0.65) + 0.38 * np.abs(rn2_vals - rho)


def _ranquear_quadras_candidatas(
    quadras: list[Quadra],
    reg: GameSpec,
    eh_marco_apex: bool,
    meio: float,
    meia: float,
    dist_idx: int,
    permite_transicao: bool,
    forma: Forma,
    hubs_distrito: dict[District, tuple[float, float]],
    eixo_norm: np.ndarray,
    geo: Geo,
    w_av_efetivo: float,
    w_coes_efetivo: float,
    use_block_zoning: bool,
) -> list[Quadra]:
    """Filtra e ordena rapidamente apenas os quarteirões onde `reg` pode caber."""
    min_s = min(reg.min_fp_w, reg.min_fp_d)
    max_s = max(reg.min_fp_w, reg.min_fp_d)
    min_area = reg.min_fp_w * reg.min_fp_d
    eh_pequeno = reg.tier_id in _SMALL_ROW_TIERS
    quer_av = reg.marco or (reg.fp_w * reg.fp_d >= 6) or reg.fp >= 3

    candidatas: list[tuple[float, Quadra]] = []
    for q in quadras:
        if q.free_count < min_area:
            continue
        bw = q.x1 - q.x0 + 1
        bh = q.y1 - q.y0 + 1
        if max(bw, bh) < max_s or min(bw, bh) < min_s:
            continue

        if eh_marco_apex:
            custo_r = q.rn2
            fora = 0.0
        else:
            if forma.morfologia == "policentrica":
                custo_r = float(_custo_radial_policentrico(q.cx, q.cy, q.rn2, reg.rho, reg.distrito, hubs_distrito, geo.raio))
            elif forma.morfologia == "eixo_linear":
                cy_i = min(geo.G - 1, max(0, int(round(q.cy))))
                cx_i = min(geo.G - 1, max(0, int(round(q.cx))))
                custo_r = float(_custo_radial_linear(cx_i, cy_i, q.rn2, reg.rho, eixo_norm))
            else:
                custo_r = abs(q.rn2 - reg.rho)

            fora_ang = max(abs(float(dif_angular(q.ang, meio))) - meia, 0.0)
            if use_block_zoning:
                if q.is_macro_split:
                    fora = 0.0 if (q.primary_idx == dist_idx or q.secondary_idx == dist_idx) else fora_ang * 0.5
                elif q.primary_idx == dist_idx:
                    fora = 0.0
                elif permite_transicao and q.secondary_idx == dist_idx:
                    fora = 0.05
                else:
                    fora = 0.45 + fora_ang
            else:
                fora = fora_ang

        bonus_av = w_av_efetivo if (quer_av and q.touches_avenue) else 0.0
        bonus_coes = w_coes_efetivo * min(q.building_count, 4) / 4.0
        bonus_fileira = (0.38 if q.small_count > 0 and q.primary_idx == dist_idx else 0.0) if eh_pequeno else 0.0
        score = W_Q * custo_r + (0.0 if eh_marco_apex else W_ANG) * fora - bonus_av - bonus_coes - bonus_fileira
        candidatas.append((score, q))

    candidatas.sort(key=lambda t: t[0])
    return [q for _, q in candidatas]


def _alocar_grupo_em_quadras(
    grupo: list[GameSpec],
    quadras: list[Quadra],
    block_id: np.ndarray,
    cell_primary: np.ndarray,
    cell_secondary: np.ndarray,
    geo: Geo,
    livre: np.ndarray,
    rua: np.ndarray,
    avenida: np.ndarray,
    praca: np.ndarray,
    ocupado_predio: np.ndarray,
    viz: np.ndarray,
    setores: dict[District, tuple[float, float]],
    forma: Forma,
    hubs_distrito: dict[District, tuple[float, float]],
    eixo_norm: np.ndarray,
    RN2: np.ndarray,
    w_av_efetivo: float,
    w_coes_efetivo: float,
    use_block_zoning: bool,
    u_params: Any,
    rng: np.random.Generator,
    posicoes: list[PlacedBuilding],
    exigir_todos: bool,
) -> bool:
    """Aloca uma lista de jogos exclusivamente dentro das janelas locais dos `Quadra`s candidatos."""
    G = geo.G
    coords = np.arange(G, dtype=np.int32)
    marco_apex = max((r for r in grupo if r.marco), key=lambda r: (r.horas, r.fp_w * r.fp_d), default=None)

    for reg in grupo:
        dist = reg.distrito
        dist_idx = _DISTRICT_TO_IDX[dist]
        s0, s1 = setores[dist]
        meio, meia = (s0 + s1) / 2.0, (s1 - s0) / 2.0
        eh_marco_apex = reg is marco_apex
        quer_av = reg.marco or (reg.fp_w * reg.fp_d) >= 6 or reg.fp >= 3
        permite_transicao = (not reg.marco) and (float(rng.random()) < 0.30)
        plot_max = max(LANDMARK_PLOT_MAX if reg.marco else PLOT_MAX, reg.fp_w + GAP_LIMITE, reg.fp_d + GAP_LIMITE)
        eh_pequeno = reg.tier_id in _SMALL_ROW_TIERS

        candidatas = _ranquear_quadras_candidatas(
            quadras,
            reg,
            eh_marco_apex,
            meio,
            meia,
            dist_idx,
            permite_transicao,
            forma,
            hubs_distrito,
            eixo_norm,
            geo,
            w_av_efetivo,
            w_coes_efetivo,
            use_block_zoning,
        )

        def _tentar_no_bloco(q: Quadra, intencao_arg: GameSpec | dict[str, Any]) -> dict[str, Any] | None:
            wx0 = max(0, q.x0 - 1)
            wy0 = max(0, q.y0 - 1)
            wx1 = min(G, q.x1 + 2)
            wy1 = min(G, q.y1 + 2)

            local_livre = livre[wy0:wy1, wx0:wx1] & (block_id[wy0:wy1, wx0:wx1] == q.id)
            if not np.any(local_livre):
                q.free_count = 0
                return None

            local_rua = rua[wy0:wy1, wx0:wx1]
            local_av = avenida[wy0:wy1, wx0:wx1]
            local_praca = praca[wy0:wy1, wx0:wx1]
            local_ocup = ocupado_predio[wy0:wy1, wx0:wx1]

            # Mapa de custo local (calculado apenas para a janela do quarteirão!)
            rn2_loc = RN2[wy0:wy1, wx0:wx1]
            viz_loc = viz[wy0:wy1, wx0:wx1]
            if eh_marco_apex:
                custo_r_loc = rn2_loc
                fora_loc = np.zeros_like(rn2_loc)
            else:
                if forma.morfologia == "policentrica":
                    gx_loc, gy_loc = np.meshgrid(coords[wx0:wx1], coords[wy0:wy1])
                    custo_r_loc = _custo_radial_policentrico(
                        gx_loc, gy_loc, rn2_loc, reg.rho, dist, hubs_distrito, geo.raio
                    )
                elif forma.morfologia == "eixo_linear":
                    gx_loc, gy_loc = np.meshgrid(coords[wx0:wx1], coords[wy0:wy1])
                    custo_r_loc = _custo_radial_linear(gx_loc, gy_loc, rn2_loc, reg.rho, eixo_norm)
                else:
                    custo_r_loc = np.abs(rn2_loc - reg.rho)

                fora_ang_loc = np.maximum(np.abs(dif_angular(geo.ANG[wy0:wy1, wx0:wx1], meio)) - meia, 0.0)
                if use_block_zoning:
                    bp_loc = cell_primary[wy0:wy1, wx0:wx1]
                    bs_loc = cell_secondary[wy0:wy1, wx0:wx1]
                    mesmo = bp_loc == dist_idx
                    if permite_transicao:
                        na_front = bs_loc == dist_idx
                        fora_loc = np.where(mesmo, 0.0, np.where(na_front, 0.05, 0.45 + fora_ang_loc))
                    else:
                        fora_loc = np.where(mesmo, 0.0, 0.45 + fora_ang_loc)
                else:
                    fora_loc = fora_ang_loc

            custo_loc = (
                W_Q * custo_r_loc
                + (0.0 if eh_marco_apex else W_ANG) * fora_loc
                - w_coes_efetivo * np.minimum(viz_loc, 6.0) / 6.0
            ).astype(np.float32)

            frente_ctx = {
                "rua": local_rua,
                "avenida": local_av,
                "praca": local_praca,
                "ocupado_predio": local_ocup,
                "custo_mapa": custo_loc,
                "quer_avenida": quer_av,
                "w_av": w_av_efetivo,
                "c_grid_xy": (geo.c - wx0, geo.c - wy0),
                "plot_max": plot_max,
            }
            res_loc = resolver_construcao(intencao_arg, local_livre, frente_ctx, rng)
            if res_loc is not None:
                res_loc["x"] += wx0
                res_loc["y"] += wy0
                res_loc["reserved_x"] += wx0
                res_loc["reserved_y"] += wy0
            return res_loc

        alocado = None
        quadra_escolhida: Quadra | None = None

        # Passe 1: tenta a pegada IDEAL nas quadras candidatas (evita encolhimento prematuro)
        tem_folga_fallback = (reg.min_fp_w < reg.fp_w) or (reg.min_fp_d < reg.fp_d)
        if tem_folga_fallback:
            intencao_ideal = {
                "fp_w": reg.fp_w,
                "fp_d": reg.fp_d,
                "min_fp_w": reg.fp_w,
                "min_fp_d": reg.fp_d,
                "tier_id": reg.tier_id,
                "building_class": reg.building_class,
                "gap": reg.gap,
                "marco": reg.marco,
            }
            ideal_min_s = min(reg.fp_w, reg.fp_d)
            ideal_max_s = max(reg.fp_w, reg.fp_d)
            ideal_area = reg.fp_w * reg.fp_d
            for q in candidatas:
                if q.free_count < ideal_area:
                    continue
                bw = q.x1 - q.x0 + 1
                bh = q.y1 - q.y0 + 1
                if max(bw, bh) < ideal_max_s or min(bw, bh) < ideal_min_s:
                    continue
                res = _tentar_no_bloco(q, intencao_ideal)
                if res is not None:
                    alocado = res
                    quadra_escolhida = q
                    break

        # Passe 2: fallback completo (ideal -> min) se nenhuma quadra comportou o tamanho ideal
        if alocado is None:
            for q in candidatas:
                res = _tentar_no_bloco(q, reg)
                if res is not None:
                    alocado = res
                    quadra_escolhida = q
                    break

        if alocado is None or quadra_escolhida is None:
            if exigir_todos:
                return False
            continue

        bx, by = int(alocado["x"]), int(alocado["y"])
        gw, gh = int(alocado["width"]), int(alocado["depth"])
        tx, ty = int(alocado["reserved_x"]), int(alocado["reserved_y"])
        pw, ph = int(alocado["reserved_w"]), int(alocado["reserved_h"])
        facing_esc = int(alocado["facing"])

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
                adjacent_left=bool(alocado["adjacent_left"]),
                adjacent_right=bool(alocado["adjacent_right"]),
            )
        )
        livre_slice = livre[ty : ty + ph, tx : tx + pw]
        sub_qid = block_id[ty : ty + ph, tx : tx + pw] == quadra_escolhida.id
        removidas = int(np.count_nonzero(livre_slice & sub_qid))
        livre_slice &= ~sub_qid
        ocupado_predio[by : by + gh, bx : bx + gw] = True
        viz[max(0, ty - 5) : ty + ph + 5, max(0, tx - 5) : tx + pw + 5] += 1.0

        quadra_escolhida.free_count = max(0, quadra_escolhida.free_count - max(removidas, pw * ph))
        quadra_escolhida.building_count += 1
        if eh_pequeno:
            quadra_escolhida.small_count += 1

    return True


def _converter_miolos_sem_acesso(
    geo: Geo,
    grid: np.ndarray,
    ocupado_predio: np.ndarray,
    forma: Forma,
) -> None:
    """
    Converte miolos de TERRENO desocupados sem contato 4-conexo com vias (`RUA_LOCAL | AVENIDA`)
    em `PRACA_CIVICA` (no núcleo de morfologias compatíveis) ou `PARQUE` (Vanegas / Yang Fig. 4).
    """
    G = geo.G
    rua = (grid == RUA_LOCAL) | (grid == AVENIDA)
    terreno_livre = (grid == TERRENO) & (~ocupado_predio)
    permite_praca = MORPHOLOGY_PROFILES[forma.morfologia].empty_block_plaza_center

    for comp in extrair_componentes(terreno_livre):
        if len(comp) < 2:
            continue
        tem_rua = False
        for y, x in comp:
            if (
                (y > 0 and rua[y - 1, x])
                or (y + 1 < G and rua[y + 1, x])
                or (x > 0 and rua[y, x - 1])
                or (x + 1 < G and rua[y, x + 1])
            ):
                tem_rua = True
                break
        if tem_rua:
            continue
        ym = sum(p[0] for p in comp) / len(comp) - geo.c
        xm = sum(p[1] for p in comp) / len(comp) - geo.c
        rn = math.hypot(xm, ym) / max(geo.borda_em(math.atan2(ym, xm)), 1e-6)
        codigo = PRACA_CIVICA if (rn < 0.30 and permite_praca) else PARQUE
        for y, x in comp:
            grid[y, x] = codigo


def _reservar_backlog_em_quadras_vazias(
    geo: Geo,
    grid: np.ndarray,
    ocupado_predio: np.ndarray,
    n_backlog_celulas: int,
    ang_backlog: float,
) -> bool:
    """Reserva backlog apenas em quadras que ainda não receberam nenhum prédio."""
    if n_backlog_celulas <= 0:
        return True
    quadras = extrair_quadras_terreno(grid)
    mascara_bloq: list[tuple[int, int]] = []
    for comp in quadras:
        if any(ocupado_predio[y, x] for y, x in comp):
            mascara_bloq.extend(comp)
    for y, x in mascara_bloq:
        grid[y, x] = -1
    ok = reservar_backlog(geo, grid, n_backlog_celulas, ang_backlog)
    for y, x in mascara_bloq:
        if grid[y, x] == -1:
            grid[y, x] = TERRENO
    return ok


def alocar_predios(
    geo: Geo,
    grid: np.ndarray,
    registros: list[GameSpec],
    setores: dict[District, tuple[float, float]],
    forma: Forma,
    rng: np.random.Generator,
    exigir_todos: bool = True,
    orla_mask: np.ndarray | None = None,
    subdividir_sobras: bool = True,
    gerar_parques_pos_macro: bool = True,
    n_backlog_celulas: int = 0,
    ang_backlog: float = 0.0,
) -> list[PlacedBuilding] | None:
    """
    Aloca lotes v2.0 (Block-First Top-Down):
      - Fase 2: aloca marcos e macro-lotes (`F5`–`F8`) nas macro-quadras arteriais.
      - Fase 3: subdivide sobras livres com `RUA_LOCAL`, gera parques e backlog em quadras vazias.
      - Fase 4: aloca lotes médios/pequenos (`F4` -> `F0`) com encaixe Tetris e fileiras `F0`–`F2`.
      - Fase 5: consolida `adjacent_left`/`adjacent_right` e converte miolos sem rua em parque/praça.
    """
    G = geo.G
    livre = grid == TERRENO
    avenida = grid == AVENIDA
    rua = (grid == RUA_LOCAL) | avenida
    praca = grid == PRACA_CIVICA
    ocupado_predio = np.zeros((G, G), dtype=bool)
    orla_eff = orla_mask if orla_mask is not None else (grid == ORLA)

    profile = MORPHOLOGY_PROFILES[forma.morfologia]
    use_block_zoning = bool(profile.block_zoning)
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
    u_params = interpolar_parametros_urbanidade(forma.urbanidade)

    def chave_ordem(r: GameSpec) -> tuple[bool, int, int, int, float]:
        return (
            not r.marco,
            -_TIER_PRIORITY.get(r.tier_id, 1),
            -(r.fp_w * r.fp_d),
            -r.fp,
            -r.horas,
        )

    macro_regs = sorted((r for r in registros if r.marco or r.tier_id in _MACRO_TIERS), key=chave_ordem)
    micro_regs = sorted((r for r in registros if not (r.marco or r.tier_id in _MACRO_TIERS)), key=chave_ordem)
    posicoes: list[PlacedBuilding] = []

    # --- Fase 2: Marcos e Macro-Lotes (F5–F8) ---
    if macro_regs:
        quadras_m, bid_m, cp_m, cs_m = _construir_quadras(
            geo, grid, livre, avenida, setores, ocupado_predio=ocupado_predio, use_block_zoning=use_block_zoning
        )
        ok_macro = _alocar_grupo_em_quadras(
            macro_regs,
            quadras_m,
            bid_m,
            cp_m,
            cs_m,
            geo,
            livre,
            rua,
            avenida,
            praca,
            ocupado_predio,
            viz,
            setores,
            forma,
            hubs_distrito,
            eixo_norm,
            RN2,
            w_av_efetivo,
            w_coes_efetivo,
            use_block_zoning,
            u_params,
            rng,
            posicoes,
            exigir_todos,
        )
        if not ok_macro:
            return None

    # --- Fase 3: Subdivisão Adaptativa das Sobras + Parques + Backlog ---
    if subdividir_sobras:
        subdividir_sobras_em_ruas_locais(geo, grid, livre, orla_eff, forma, rng)
        livre &= grid == TERRENO

        if gerar_parques_pos_macro:
            quadras_livres = [
                q for q in extrair_quadras_terreno(grid) if not any(ocupado_predio[y, x] for y, x in q)
            ]
            gerar_parques(geo, grid, quadras_livres, forma, rng)
            livre &= grid == TERRENO

        if n_backlog_celulas > 0:
            if not _reservar_backlog_em_quadras_vazias(geo, grid, ocupado_predio, n_backlog_celulas, ang_backlog):
                return None
            livre &= grid == TERRENO

        avenida = grid == AVENIDA
        rua = (grid == RUA_LOCAL) | avenida
        praca = grid == PRACA_CIVICA

    # --- Fase 4: Preenchimento Médio e Micro (F4 -> F3 -> F2 -> F1 -> F0) ---
    if micro_regs:
        quadras_f, bid_f, cp_f, cs_f = _construir_quadras(
            geo, grid, livre, avenida, setores, ocupado_predio=ocupado_predio, use_block_zoning=use_block_zoning
        )
        ok_micro = _alocar_grupo_em_quadras(
            micro_regs,
            quadras_f,
            bid_f,
            cp_f,
            cs_f,
            geo,
            livre,
            rua,
            avenida,
            praca,
            ocupado_predio,
            viz,
            setores,
            forma,
            hubs_distrito,
            eixo_norm,
            RN2,
            w_av_efetivo,
            w_coes_efetivo,
            use_block_zoning,
            u_params,
            rng,
            posicoes,
            exigir_todos,
        )
        if not ok_micro:
            return None

    # --- Fase 5: Pós-processamento ---
    _atualizar_adjacencias_laterais(posicoes, G, G)
    _converter_miolos_sem_acesso(geo, grid, ocupado_predio, forma)
    converter_quadras_vazias(geo, grid, posicoes, forma)
    return posicoes
