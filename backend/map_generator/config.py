"""Constantes, tipos, perfis morfológicos, portes de cidade e dataclasses de domínio."""

from dataclasses import dataclass
import math
from pathlib import Path
from typing import Any, Literal

import numpy as np

from urbanista_net import District

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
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

CityScale = Literal["vila", "germinada", "pequena", "media", "grande"]

CITY_SCALE_LABELS: dict[CityScale, str] = {
    "vila": "Vila",
    "germinada": "Cidade Germinada",
    "pequena": "Cidade Pequena",
    "media": "Cidade Média",
    "grande": "Cidade Grande",
}

BuildingClass = Literal["house", "rowhouse", "compound", "palace", "midrise", "tower"]

MAX_TENTATIVAS = 12
CRESCIMENTO_POR_TENTATIVA = 1.075
MARCO_BONUS_ALTURA = 0.14

GAP_BASE = 0.25
GAP_MAX = 1.65
GAP_LIMITE = 2
PLOT_MAX = 5 + GAP_LIMITE
LANDMARK_PLOT_MAX = 14 + GAP_LIMITE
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
    """Classifica o tempo jogado (em minutos) em uma das faixas de tempo."""
    horas = max(0.0, float(minutos)) / 60.0
    for faixa in FAIXAS_TEMPO:
        if faixa["min_h"] <= horas < faixa["max_h"]:
            return faixa
    return FAIXAS_TEMPO[-1]


def classificar_porte_cidade(total_jogados: int) -> CityScale:
    """Classifica o rótulo de porte urbano conforme a quantidade de jogos jogados."""
    n = max(0, int(total_jogados))
    if n < 30:
        return "vila"
    if n < 100:
        return "germinada"
    if n < 500:
        return "pequena"
    if n < 1000:
        return "media"
    return "grande"


def calcular_indice_urbanidade(total_jogados: int, horas_lista: list[float]) -> float:
    """
    Calcula o índice contínuo de urbanidade u ∈ [0, 1] baseado em log(jogos_jogados)
    com modulação suave pela intensidade total de horas (sem degraus entre faixas).
    """
    n = max(1, int(total_jogados))
    log_min = math.log10(10.0)
    log_max = math.log10(1200.0)
    u_count = float(np.clip((math.log10(max(10.0, float(n))) - log_min) / (log_max - log_min), 0.0, 1.0))

    horas_totais = sum(max(0.0, float(h)) for h in horas_lista)
    h_intensity = float(np.clip((math.log10(max(20.0, horas_totais)) - 1.3) / 3.2, 0.0, 1.0))

    return float(np.clip(0.86 * u_count + 0.14 * h_intensity, 0.0, 1.0))


@dataclass(frozen=True)
class UrbanityParams:
    """Parâmetros urbanos contínuos interpolados a partir do índice u ∈ [0, 1]."""

    u: float
    use_avenues: bool
    rank_height_mult: float
    height_mult: float
    max_height_cap: float
    vertical_prob: float
    min_radius: float
    skyline_strength: float


def interpolar_parametros_urbanidade(u: float) -> UrbanityParams:
    """Interpola suavemente todos os parâmetros urbanos sem saltos entre 99 e 100 jogos."""
    uc = float(np.clip(u, 0.0, 1.0))
    use_avenues = uc >= 0.27
    rank_height_mult = float(np.clip((uc - 0.22) / 0.68, 0.0, 1.0))
    height_mult = 0.46 + (1.0 - 0.46) * (uc ** 0.85)
    max_height_cap = 5.2 + (uc ** 2.2) * 34.0 if uc < 0.92 else 999.0
    vertical_prob = float(np.clip((uc - 0.28) / 0.58, 0.0, 0.85))
    min_radius = round(11.5 + (22.0 - 11.5) * uc, 1)
    skyline_strength = float(np.clip((uc - 0.34) / 0.46, 0.0, 1.0))

    return UrbanityParams(
        u=uc,
        use_avenues=use_avenues,
        rank_height_mult=rank_height_mult,
        height_mult=height_mult,
        max_height_cap=max_height_cap,
        vertical_prob=vertical_prob,
        min_radius=min_radius,
        skyline_strength=skyline_strength,
    )


@dataclass(frozen=True)
class CityScaleProfile:
    """Calibra escala horizontal vs vertical, vias e teto de altura por porte de cidade."""

    scale: CityScale
    label: str
    use_avenues: bool
    rank_height_mult: float
    height_mult: float
    max_height_cap: float
    min_radius: float


CITY_SCALE_PROFILES: dict[CityScale, CityScaleProfile] = {
    "vila": CityScaleProfile(
        scale="vila",
        label="Vila",
        use_avenues=False,
        rank_height_mult=0.0,
        height_mult=0.45,
        max_height_cap=5.4,
        min_radius=13.5,
    ),
    "germinada": CityScaleProfile(
        scale="germinada",
        label="Cidade Germinada",
        use_avenues=True,
        rank_height_mult=0.18,
        height_mult=0.60,
        max_height_cap=9.2,
        min_radius=15.5,
    ),
    "pequena": CityScaleProfile(
        scale="pequena",
        label="Cidade Pequena",
        use_avenues=True,
        rank_height_mult=0.55,
        height_mult=0.80,
        max_height_cap=16.5,
        min_radius=18.0,
    ),
    "media": CityScaleProfile(
        scale="media",
        label="Cidade Média",
        use_avenues=True,
        rank_height_mult=0.85,
        height_mult=0.94,
        max_height_cap=30.0,
        min_radius=20.0,
    ),
    "grande": CityScaleProfile(
        scale="grande",
        label="Cidade Grande",
        use_avenues=True,
        rank_height_mult=1.0,
        height_mult=1.0,
        max_height_cap=999.0,
        min_radius=22.0,
    ),
}


@dataclass(frozen=True)
class MorphologyProfile:
    """Parâmetros comportamentais centralizados por morfologia urbana."""

    gap_factor: float = 1.0
    allow_fp_jitter: bool = True
    park_area_factor: float = 0.085
    empty_block_plaza_center: bool = False
    w_av_mult: float = 1.0
    w_coes_mult: float = 1.0
    rho_scale: float = 1.0
    radial_cent_override: float | None = None
    block_zoning: bool = True


MORPHOLOGY_PROFILES: dict[Morphology, MorphologyProfile] = {
    "grade_planejada": MorphologyProfile(
        gap_factor=0.55,
        allow_fp_jitter=False,
        park_area_factor=0.065,
        empty_block_plaza_center=True,
        w_av_mult=1.35,
        block_zoning=True,
    ),
    "radial_central": MorphologyProfile(
        gap_factor=0.75,
        allow_fp_jitter=True,
        park_area_factor=0.085,
        empty_block_plaza_center=True,
        rho_scale=0.78,
        radial_cent_override=0.88,
        block_zoning=False,
    ),
    "policentrica": MorphologyProfile(block_zoning=True),
    "organica_sinuosa": MorphologyProfile(
        park_area_factor=0.11,
        w_coes_mult=1.35,
        block_zoning=True,
    ),
    "eixo_linear": MorphologyProfile(block_zoning=True),
}


@dataclass
class Forma:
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
    urbanidade: float = 0.5


@dataclass
class PracaRect:
    x0: int
    x1: int
    y0: int
    y1: int
    largura_anel: int
    distrito: District | None = None


@dataclass
class Geo:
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
    pracas: list[PracaRect]

    def borda_em(self, ang: float) -> float:
        return float(np.interp(ang, self.ang_tab, self.r_tab, period=2.0 * np.pi))


@dataclass
class GameSpec:
    jogo: dict[str, Any]
    horas: float
    distrito: District
    conf: float
    fp: int
    gap: int
    altura: float
    marco: bool
    rho: float = 0.5
    fp_w: int = 1
    fp_d: int = 1
    building_class: BuildingClass = "house"


@dataclass
class PlacedBuilding:
    spec: GameSpec
    x: int
    y: int
    footprint: int
    facing: int
    w: int = 1
    d: int = 1
    altura: float = 0.0
