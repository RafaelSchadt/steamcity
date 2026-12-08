"""
SteamCity — gerador de mapa (v4: morfologia urbana e malha viária guiadas por DNA).

Pipeline:
  1. DnaNet classifica cada jogo em R^8 (distritos).
  2. UrbanistaNet gera o Urban Blueprint (28 parâmetros).
  3. O perfil de DNA + Blueprint escolhe e modula diretamente 5 morfologias urbanas:
       - grade_planejada  : ilha retangular/superelipse, blocos quadrados regulares e eixo monumental
       - radial_central   : ilha circular centralizada, grande praça central, cruz cardeal e anéis concêntricos
       - policentrica     : ilha lobada com múltiplos subcentros distritais conectados por anel arterial
       - organica_sinuosa : costa recortada com enseadas, avenidas escalonadas em L/T, BSP e parques
       - eixo_linear      : península alongada com grande boulevard longitudinal e transversais costeiras
  4. Códigos do grid exportado:
       0 = AGUA
       1 = TERRENO (quadra / calçada edificável)
       2 = RUA_LOCAL (via local de 1 célula)
       3 = AVENIDA (via arterial de 2 células)
       4 = PRACA_CIVICA (praça pavimentada / esplanada)
       5 = PARQUE (parque arborizado / canteiro verde)
       6 = BACKLOG (jogos nunca jogados)
       7 = ORLA (borda costeira / calçadão marítimo)
"""

from collections import deque
from dataclasses import dataclass
import math
from pathlib import Path
from typing import Any, Literal

import numpy as np
import pandas as pd

from urbanista_net import (
    DISTRICTS,
    DISPLAY_NAMES,
    District,
    UrbanOutput,
    montar_urban_input_do_db,
    prever_blueprint,
    seed_from_player,
)

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
GAMES_TAGS_CSV = DATA_DIR / "games_tags.csv"

AGUA = 0
TERRENO = 1
RUA_LOCAL = 2
AVENIDA = 3
PRACA_CIVICA = 4
PARQUE = 5
BACKLOG = 6
ORLA = 7
CODIGO_BACKLOG = BACKLOG

Morphology = Literal[
    "grade_planejada",
    "radial_central",
    "policentrica",
    "organica_sinuosa",
    "eixo_linear",
]

MORPHOLOGY_LABELS: dict[Morphology, str] = {
    "grade_planejada": "Metrópole Planejada",
    "radial_central": "Anéis Concêntricos",
    "policentrica": "Federação Policêntrica",
    "organica_sinuosa": "Orgânica Sinuosa",
    "eixo_linear": "Península Linear",
}

MAX_TENTATIVAS = 12
CRESCIMENTO_POR_TENTATIVA = 1.075
MARCO_BONUS_ALTURA = 0.14

GAP_BASE = 0.25
GAP_MAX = 1.65
GAP_LIMITE = 2
PLOT_MAX = 5 + GAP_LIMITE
RAIO_MINIMO = 18.0

W_Q, W_ANG, W_COES, W_RUIDO, W_AV = 1.05, 2.55, 0.20, 0.05, 0.34

MAPA_R8_PARA_DISTRITO: dict[int, District] = {
    0: "acao",
    1: "rpg",
    2: "estrategia",
    3: "aventura",
    4: "simulacao",
    5: "esportes_corrida",
    6: "terror_sobrevivencia",
    7: "indie_casual",
}

FAIXAS_TEMPO = [
    {"id": 1, "nome": "Vitrine / Sem Uso", "min_h": 0.0, "max_h": 0.5, "lote": 1},
    {"id": 2, "nome": "Curiosidade", "min_h": 0.5, "max_h": 2.0, "lote": 1},
    {"id": 3, "nome": "Teste Rápido", "min_h": 2.0, "max_h": 5.0, "lote": 2},
    {"id": 4, "nome": "Experimentação", "min_h": 5.0, "max_h": 15.0, "lote": 2},
    {"id": 5, "nome": "Sessão Sólida", "min_h": 15.0, "max_h": 40.0, "lote": 3},
    {"id": 6, "nome": "Campanha Regular", "min_h": 40.0, "max_h": 100.0, "lote": 3},
    {"id": 7, "nome": "Foco Moderado", "min_h": 100.0, "max_h": 250.0, "lote": 4},
    {"id": 8, "nome": "Alta Dedicação", "min_h": 250.0, "max_h": 600.0, "lote": 4},
    {"id": 9, "nome": "Veterano", "min_h": 600.0, "max_h": 1000.0, "lote": 5},
    {"id": 10, "nome": "Obsessão / Main", "min_h": 1000.0, "max_h": float("inf"), "lote": 5},
]


def classificar_faixa(minutos: float) -> dict[str, Any]:
    horas = max(0.0, float(minutos)) / 60.0
    for faixa in FAIXAS_TEMPO:
        if faixa["min_h"] <= horas < faixa["max_h"]:
            return faixa
    return FAIXAS_TEMPO[-1]


# --------------------------------------------------------------------------- #
# Inferência (DnaNet)
# --------------------------------------------------------------------------- #
def _carregar_tags_csv_local() -> dict[int, dict[str, float]]:
    if not GAMES_TAGS_CSV.exists():
        return {}
    df = pd.read_csv(GAMES_TAGS_CSV)
    if df.empty or "tag" not in df.columns:
        return {}
    df = df[df["tag"].notna() & (df["tag"].astype(str).str.strip() != "")].copy()
    df["tag_norm"] = df["tag"].astype(str).str.strip().str.lower()
    df["votes"] = pd.to_numeric(df["votes"], errors="coerce").fillna(0)
    df = df[df["votes"] > 0]
    df = df.sort_values(["appid", "votes"], ascending=[True, False]).groupby("appid").head(20)
    df["peso_log"] = np.log1p(df["votes"])

    mapa: dict[int, dict[str, float]] = {}
    for appid, grupo in df.groupby("appid"):
        mapa[int(appid)] = dict(zip(grupo["tag_norm"], grupo["peso_log"]))
    return mapa


def _inferir_probs_r8(jogos_db: list[dict[str, Any]]) -> np.ndarray:
    import torch
    from predict_player_dna import carregar_modelo as carregar_dna_net, carregar_tags_csv, montar_vetor_jogo

    modelo_dna, vocab_dna = carregar_dna_net()
    try:
        tags_csv = carregar_tags_csv()
    except Exception:
        tags_csv = _carregar_tags_csv_local()

    vetores = []
    for g in jogos_db:
        appid = int(g["appid"])
        tags_jogo = tags_csv.get(appid)
        if not tags_jogo and g.get("tags"):
            tags_jogo = {
                str(k).strip().lower(): float(np.log1p(v))
                for k, v in g["tags"].items()
                if float(v) > 0.0
            }
        vetores.append(montar_vetor_jogo(tags_jogo or {}, g.get("genres") or [], vocab_dna))

    X_dna = torch.tensor(np.stack(vetores))
    with torch.no_grad():
        return torch.softmax(modelo_dna(X_dna), dim=-1).numpy()


# --------------------------------------------------------------------------- #
# Lote e altura
# --------------------------------------------------------------------------- #
def _footprint_por_horas(horas: float, rank_idx: int, total_jogos: int) -> int:
    h = max(0.0, float(horas))
    if h >= 500.0 or (rank_idx == 0 and h >= 150.0):
        return 5
    if h >= 180.0 or (rank_idx < 3 and h >= 80.0):
        return 4
    if h >= 50.0 or rank_idx < max(6, int(total_jogos * 0.12)):
        return 3
    if h >= 10.0 or rank_idx < max(15, int(total_jogos * 0.35)):
        return 2
    return 1


def _altura_procedural(horas: float, rank_idx: int, footprint: int) -> float:
    h = max(0.0, float(horas))
    destaque_topo = (h / 120.0) ** 1.25
    bonus_rank = max(0.0, (12 - rank_idx) * 0.45) if rank_idx < 12 else 0.0
    return 1.4 + math.log1p(h) * 2.2 + destaque_topo + bonus_rank + (footprint - 1) * 1.4


def _min_contato_frente(f: int) -> int:
    if f <= 3:
        return f
    return f - 1


def _stretch(val: float, centro: float, ganho: float) -> float:
    return float(np.clip(0.5 + 0.5 * math.tanh((float(val) - centro) * ganho), 0.0, 1.0))


def _entropia_distribuicao(pesos: list[float]) -> float:
    arr = np.maximum(0.0, np.array(pesos, dtype=np.float64))
    s = float(arr.sum())
    if s <= 1e-12 or len(arr) <= 1:
        return 0.0
    p = arr / s
    m = p > 1e-12
    return float(np.clip(-np.sum(p[m] * np.log(p[m])) / math.log(len(arr)), 0.0, 1.0))


# --------------------------------------------------------------------------- #
# Morfologia da cidade e geometria da ilha
# --------------------------------------------------------------------------- #
@dataclass
class _Forma:
    morfologia: Morphology
    ordem: float
    centralizacao: float
    organicidade: float
    naturalidade: float
    e: float
    phi: float
    p: float
    k: float
    dom_ang: float
    dom_frac: float
    ang_desloc: float
    policentros: list[tuple[District, float]]
    eixo_horizontal: bool
    lado_quadra: int


@dataclass
class _PracaRect:
    x0: int
    x1: int
    y0: int
    y1: int
    largura_anel: int
    distrito: District | None = None


@dataclass
class _Geo:
    raio: float
    G: int
    c: int
    DX: np.ndarray
    DY: np.ndarray
    DIST: np.ndarray
    ANG: np.ndarray
    BORDA: np.ndarray
    RN: np.ndarray
    terra: np.ndarray
    ang_tab: np.ndarray
    r_tab: np.ndarray
    pracas: list[_PracaRect]

    def borda_em(self, ang: float) -> float:
        return float(np.interp(ang, self.ang_tab, self.r_tab, period=2.0 * np.pi))


def _dif_angular(a: np.ndarray | float, b: float) -> np.ndarray | float:
    return (a - b + np.pi) % (2.0 * np.pi) - np.pi


def _definir_forma(
    bp: UrbanOutput,
    genre_pct: dict[District, float],
    top20_weights: dict[District, float],
    setores: dict[District, tuple[float, float]],
    total_jogos: int,
    rng: np.random.Generator,
) -> _Forma:
    g = {d: float(genre_pct.get(d, 0.0)) for d in DISTRICTS}
    t20 = {d: float(top20_weights.get(d, g[d])) for d in DISTRICTS}

    # Amplifica o contraste em torno das medianas empíricas da UrbanistaNet
    org_eff = _stretch(bp.dna_organicidade, 0.51, 4.4)
    mod_eff = _stretch(bp.dna_modernidade, 0.51, 4.6)
    mon_eff = _stretch(bp.dna_monumentalidade, 0.31, 4.0)
    nat_eff = _stretch(bp.dna_naturalidade, 0.54, 4.0)

    entropia = _entropia_distribuicao(list(g.values()))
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

    s_planejada = 1.44 * g_plan + 0.59 * mod_eff + 0.28 * (1.0 - org_eff) - 0.06 * ecletico
    s_radial = 0.86 * foco + 0.58 * mon_eff + 0.54 * g_core - 0.28 * ecletico
    s_organica = 1.26 * g_org + 0.62 * org_eff + 0.34 * nat_eff - 0.30 * mod_eff
    s_policentrica = (
        (1.10 * ecletico + 0.59 * entropia - 0.52 * foco + 0.19 * (1.0 - mon_eff))
        if total_jogos >= 40
        else -1.0
    )
    s_linear = 1.60 * g_lin + 0.76 * bimodal + 0.34 * (g["acao"] + g["esportes_corrida"]) + 0.10 * (1.0 - centralizacao)

    scores: dict[Morphology, float] = {
        "grade_planejada": s_planejada,
        "radial_central": s_radial,
        "policentrica": s_policentrica,
        "organica_sinuosa": s_organica,
        "eixo_linear": s_linear,
    }
    morfologia: Morphology = max(scores, key=lambda k: scores[k])

    d_dom = max(DISTRICTS, key=lambda d: g[d])
    dom_ang = (setores[d_dom][0] + setores[d_dom][1]) / 2.0

    mais_fortes = sorted(DISTRICTS, key=lambda d: -(0.6 * g[d] + 0.4 * (setores[d][1] - setores[d][0])))[:3]
    policentros = [(d, (setores[d][0] + setores[d][1]) / 2.0) for d in mais_fortes]

    eixo_horizontal = bool(abs(math.cos(dom_ang)) >= abs(math.sin(dom_ang)))
    ang_desloc = float(rng.uniform(-math.pi, math.pi))

    if morfologia == "grade_planejada":
        p = 3.5 + 1.3 * ordem
        e = 1.06 + 0.16 * ordem
        phi = 0.0 if eixo_horizontal else (math.pi / 2.0)
        dom_frac = 0.04 * foco
        lado_quadra = 6 if float(bp.visual_densidade_predial) >= 0.55 else 7
    elif morfologia == "radial_central":
        p = 2.08 + 0.25 * ordem
        e = 1.0 + 0.06 * (1.0 - centralizacao)
        phi = 0.0
        dom_frac = 0.0
        lado_quadra = 6
    elif morfologia == "policentrica":
        p = 2.15 + 0.35 * ordem
        e = 1.08 + 0.14 * org_eff
        phi = float(rng.uniform(0.0, math.pi))
        dom_frac = 0.06 * foco
        lado_quadra = 6 if total_jogos < 260 else 7
    elif morfologia == "eixo_linear":
        p = 2.55 + 0.55 * ordem
        e = 1.62 + 0.28 * float(np.clip(bimodal + g_lin, 0.0, 1.0))
        phi = 0.0 if eixo_horizontal else (math.pi / 2.0)
        dom_frac = 0.08 * foco
        lado_quadra = 6
    else:  # organica_sinuosa
        p = 2.0
        e = 1.16 + 0.32 * org_eff
        phi = float(rng.uniform(0.0, math.pi))
        dom_frac = 0.16 * foco
        lado_quadra = 6 if float(bp.visual_densidade_predial) >= 0.6 else 7

    area_unit = 4.0 * math.gamma(1.0 + 1.0 / p) ** 2 / math.gamma(1.0 + 2.0 / p)
    k = math.sqrt(math.pi / area_unit)

    return _Forma(
        morfologia=morfologia,
        ordem=ordem,
        centralizacao=centralizacao,
        organicidade=org_eff,
        naturalidade=nat_eff,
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
    )


def _limpar_mascara_terra(terra: np.ndarray) -> np.ndarray:
    """Mantém apenas a maior ilha conexa, fecha furos internos de água e remove dentes de 1 célula."""
    G = terra.shape[0]
    out = terra.copy()
    out[0, :] = out[-1, :] = out[:, 0] = out[:, -1] = False

    # 1. Maior componente conexa de terra (4-vizinhos)
    vis = np.zeros((G, G), dtype=bool)
    maior: list[tuple[int, int]] = []
    ys, xs = np.nonzero(out)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if vis[y0, x0]:
            continue
        fila = deque([(y0, x0)])
        vis[y0, x0] = True
        comp: list[tuple[int, int]] = []
        while fila:
            y, x = fila.popleft()
            comp.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < G and 0 <= nx < G and out[ny, nx] and not vis[ny, nx]:
                    vis[ny, nx] = True
                    fila.append((ny, nx))
        if len(comp) > len(maior):
            maior = comp

    out[:] = False
    for y, x in maior:
        out[y, x] = True

    # 2. Fecha lagos internos (qualquer água não alcançável pelas bordas do grid vira terra)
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

    # 3. Suaviza espigões de 1 pixel (célula de terra com <= 1 vizinho cardeal de terra)
    for _ in range(2):
        out_i = out.astype(np.int8)
        viz_t = (
            np.pad(out_i[1:, :], ((0, 1), (0, 0)))
            + np.pad(out_i[:-1, :], ((1, 0), (0, 0)))
            + np.pad(out_i[:, 1:], ((0, 0), (0, 1)))
            + np.pad(out_i[:, :-1], ((0, 0), (1, 0)))
        )
        out &= viz_t >= 2

    return out


def _criar_geo(raio: float, forma: _Forma, fases: np.ndarray) -> _Geo:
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

    if forma.morfologia == "grade_planejada":
        mod_costa = 0.018 * (1.0 - 0.7 * forma.ordem) * np.sin(4.0 * th + fases[0])
    elif forma.morfologia == "radial_central":
        mod_costa = 0.022 * np.cos(4.0 * th) + 0.015 * forma.organicidade * np.sin(3.0 * th + fases[1])
    elif forma.morfologia == "policentrica":
        lobos = np.zeros_like(th)
        for _, ang_p in forma.policentros:
            lobos += np.exp(-0.5 * (_dif_angular(ANG, ang_p) / 0.58) ** 2)
        lobos = lobos - np.mean(lobos)
        mod_costa = 0.11 * lobos + 0.04 * forma.organicidade * np.sin(5.0 * th + fases[2])
    elif forma.morfologia == "eixo_linear":
        mod_costa = 0.055 * forma.organicidade * np.sin(3.0 * th + fases[0]) + 0.03 * np.cos(2.0 * th + fases[3])
    else:  # organica_sinuosa
        amp = 0.08 + 0.09 * forma.organicidade
        mod_costa = (
            amp * np.sin(2.0 * th + fases[0]) * np.cos(3.0 * th + fases[1])
            + 0.055 * forma.organicidade * np.sin(5.0 * th + fases[2])
            + 0.03 * np.cos(4.0 * th + fases[4])
        )

    rho = (np.abs(u / max(a, 1.0)) ** forma.p + np.abs(v / max(b, 1.0)) ** forma.p) ** (1.0 / forma.p)
    terra = _limpar_mascara_terra(rho <= (1.0 + mod_costa))

    ang_tab = np.linspace(-np.pi, np.pi, 1440, endpoint=False)
    rr = np.arange(0.0, G * 0.78, 0.25)
    px = np.rint(c + np.cos(ang_tab)[:, None] * rr[None, :]).astype(np.int64)
    py = np.rint(c + np.sin(ang_tab)[:, None] * rr[None, :]).astype(np.int64)
    dentro = (px >= 0) & (px < G) & (py >= 0) & (py < G)
    val = np.zeros(px.shape, dtype=bool)
    val[dentro] = terra[py[dentro], px[dentro]]
    # Último raio em terra ao longo de cada ângulo para evitar falso zero em enseadas côncavas
    idx_ult = val.shape[1] - 1 - np.argmax(val[:, ::-1], axis=1)
    sem_terra = ~ np.any(val, axis=1)
    r_tab = rr[idx_ult]
    r_tab[sem_terra] = 1.0

    BORDA = np.interp(ANG, ang_tab, r_tab, period=2.0 * np.pi)
    RN = DIST / np.maximum(BORDA, 1e-6)

    def borda_em(ang: float) -> float:
        return float(np.interp(ang, ang_tab, r_tab, period=2.0 * np.pi))

    # Margem interna segura (pelo menos 4 células dentro da terra)
    terra_segura = terra.copy()
    for _ in range(4):
        terra_segura &= (
            np.pad(terra_segura[1:, :], ((0, 1), (0, 0)))
            & np.pad(terra_segura[:-1, :], ((1, 0), (0, 0)))
            & np.pad(terra_segura[:, 1:], ((0, 0), (0, 1)))
            & np.pad(terra_segura[:, :-1], ((0, 0), (1, 0)))
        )

    def criar_praca(cx: int, cy: int, hr: int, anel: int, dist: District | None = None) -> _PracaRect | None:
        # Ajusta centro para célula segura mais próxima se necessário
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
        return _PracaRect(x0, x1, y0, y1, anel, dist)

    pracas: list[_PracaRect] = []
    if forma.morfologia == "radial_central":
        if raio < 22.0:
            hr = 2
        elif raio < 30.0:
            hr = 3
        else:
            hr = int(np.clip(round(2.4 + forma.centralizacao * 1.8 + 0.025 * raio), 3, 5))
        pr = criar_praca(c, c, hr, 2)
        if pr:
            pracas.append(pr)
    elif forma.morfologia == "grade_planejada":
        hr = int(np.clip(round(2.2 + forma.centralizacao * 1.8 + 0.02 * raio), 2, 4))
        pr = criar_praca(c, c, hr, 2)
        if pr:
            pracas.append(pr)
    elif forma.morfologia == "policentrica":
        hr = int(np.clip(round(1.8 + forma.centralizacao * 1.3 + 0.018 * raio), 2, 3))
        for dist_d, ang_p in forma.policentros:
            d = 0.40 * borda_em(ang_p)
            cx = int(round(c + d * math.cos(ang_p)))
            cy = int(round(c + d * math.sin(ang_p)))
            pr = criar_praca(cx, cy, hr, 2, dist_d)
            if pr:
                pracas.append(pr)
    elif forma.morfologia == "eixo_linear":
        hr = int(np.clip(round(2.0 + forma.centralizacao * 1.4), 2, 3))
        pr0 = criar_praca(c, c, hr, 2)
        if pr0:
            pracas.append(pr0)
        span = 0.42 * (borda_em(0.0) if forma.eixo_horizontal else borda_em(math.pi / 2.0))
        if span >= 14.0:
            for sgn in (-1, 1):
                cx = int(round(c + (sgn * span if forma.eixo_horizontal else 0.0)))
                cy = int(round(c + (0.0 if forma.eixo_horizontal else sgn * span)))
                pr_s = criar_praca(cx, cy, 2, 1)
                if pr_s:
                    pracas.append(pr_s)
    else:  # organica_sinuosa
        hr = int(np.clip(round(2.0 + forma.centralizacao * 1.5), 2, 3))
        d = 0.24 * borda_em(forma.ang_desloc)
        cx = int(round(c + d * math.cos(forma.ang_desloc)))
        cy = int(round(c + d * math.sin(forma.ang_desloc)))
        pr = criar_praca(cx, cy, hr, 2)
        if pr:
            pracas.append(pr)

    return _Geo(raio, G, c, DX, DY, DIST, ANG, BORDA, RN, terra, ang_tab, r_tab, pracas)


# --------------------------------------------------------------------------- #
# Geradores específicos de malha viária por morfologia
# --------------------------------------------------------------------------- #
def _mascara_orla(terra: np.ndarray) -> np.ndarray:
    """Faixa costeira de 1 célula em toda borda terra-água (8-conexa à água)."""
    agua = ~terra
    encosta_agua = np.zeros_like(terra)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy == 0 and dx == 0:
                continue
            src_y = slice(max(0, -dy), terra.shape[0] - max(0, dy))
            src_x = slice(max(0, -dx), terra.shape[1] - max(0, dx))
            dst_y = slice(max(0, dy), terra.shape[0] - max(0, -dy))
            dst_x = slice(max(0, dx), terra.shape[1] - max(0, -dx))
            encosta_agua[dst_y, dst_x] |= agua[src_y, src_x]
    return terra & encosta_agua


def _dividir_intervalo(inicio: int, fim: int, b_min: int, b_max: int, rng: np.random.Generator) -> list[int]:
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
    geo: _Geo,
    forma: _Forma,
    avenida: np.ndarray,
    via_local: np.ndarray,
    canteiro_verde: np.ndarray,
) -> None:
    """Blocos quadrados estritos L×L com avenidas arteriais a cada 2 blocos e boulevard monumental."""
    G, c = geo.G, geo.c
    L = forma.lado_quadra  # 6 ou 7 células -> blocos quadrados perfeitos

    # Eixo monumental central alinhado ao maior eixo da ilha
    if geo.pracas:
        pr = geo.pracas[0]
        ax_esq, ax_dir = pr.x0 - 2, pr.x1 + 1
        ay_top, ay_bot = pr.y0 - 2, pr.y1 + 1
    else:
        ax_esq, ax_dir = c - 2, c + 1
        ay_top, ay_bot = c - 2, c + 1

    def expandir_grade(av_neg: int, av_pos: int, eh_x: bool) -> None:
        # Avança para + (direita/baixo): avenida [p, p+1] -> bloco L -> rua 1 -> bloco L -> avenida 2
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

        # Avança para - (esquerda/cima): avenida [p, p+1] -> bloco L -> rua 1 -> bloco L -> avenida 2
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

    # Canteiro boulevard verde ao longo do eixo principal fora da praça central
    if forma.eixo_horizontal and ay_bot - (ay_top + 2) >= 2:
        ym0, ym1 = ay_top + 2, ay_bot - 1
        if ym1 - ym0 + 1 <= 4:
            canteiro_verde[ym0 : ym1 + 1, :] = True
    elif (not forma.eixo_horizontal) and ax_dir - (ax_esq + 2) >= 2:
        xm0, xm1 = ax_esq + 2, ax_dir - 1
        if xm1 - xm0 + 1 <= 4:
            canteiro_verde[:, xm0 : xm1 + 1] = True


def _malha_radial_central(
    geo: _Geo,
    forma: _Forma,
    avenida: np.ndarray,
    via_local: np.ndarray,
) -> None:
    """Anéis concêntricos de avenidas + cruz cardeal monumental + raios secundários externos."""
    G, c = geo.G, geo.c
    if geo.pracas:
        pr = geo.pracas[0]
        r0 = max((pr.x1 - pr.x0 + 1) // 2, (pr.y1 - pr.y0 + 1) // 2) + 2
    else:
        r0 = 4

    # 1. Cruz cardeal monumental (2 células de largura cravadas no centro)
    avenida[:, c - 1 : c + 1] = True
    avenida[c - 1 : c + 1, :] = True

    # 2. Anéis concêntricos: alternando rua local intermediária e avenida arterial dupla
    passo_sub = 5 if geo.raio < 24.0 else forma.lado_quadra
    aneis_av: list[int] = [r0]
    todos_aneis: list[int] = [r0]
    r_cur = r0
    while r_cur < G // 2 - 3:
        # Rua anelar intermediária de 1 célula
        r_mid = r_cur + 1 + passo_sub
        if r_mid < G // 2 - 2:
            x0, x1 = max(2, c - r_mid), min(G - 3, c + r_mid - 1)
            y0, y1 = max(2, c - r_mid), min(G - 3, c + r_mid - 1)
            via_local[y0, x0 : x1 + 1] = True
            via_local[y1, x0 : x1 + 1] = True
            via_local[y0 : y1 + 1, x0] = True
            via_local[y0 : y1 + 1, x1] = True
            todos_aneis.append(r_mid)

        # Próximo anel arterial de 2 células
        r_av = r_mid + 1 + passo_sub
        if r_av >= G // 2 - 2:
            break
        ax0, ax1 = max(2, c - r_av - 1), min(G - 4, c + r_av - 1)
        ay0, ay1 = max(2, c - r_av - 1), min(G - 4, c + r_av - 1)
        avenida[ay0 : ay0 + 2, ax0 : ax1 + 2] = True
        avenida[ay1 : ay1 + 2, ax0 : ax1 + 2] = True
        avenida[ay0 : ay1 + 2, ax0 : ax0 + 2] = True
        avenida[ay0 : ay1 + 2, ax1 : ax1 + 2] = True
        aneis_av.append(r_av + 1)
        todos_aneis.append(r_av + 1)
        r_cur = r_av + 1

    # 3. Raios secundários ortogonais (T-junctions nascendo nos anéis para subdividir quadrantes)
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
    geo: _Geo,
    forma: _Forma,
    avenida: np.ndarray,
    via_local: np.ndarray,
    rng: np.random.Generator,
) -> None:
    """Conecta múltiplos subcentros distritais por anel/corredores arteriais e sub-malhas defasadas."""
    G, c = geo.G, geo.c
    centros = [((pr.x0 + pr.x1) // 2, (pr.y0 + pr.y1) // 2) for pr in geo.pracas]
    if not centros:
        centros = [(c, c)]

    # 1. Conecta cada par consecutivo de subcentros com corredor arterial em L de 2 células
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

    # 2. Avenidas coletoras espaçadas ancoradas nos subcentros
    passo_av = 15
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
            if not filtrados or v - filtrados[-1] >= 11:
                filtrados.append(v)
        return filtrados

    av_xs = completar_eixos(eixos_x)
    av_ys = completar_eixos(eixos_y)
    for ax in av_xs:
        avenida[:, ax : ax + 2] = True
    for ay in av_ys:
        avenida[ay : ay + 2, :] = True

    # 3. Cada macro-setor tem sub-grade própria defasada (T-junctions limpos nas avenidas)
    b_min, b_max = 5, 7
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
    geo: _Geo,
    forma: _Forma,
    avenida: np.ndarray,
    via_local: np.ndarray,
    canteiro_verde: np.ndarray,
    rng: np.random.Generator,
) -> None:
    """Grande espinha dorsal longitudinal (boulevard duplo) + transversais costa a costa."""
    G, c = geo.G, geo.c
    passo_transv = 14
    b_min, b_max = 5, 7

    if forma.eixo_horizontal:
        # Boulevard longitudinal duplo (2 avenidas flanqueando faixa central de 2 células)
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
    geo: _Geo,
    forma: _Forma,
    avenida: np.ndarray,
    via_local: np.ndarray,
    rng: np.random.Generator,
) -> None:
    """Avenidas escalonadas (desviam em L/T sem cruzar reto a ilha toda) + quadras BSP orgânicas."""
    G, c = geo.G, geo.c
    anc_x = (geo.pracas[0].x0 + geo.pracas[0].x1) // 2 if geo.pracas else c
    anc_y = (geo.pracas[0].y0 + geo.pracas[0].y1) // 2 if geo.pracas else c

    passo_base = 16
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

    # Avenidas horizontais contínuas por trechos, mas avenidas verticais desviam (jog) entre faixas Y!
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
            _subdividir_bsp(x0, x1, y0, y1, 5, 8, max(0.45, forma.organicidade), rng, via_local)


# --------------------------------------------------------------------------- #
# Limpeza costeira, conectividade viária e extração real de quadras
# --------------------------------------------------------------------------- #
def _podar_pontas_costeiras(grid: np.ndarray, orla_mask: np.ndarray) -> None:
    """Remove tocos de rua local (1 cél.) e avenida (2 cél.) sem saída perto da orla."""
    G = grid.shape[0]
    perto_orla = orla_mask.copy()
    for _ in range(6):
        perto_orla |= (
            np.pad(perto_orla[1:, :], ((0, 1), (0, 0)))
            | np.pad(perto_orla[:-1, :], ((1, 0), (0, 0)))
            | np.pad(perto_orla[:, 1:], ((0, 0), (0, 1)))
            | np.pad(perto_orla[:, :-1], ((0, 0), (1, 0)))
        )

    def eh_via(y: int, x: int) -> bool:
        return 0 <= y < G and 0 <= x < G and int(grid[y, x]) in (RUA_LOCAL, AVENIDA, PRACA_CIVICA)

    for _ in range(8):
        mudou = False
        if int(np.count_nonzero((grid == RUA_LOCAL) | (grid == AVENIDA))) <= 45:
            break

        ys, xs = np.nonzero(perto_orla & ((grid == RUA_LOCAL) | (grid == AVENIDA)))
        # 1. Pontas de 1 célula (grau <= 1)
        for y, x in zip(ys.tolist(), xs.tolist()):
            if int(grid[y, x]) not in (RUA_LOCAL, AVENIDA):
                continue
            grau = int(eh_via(y - 1, x)) + int(eh_via(y + 1, x)) + int(eh_via(y, x - 1)) + int(eh_via(y, x + 1))
            if grau <= 1:
                grid[y, x] = TERRENO
                mudou = True

        # 2. Pontas duplas de avenida vertical: par horizontal (y, x) e (y, x+1)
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

        # 3. Pontas duplas de avenida horizontal: par vertical (y, x) e (y+1, x)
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


def _manter_maior_componente_viaria(grid: np.ndarray) -> None:
    G = grid.shape[0]
    rua = (grid == RUA_LOCAL) | (grid == AVENIDA)
    visitado = np.zeros((G, G), dtype=bool)
    componentes: list[list[tuple[int, int]]] = []

    ys, xs = np.nonzero(rua)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if visitado[y0, x0]:
            continue
        fila = deque([(y0, x0)])
        visitado[y0, x0] = True
        comp: list[tuple[int, int]] = []
        while fila:
            y, x = fila.popleft()
            comp.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < G and 0 <= nx < G and rua[ny, nx] and not visitado[ny, nx]:
                    visitado[ny, nx] = True
                    fila.append((ny, nx))
        componentes.append(comp)

    if len(componentes) <= 1:
        return

    maior = max(componentes, key=len)
    for comp in componentes:
        if comp is maior:
            continue
        for y, x in comp:
            grid[y, x] = TERRENO


def _extrair_quadras_terreno(grid: np.ndarray) -> list[list[tuple[int, int]]]:
    """Extrai as quadras reais (componentes 4-conexas de TERRENO) após traçar vias, praças e orla."""
    G = grid.shape[0]
    ter = grid == TERRENO
    vis = np.zeros((G, G), dtype=bool)
    quadras: list[list[tuple[int, int]]] = []

    ys, xs = np.nonzero(ter)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if vis[y0, x0]:
            continue
        fila = deque([(y0, x0)])
        vis[y0, x0] = True
        comp: list[tuple[int, int]] = []
        while fila:
            y, x = fila.popleft()
            comp.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < G and 0 <= nx < G and ter[ny, nx] and not vis[ny, nx]:
                    vis[ny, nx] = True
                    fila.append((ny, nx))
        quadras.append(comp)
    return quadras


def _tracar_malha_urbana(
    geo: _Geo,
    grid: np.ndarray,
    orla_mask: np.ndarray,
    forma: _Forma,
    rng: np.random.Generator,
) -> None:
    G = geo.G
    interior = (grid == TERRENO) & (~orla_mask)

    avenida = np.zeros((G, G), dtype=bool)
    via_local = np.zeros((G, G), dtype=bool)
    canteiro_verde = np.zeros((G, G), dtype=bool)

    if forma.morfologia == "grade_planejada":
        _malha_grade_planejada(geo, forma, avenida, via_local, canteiro_verde)
    elif forma.morfologia == "radial_central":
        _malha_radial_central(geo, forma, avenida, via_local)
    elif forma.morfologia == "policentrica":
        _malha_policentrica(geo, forma, avenida, via_local, rng)
    elif forma.morfologia == "eixo_linear":
        _malha_eixo_linear(geo, forma, avenida, via_local, canteiro_verde, rng)
    else:
        _malha_organica_sinuosa(geo, forma, avenida, via_local, rng)

    # Envolve cada praça cívica com seu anel viário limpo
    praca_mask = np.zeros((G, G), dtype=bool)
    for pr in geo.pracas:
        praca_mask[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = True
        avenida[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = False
        via_local[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = False
        canteiro_verde[pr.y0 : pr.y1 + 1, pr.x0 : pr.x1 + 1] = False

        w_anel = pr.largura_anel
        rx0 = max(1, pr.x0 - w_anel)
        rx1 = min(G - 2, pr.x1 + w_anel)
        ry0 = max(1, pr.y0 - w_anel)
        ry1 = min(G - 2, pr.y1 + w_anel)

        buf = 2
        via_local[max(1, ry0 - buf) : min(G - 1, ry1 + buf + 1), max(1, rx0 - buf) : rx0] = False
        via_local[max(1, ry0 - buf) : min(G - 1, ry1 + buf + 1), rx1 + 1 : min(G - 1, rx1 + buf + 1)] = False
        via_local[max(1, ry0 - buf) : ry0, max(1, rx0 - buf) : min(G - 1, rx1 + buf + 1)] = False
        via_local[ry1 + 1 : min(G - 1, ry1 + buf + 1), max(1, rx0 - buf) : min(G - 1, rx1 + buf + 1)] = False

        alvo = avenida if w_anel >= 2 else via_local
        alvo[ry0 : pr.y0, rx0 : rx1 + 1] = True
        alvo[pr.y1 + 1 : ry1 + 1, rx0 : rx1 + 1] = True
        alvo[ry0 : ry1 + 1, rx0 : pr.x0] = True
        alvo[ry0 : ry1 + 1, pr.x1 + 1 : rx1 + 1] = True

    canteiro_verde &= interior & (~avenida) & (~via_local) & (~praca_mask)
    grid[canteiro_verde] = PARQUE
    grid[via_local & interior & (~praca_mask) & (~avenida)] = RUA_LOCAL
    grid[avenida & interior & (~praca_mask)] = AVENIDA
    grid[praca_mask & interior] = PRACA_CIVICA

    _podar_pontas_costeiras(grid, orla_mask)
    _manter_maior_componente_viaria(grid)


def _gerar_parques(
    geo: _Geo,
    grid: np.ndarray,
    quadras: list[list[tuple[int, int]]],
    forma: _Forma,
    rng: np.random.Generator,
) -> None:
    """Converte quadras reais inteiras em parques arborizados (código 5)."""
    if forma.naturalidade <= 0.08 or not quadras:
        return

    terreno_total = sum(len(q) for q in quadras)
    fator_morf = 0.11 if forma.morfologia == "organica_sinuosa" else (0.065 if forma.morfologia == "grade_planejada" else 0.085)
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


def _reservar_backlog(
    geo: _Geo,
    grid: np.ndarray,
    n_celulas: int,
    ang_alvo: float,
) -> bool:
    """Reserva células de backlog (código 6) em quadras periféricas sem distorcer os setores do DNA."""
    if n_celulas <= 0:
        return True

    quadras = _extrair_quadras_terreno(grid)
    disp = sum(len(q) for q in quadras)
    if disp < n_celulas:
        return False

    d = 0.76 * geo.borda_em(ang_alvo)
    px = geo.c + d * math.cos(ang_alvo)
    py = geo.c + d * math.sin(ang_alvo)

    def chave_quadra(comp: list[tuple[int, int]]) -> float:
        ym = sum(p[0] for p in comp) / len(comp)
        xm = sum(p[1] for p in comp) / len(comp)
        rn = math.hypot(xm - geo.c, ym - geo.c) / max(geo.borda_em(math.atan2(ym - geo.c, xm - geo.c)), 1e-6)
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


def _converter_quadras_vazias(
    geo: _Geo,
    grid: np.ndarray,
    posicoes: list[tuple[dict[str, Any], int, int, int, int]],
    forma: _Forma,
) -> None:
    """Transforma quadras inteiras sem nenhum prédio em parques costeiros/urbanos (evitando lajes vazias)."""
    G = grid.shape[0]
    ocupado = np.zeros((G, G), dtype=bool)
    for _, x, y, f, _ in posicoes:
        ocupado[max(0, y) : min(G, y + f), max(0, x) : min(G, x + f)] = True

    for comp in _extrair_quadras_terreno(grid):
        if len(comp) < 6:
            continue
        tem_predio = any(ocupado[y, x] for y, x in comp)
        if not tem_predio:
            ym = sum(p[0] for p in comp) / len(comp) - geo.c
            xm = sum(p[1] for p in comp) / len(comp) - geo.c
            rn = math.hypot(xm, ym) / max(geo.borda_em(math.atan2(ym, xm)), 1e-6)
            codigo = (
                PRACA_CIVICA
                if (rn < 0.26 and forma.morfologia in ("grade_planejada", "radial_central"))
                else PARQUE
            )
            for y, x in comp:
                grid[y, x] = codigo


# --------------------------------------------------------------------------- #
# Mapas de candidatos e orientação frontal (facing 0=S, 1=E, 2=N, 3=W)
# --------------------------------------------------------------------------- #
def _integral(a: np.ndarray) -> np.ndarray:
    S = np.zeros((a.shape[0] + 1, a.shape[1] + 1), dtype=np.int32)
    S[1:, 1:] = a.astype(np.int32).cumsum(0).cumsum(1)
    return S


def _mapa_cabe(livre: np.ndarray, f: int) -> np.ndarray:
    G = livre.shape[0]
    n = G - f + 1
    S = _integral(livre)
    soma = S[f : f + n, f : f + n] - S[0:n, f : f + n] - S[f : f + n, 0:n] + S[0:n, 0:n]
    return soma == f * f


def _mapa_face_rua(rua: np.ndarray, f: int) -> np.ndarray:
    G = rua.shape[0]
    n = G - f + 1
    S = _integral(np.pad(rua, 1))

    def blk(dy: int, dx: int) -> np.ndarray:
        return S[dy : dy + n, dx : dx + n]

    topo = blk(1, f + 1) - blk(0, f + 1) - blk(1, 1) + blk(0, 1)
    base = blk(f + 2, f + 1) - blk(f + 1, f + 1) - blk(f + 2, 1) + blk(f + 1, 1)
    esq = blk(f + 1, 1) - blk(1, 1) - blk(f + 1, 0) + blk(1, 0)
    dir_ = blk(f + 1, f + 2) - blk(1, f + 2) - blk(f + 1, f + 1) + blk(1, f + 1)
    return np.maximum(np.maximum(topo, base), np.maximum(esq, dir_)).astype(np.int16)


def _avaliar_frente_e_facing(
    rua: np.ndarray,
    avenida: np.ndarray,
    praca: np.ndarray,
    x: int,
    y: int,
    f: int,
    min_c: int,
    c_grid: int,
) -> tuple[bool, int, int, int, int]:
    """
    Avalia o lote f×f em (x, y) e escolhe a melhor face voltada para a via.
    Retorna (valido, av_contato, max_rua_contato, tot_rua_contato, facing)
    onde facing: 0 = Sul (+Z), 1 = Leste (+X), 2 = Norte (-Z), 3 = Oeste (-X).
    """
    G = rua.shape[0]
    c_sul = int(rua[y + f, x : x + f].sum()) if y + f < G else 0
    c_les = int(rua[y : y + f, x + f].sum()) if x + f < G else 0
    c_nor = int(rua[y - 1, x : x + f].sum()) if y > 0 else 0
    c_oes = int(rua[y : y + f, x - 1].sum()) if x > 0 else 0

    contatos_rua = (c_sul, c_les, c_nor, c_oes)
    max_f = max(contatos_rua)
    if max_f < min_c:
        return False, 0, 0, 0, 0

    av_sul = int(avenida[y + f, x : x + f].sum()) if y + f < G else 0
    av_les = int(avenida[y : y + f, x + f].sum()) if x + f < G else 0
    av_nor = int(avenida[y - 1, x : x + f].sum()) if y > 0 else 0
    av_oes = int(avenida[y : y + f, x - 1].sum()) if x > 0 else 0
    contatos_av = (av_sul, av_les, av_nor, av_oes)

    # Bônus se houver praça cívica logo do outro lado da via
    pr_sul = int(praca[min(G, y + f + 1) : min(G, y + f + 4), x : x + f].sum())
    pr_les = int(praca[y : y + f, min(G, x + f + 1) : min(G, x + f + 4)].sum())
    pr_nor = int(praca[max(0, y - 3) : max(0, y), x : x + f].sum())
    pr_oes = int(praca[y : y + f, max(0, x - 3) : max(0, x)].sum())
    contatos_pr = (pr_sul, pr_les, pr_nor, pr_oes)

    # Desempate leve apontando para o centro da ilha
    dx_c = c_grid - (x + f * 0.5)
    dy_c = c_grid - (y + f * 0.5)
    vies_centro = (
        0.05 if dy_c > 0 else 0.0,
        0.05 if dx_c > 0 else 0.0,
        0.05 if dy_c < 0 else 0.0,
        0.05 if dx_c < 0 else 0.0,
    )

    melhor_facing = 0
    melhor_nota = -1.0
    for d_idx in range(4):
        if contatos_rua[d_idx] < min_c:
            continue
        nota = (
            contatos_rua[d_idx] * 1.0
            + contatos_av[d_idx] * 2.4
            + min(contatos_pr[d_idx], f) * 1.8
            + vies_centro[d_idx]
        )
        if nota > melhor_nota:
            melhor_nota = nota
            melhor_facing = d_idx

    return True, max(contatos_av), max_f, sum(contatos_rua), melhor_facing


# --------------------------------------------------------------------------- #
# Setores e importância radial
# --------------------------------------------------------------------------- #
def _calcular_setores_angulares(pesos: dict[District, float]) -> dict[District, tuple[float, float]]:
    soma = sum(pesos.values())
    angulo = -math.pi
    setores: dict[District, tuple[float, float]] = {}
    for d in DISTRICTS:
        largura = (pesos[d] / soma) * (2.0 * math.pi)
        setores[d] = (angulo, angulo + largura)
        angulo += largura
    return setores


def _atribuir_rho(
    regs: list[dict[str, Any]],
    cent: float,
    forma: _Forma,
    rng: np.random.Generator,
) -> None:
    n = len(regs)
    if n == 0:
        return
    por_horas = sorted(regs, key=lambda r: -r["horas"])

    # Em cidades radiais centralizadas, puxa os marcos e maiores jogos fortemente para o centro
    cent_ajustada = float(np.clip(0.55 * cent + 0.45 * (0.88 if forma.morfologia == "radial_central" else cent), 0.05, 0.96))
    forca = abs(cent_ajustada - 0.5) * 2.0
    chaves = []
    for i in range(n):
        p = i / max(n - 1, 1)
        p_dir = p if cent_ajustada >= 0.5 else 1.0 - p
        chaves.append((1.0 - forca) * float(rng.random()) + forca * p_dir)
    ordem = np.argsort(chaves, kind="stable")
    u = (np.arange(n) + 0.1 + 0.8 * rng.random(n)) / n
    escala_rho = 0.78 if forma.morfologia == "radial_central" else 1.0
    for pos, i in enumerate(ordem):
        por_horas[int(i)]["rho"] = float(u[pos]) * escala_rho


# --------------------------------------------------------------------------- #
# Construção da cidade (uma tentativa)
# --------------------------------------------------------------------------- #
def _construir(
    raio: float,
    registros: list[dict[str, Any]],
    setores: dict[District, tuple[float, float]],
    forma: _Forma,
    n_backlog_celulas: int,
    ang_backlog: float,
    seed: int,
) -> tuple[_Geo, np.ndarray, list[tuple[dict[str, Any], int, int, int, int]]] | None:
    rng = np.random.default_rng([seed, 17])
    fases = rng.uniform(0.0, 2.0 * math.pi, 12)

    geo = _criar_geo(raio, forma, fases)
    grid = geo.terra.astype(np.int8)  # 0=AGUA, 1=TERRENO
    orla_mask = _mascara_orla(geo.terra)
    grid[orla_mask] = ORLA

    _tracar_malha_urbana(geo, grid, orla_mask, forma, rng)

    quadras_iniciais = _extrair_quadras_terreno(grid)
    _gerar_parques(geo, grid, quadras_iniciais, forma, rng)

    if not _reservar_backlog(geo, grid, n_backlog_celulas, ang_backlog):
        return None

    G = geo.G
    livre = grid == TERRENO
    avenida = grid == AVENIDA
    rua = (grid == RUA_LOCAL) | avenida
    praca = grid == PRACA_CIVICA

    cand_livre = {p: _mapa_cabe(livre, p) for p in range(1, PLOT_MAX + 1)}
    face_rua = {p: _mapa_face_rua(rua, p) for p in range(1, PLOT_MAX + 1)}
    face_av = {p: _mapa_face_rua(avenida, p) for p in range(1, PLOT_MAX + 1)}

    RN2 = geo.RN**2
    viz = np.zeros((G, G), dtype=np.float32)

    # Mapa de subcentros distritais para cidades policêntricas
    hubs_distrito: dict[District, tuple[float, float]] = {}
    if forma.morfologia == "policentrica":
        for pr in geo.pracas:
            if pr.distrito is not None:
                hubs_distrito[pr.distrito] = ((pr.x0 + pr.x1) * 0.5, (pr.y0 + pr.y1) * 0.5)

    eixo_norm = np.abs(geo.DY if forma.eixo_horizontal else geo.DX) / max(raio, 1.0)
    w_av_efetivo = W_AV * (1.35 if forma.morfologia == "grade_planejada" else 1.0)
    w_coes_efetivo = W_COES * (1.35 if forma.morfologia == "organica_sinuosa" else 1.0)

    ordem = sorted(registros, key=lambda r: (not r["marco"], -r["fp"], -r["horas"]))
    posicoes: list[tuple[dict[str, Any], int, int, int, int]] = []

    for reg in ordem:
        dist = reg["distrito"]
        s0, s1 = setores[dist]
        meio, meia = (s0 + s1) / 2.0, (s1 - s0) / 2.0
        quer_av = reg["marco"] or reg["fp"] >= 3
        achou = None

        for f in range(reg["fp"], 0, -1):
            min_c = _min_contato_frente(f)
            for gap in range(reg["gap"] if f == reg["fp"] else min(1, GAP_LIMITE), -1, -1):
                P = f + gap
                if P > PLOT_MAX:
                    continue
                mask = cand_livre[P] & (face_rua[P] >= min_c)
                ys, xs = np.nonzero(mask)
                if ys.size == 0:
                    continue

                cy, cx = ys + P // 2, xs + P // 2
                fora = np.maximum(np.abs(_dif_angular(geo.ANG[cy, cx], meio)) - meia, 0.0)

                if forma.morfologia == "policentrica" and dist in hubs_distrito:
                    hx, hy = hubs_distrito[dist]
                    dist_hub = np.hypot(cx - hx, cy - hy) / max(raio * 0.75, 1.0)
                    custo_radial = 0.65 * np.abs(dist_hub - reg["rho"] * 0.7) + 0.35 * np.abs(RN2[cy, cx] - reg["rho"])
                elif forma.morfologia == "eixo_linear":
                    custo_radial = 0.62 * np.abs(eixo_norm[cy, cx] - reg["rho"] * 0.65) + 0.38 * np.abs(
                        RN2[cy, cx] - reg["rho"]
                    )
                else:
                    custo_radial = np.abs(RN2[cy, cx] - reg["rho"])

                score = (
                    W_Q * custo_radial
                    + W_ANG * fora
                    - w_coes_efetivo * np.minimum(viz[cy, cx], 6.0) / 6.0
                    + W_RUIDO * rng.random(ys.size)
                )
                if quer_av:
                    score -= w_av_efetivo * (face_av[P][ys, xs] >= min_c).astype(np.float64)

                top_k = min(16, int(ys.size))
                if top_k < ys.size:
                    melhores_idx = np.argpartition(score, top_k - 1)[:top_k]
                    melhores_idx = melhores_idx[np.argsort(score[melhores_idx])]
                else:
                    melhores_idx = np.argsort(score)

                for k in melhores_idx:
                    tx, ty = int(xs[k]), int(ys[k])
                    opcoes: list[tuple[int, int, int, int, int]] = []
                    for oy in range(gap + 1):
                        for ox in range(gap + 1):
                            bx, by = tx + ox, ty + oy
                            valido, av_f, max_f, tot_f, facing = _avaliar_frente_e_facing(
                                rua, avenida, praca, bx, by, f, min_c, geo.c
                            )
                            if valido:
                                opcoes.append((av_f if quer_av else 0, max_f, tot_f, oy * (gap + 1) + ox, facing))
                    if not opcoes:
                        continue
                    melhor_chave = max((o[0], o[1], o[2]) for o in opcoes)
                    empatados = [(o[3], o[4]) for o in opcoes if (o[0], o[1], o[2]) == melhor_chave]
                    escolhido, facing_esc = empatados[int(rng.integers(len(empatados)))]
                    oy, ox = divmod(escolhido, gap + 1)
                    achou = (tx, ty, P, tx + ox, ty + oy, f, facing_esc)
                    break

                if achou is not None:
                    break
            if achou is not None:
                break

        if achou is None:
            return None

        tx, ty, P, x, y, f, facing_esc = achou
        posicoes.append((reg, x, y, f, facing_esc))
        for g in range(1, PLOT_MAX + 1):
            y0, y1 = max(0, ty - g + 1), min(G - g, ty + P - 1)
            x0, x1 = max(0, tx - g + 1), min(G - g, tx + P - 1)
            if y0 <= y1 and x0 <= x1:
                cand_livre[g][y0 : y1 + 1, x0 : x1 + 1] = False
        viz[max(0, ty - 5) : ty + P + 5, max(0, tx - 5) : tx + P + 5] += 1.0

    _converter_quadras_vazias(geo, grid, posicoes, forma)
    return geo, grid, posicoes


# --------------------------------------------------------------------------- #
# API pública
# --------------------------------------------------------------------------- #
def gerar_cidade_com_urbanista(
    steam_id: str,
    persona_name: str,
    jogos_db: list[dict[str, Any]],
    usar_ruido_blueprint: bool = True,
) -> dict[str, Any]:
    minutos = [float(g.get("playtime_forever") or 0.0) for g in jogos_db]
    jogados_idx = sorted((i for i in range(len(jogos_db)) if minutos[i] > 0.0), key=lambda i: -minutos[i])
    if not jogados_idx:
        raise ValueError("A biblioteca do jogador não possui jogos com tempo registrado.")

    jogos_jogados = [jogos_db[i] for i in jogados_idx]
    n_backlog = len(jogos_db) - len(jogos_jogados)
    total = len(jogos_jogados)

    probs_r8 = _inferir_probs_r8(jogos_jogados)
    urban_input = montar_urban_input_do_db(steam_id, probs_r8, jogos_jogados)
    bp: UrbanOutput = prever_blueprint(urban_input, usar_ruido=usar_ruido_blueprint)

    seed = seed_from_player(steam_id)
    rng = np.random.default_rng(seed)

    var = float(bp.visual_variedade_arquitetonica)
    dens = float(bp.visual_densidade_predial)
    dens_marcos = float(bp.visual_densidade_marcos)

    # Limita células visuais de backlog a uma proporção saudável para não criar desertos gigantes
    n_backlog_celulas = min(n_backlog, max(32, int(round(total * 1.15)))) if n_backlog > 0 else 0

    n_marcos = int(round(dens_marcos * min(12.0, 1.0 + math.sqrt(max(total, 1)) / 3.0))) if total else 0
    registros: list[dict[str, Any]] = []

    # Primeiro calcula uma prévia dos setores para definir a morfologia (que também calibra os gaps)
    pesos_iniciais = {d: max(0.04, float(urban_input.genre_pct.get(d, 0.0))) for d in DISTRICTS}
    setores_prev = _calcular_setores_angulares(pesos_iniciais)
    forma_prev = _definir_forma(
        bp,
        urban_input.genre_pct,
        urban_input.top20_district_weights,
        setores_prev,
        total,
        np.random.default_rng([seed, 23]),
    )

    fator_gap_morf = 0.55 if forma_prev.morfologia == "grade_planejada" else (0.75 if forma_prev.morfologia == "radial_central" else 1.0)

    for rank, jogo in enumerate(jogos_jogados):
        horas = round(float(jogo.get("playtime_forever") or 0.0) / 60.0, 1)
        probs = probs_r8[rank]
        distrito: District = MAPA_R8_PARA_DISTRITO[int(np.argmax(probs))]
        marco = rank < n_marcos

        fp = _footprint_por_horas(horas, rank, total)
        if not marco and 2 <= fp <= 4 and forma_prev.morfologia != "grade_planejada" and rng.random() < 0.12 * var:
            fp += 1 if rng.random() < 0.5 else -1

        gap_medio = (
            fator_gap_morf
            * (GAP_BASE + (GAP_MAX - GAP_BASE) * (1.0 - dens))
            * float(np.clip(fp / 3.0, 0.5, 1.3))
        )
        gap = int(math.floor(gap_medio)) + (1 if rng.random() < gap_medio - math.floor(gap_medio) else 0)
        gap = min(gap, GAP_LIMITE)

        altura = _altura_procedural(horas, rank, fp)
        altura *= float(np.clip(1.0 + rng.normal(0.0, 0.09 * var), 0.82, 1.22))
        if marco:
            altura *= 1.0 + MARCO_BONUS_ALTURA * dens_marcos

        registros.append(
            {
                "jogo": jogo,
                "horas": horas,
                "distrito": distrito,
                "conf": round(float(np.max(probs)), 4),
                "fp": fp,
                "gap": gap,
                "altura": round(altura, 2),
                "marco": marco,
                "rho": 0.5,
            }
        )

    # Demanda real dos distritos (sem distorcer Terror com backlog)
    demanda: dict[District, float] = {d: 0.0 for d in DISTRICTS}
    for r in registros:
        demanda[r["distrito"]] += (r["fp"] + r["gap"]) ** 2
    soma_dem = sum(demanda.values()) or 1.0
    pesos = {
        d: max(0.04, 0.35 * float(urban_input.genre_pct.get(d, 0.0)) + 0.65 * demanda[d] / soma_dem)
        for d in DISTRICTS
    }
    setores = _calcular_setores_angulares(pesos)
    forma = _definir_forma(
        bp,
        urban_input.genre_pct,
        urban_input.top20_district_weights,
        setores,
        total,
        np.random.default_rng([seed, 23]),
    )

    for d in DISTRICTS:
        _atribuir_rho([r for r in registros if r["distrito"] == d], float(bp.centralidade[d]), forma, rng)

    # Posiciona eventual backlog na periferia do setor de menor peso
    d_menor = min(DISTRICTS, key=lambda d: pesos[d])
    ang_backlog = (setores[d_menor][0] + setores[d_menor][1]) * 0.5

    area_precisa = sum((r["fp"] + r["gap"]) ** 2 for r in registros) + n_backlog_celulas
    # Com quadras mais compactas (6..7 cél.) e avenidas bem definidas, a malha viária ocupa ~32-36%
    parcela_ruas = 0.34
    parcela_parques = 0.085 * forma.naturalidade
    fill_alvo = max(0.24, (1.0 - parcela_ruas - parcela_parques) * 0.66)
    raio_necessario = math.sqrt(area_precisa / fill_alvo / math.pi)
    raio0 = max(RAIO_MINIMO, raio_necessario)

    resultado = None
    raio = raio0
    for tentativa in range(MAX_TENTATIVAS):
        raio = round(raio0 * (CRESCIMENTO_POR_TENTATIVA**tentativa), 1)
        resultado = _construir(raio, registros, setores, forma, n_backlog_celulas, ang_backlog, seed)
        if resultado is not None:
            break
    if resultado is None:
        raise RuntimeError("Não foi possível acomodar todos os jogos na ilha.")

    geo, grid, posicoes = resultado

    predios: list[dict[str, Any]] = []
    for reg, x, y, f, facing in sorted(posicoes, key=lambda t: -t[0]["horas"]):
        jogo = reg["jogo"]
        predios.append(
            {
                "appid": int(jogo["appid"]),
                "name": str(jogo.get("name", f"App {jogo['appid']}")),
                "hours": reg["horas"],
                "district": reg["distrito"],
                "district_label": DISPLAY_NAMES[reg["distrito"]],
                "district_confidence": reg["conf"],
                "x": x,
                "y": y,
                "footprint": f,
                "height": reg["altura"],
                "facing": int(facing),
                "is_landmark": bool(reg["marco"]),
                "paleta_shift": round(float(bp.paleta_shift[reg["distrito"]]), 4),
            }
        )

    distritos_info = {
        d: {
            "label": DISPLAY_NAMES[d],
            "weight": round(float(urban_input.genre_pct[d]), 4),
            "centralidade": round(float(bp.centralidade[d]), 4),
            "paleta_shift": round(float(bp.paleta_shift[d]), 4),
            "angle_start": round(setores[d][0], 4),
            "angle_end": round(setores[d][1], 4),
        }
        for d in DISTRICTS
    }

    return {
        "steam_id": steam_id,
        "player": persona_name,
        "seed": seed,
        "morphology": forma.morfologia,
        "morphology_label": MORPHOLOGY_LABELS[forma.morfologia],
        "grid_size": geo.G,
        "radius": raio,
        "buildings_count": len(predios),
        "backlog_count": n_backlog,
        "dna": {d: round(float(urban_input.genre_pct[d]), 4) for d in DISTRICTS},
        "urban_blueprint": bp.model_dump(),
        "districts": distritos_info,
        "grid_legend": {
            "0": "agua",
            "1": "terreno",
            "2": "rua_local",
            "3": "avenida",
            "4": "praca_civica",
            "5": "parque",
            "6": "backlog",
            "7": "orla",
        },
        "grid": grid.tolist(),
        "buildings": predios,
    }
