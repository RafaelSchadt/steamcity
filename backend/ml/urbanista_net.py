from functools import lru_cache
import hashlib
import json
import sqlite3
import sys
from pathlib import Path
from typing import Literal

import numpy as np
import pandas as pd
from pydantic import BaseModel, Field
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

_BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from services import db
from ml.predict_player_dna import carregar_modelo as carregar_dna_net, carregar_tags_csv, montar_vetor_jogo
from ml.train_dna_model import GENEROS_STEAM_VALIDOS

ROOT_DIR = _BACKEND_DIR.parent
DB_PATH = ROOT_DIR / "steamcity.db"
DATA_DIR = ROOT_DIR / "data"
GAMES_TAGS_CSV = DATA_DIR / "games_tags.csv"
MODEL_DIR = DATA_DIR / "urbanista_model"

District = Literal[
    "acao",
    "aventura",
    "simulacao",
    "rpg",
    "indie_casual",
    "terror_sobrevivencia",
    "estrategia",
    "esportes_corrida",
]

DISTRICTS: list[District] = [
    "acao",
    "aventura",
    "simulacao",
    "rpg",
    "indie_casual",
    "terror_sobrevivencia",
    "estrategia",
    "esportes_corrida",
]

DISPLAY_NAMES: dict[District, str] = {
    "acao": "Ação",
    "aventura": "Aventura",
    "simulacao": "Simulação",
    "rpg": "RPG",
    "indie_casual": "Indie e Casual",
    "terror_sobrevivencia": "Terror e Sobrevivência",
    "estrategia": "Estratégia",
    "esportes_corrida": "Esportes e Corrida",
}

TAG_FAMILIES: list[str] = [
    "acao_combate",
    "aventura_exploracao",
    "simulacao_construcao",
    "rpg_progressao",
    "estrategia_tatica",
    "esportes_corrida",
    "terror_sobrevivencia",
    "casual_puzzle",
    "cozy_natureza",
    "multijogador_competitivo",
    "narrativa_historia",
]

TAG_TO_FAMILY: dict[str, str] = {
    "fps": "acao_combate",
    "shooter": "acao_combate",
    "third-person shooter": "acao_combate",
    "hack and slash": "acao_combate",
    "beat 'em up": "acao_combate",
    "fighting": "acao_combate",
    "bullet hell": "acao_combate",
    "souls-like": "acao_combate",
    "stealth": "acao_combate",
    "action roguelike": "acao_combate",
    "hero shooter": "acao_combate",
    "arena shooter": "acao_combate",
    "adventure": "aventura_exploracao",
    "open world": "aventura_exploracao",
    "metroidvania": "aventura_exploracao",
    "exploration": "aventura_exploracao",
    "point & click": "aventura_exploracao",
    "simulation": "simulacao_construcao",
    "city builder": "simulacao_construcao",
    "management": "simulacao_construcao",
    "sandbox": "simulacao_construcao",
    "automation": "simulacao_construcao",
    "driving": "simulacao_construcao",
    "rpg": "rpg_progressao",
    "action rpg": "rpg_progressao",
    "jrpg": "rpg_progressao",
    "crpg": "rpg_progressao",
    "mmorpg": "rpg_progressao",
    "dungeon crawler": "rpg_progressao",
    "strategy": "estrategia_tatica",
    "rts": "estrategia_tatica",
    "turn-based strategy": "estrategia_tatica",
    "grand strategy": "estrategia_tatica",
    "4x": "estrategia_tatica",
    "tower defense": "estrategia_tatica",
    "card battler": "estrategia_tatica",
    "moba": "estrategia_tatica",
    "tactical": "estrategia_tatica",
    "sports": "esportes_corrida",
    "racing": "esportes_corrida",
    "football (soccer)": "esportes_corrida",
    "horror": "terror_sobrevivencia",
    "survival": "terror_sobrevivencia",
    "survival horror": "terror_sobrevivencia",
    "psychological horror": "terror_sobrevivencia",
    "zombies": "terror_sobrevivencia",
    "post-apocalyptic": "terror_sobrevivencia",
    "casual": "casual_puzzle",
    "puzzle": "casual_puzzle",
    "platformer": "casual_puzzle",
    "rhythm": "casual_puzzle",
    "party": "casual_puzzle",
    "clicker": "casual_puzzle",
    "cozy": "cozy_natureza",
    "farming sim": "cozy_natureza",
    "life sim": "cozy_natureza",
    "relaxing": "cozy_natureza",
    "nature": "cozy_natureza",
    "multiplayer": "multijogador_competitivo",
    "competitive": "multijogador_competitivo",
    "co-op": "multijogador_competitivo",
    "online co-op": "multijogador_competitivo",
    "pvp": "multijogador_competitivo",
    "team-based": "multijogador_competitivo",
    "e-sports": "multijogador_competitivo",
    "story rich": "narrativa_historia",
    "visual novel": "narrativa_historia",
    "choices matter": "narrativa_historia",
    "atmospheric": "narrativa_historia",
}

CENTRALIDADE_TARGETS: dict[District, float] = {
    "acao": 0.85,
    "aventura": 0.30,
    "simulacao": 0.40,
    "rpg": 0.70,
    "indie_casual": 0.45,
    "terror_sobrevivencia": 0.25,
    "estrategia": 0.60,
    "esportes_corrida": 0.35,
}

PALETA_SHIFT_TARGETS: dict[District, float] = {
    "acao": 0.20,
    "aventura": 0.55,
    "simulacao": 0.25,
    "rpg": 0.60,
    "indie_casual": 0.50,
    "terror_sobrevivencia": 0.70,
    "estrategia": 0.20,
    "esportes_corrida": 0.65,
}

CENTRALIDADE_CLAMPS: dict[District, tuple[float, float]] = {
    "acao": (0.65, 0.95),
    "aventura": (0.10, 0.50),
    "simulacao": (0.20, 0.55),
    "rpg": (0.50, 0.85),
    "indie_casual": (0.25, 0.65),
    "terror_sobrevivencia": (0.05, 0.45),
    "estrategia": (0.40, 0.80),
    "esportes_corrida": (0.15, 0.55),
}

PALETA_SHIFT_CLAMPS: dict[District, tuple[float, float]] = {
    "acao": (0.00, 0.40),
    "aventura": (0.30, 0.75),
    "simulacao": (0.10, 0.45),
    "rpg": (0.40, 0.80),
    "indie_casual": (0.25, 0.70),
    "terror_sobrevivencia": (0.50, 0.85),
    "estrategia": (0.05, 0.35),
    "esportes_corrida": (0.45, 0.80),
}

NOISE_SIGMA: dict[str, float] = {
    "dna_organicidade": 0.00,
    "dna_modernidade": 0.00,
    "dna_naturalidade": 0.00,
    "visual_escala_urbana": 0.00,
    "dna_monumentalidade": 0.10,
    "dna_ornamentacao": 0.10,
    "dna_deterioracao": 0.10,
    "dna_luminosidade": 0.15,
    "visual_densidade_predial": 0.05,
    "centralidade": 0.15,
    "visual_paleta_temperatura": 0.20,
    "visual_variedade_arquitetonica": 0.30,
    "visual_densidade_marcos": 0.20,
    "paleta_shift": 0.25,
}


class UrbanInput(BaseModel):
    player_id: str
    genre_pct: dict[District, float]
    tag_family_pct: dict[str, float]
    top20_district_weights: dict[District, float]
    stats: dict[str, float]


class UrbanOutput(BaseModel):
    dna_organicidade: float = Field(ge=0.0, le=1.0)
    dna_modernidade: float = Field(ge=0.0, le=1.0)
    dna_monumentalidade: float = Field(ge=0.0, le=1.0)
    dna_ornamentacao: float = Field(ge=0.0, le=1.0)
    dna_deterioracao: float = Field(ge=0.0, le=1.0)
    dna_naturalidade: float = Field(ge=0.0, le=1.0)
    dna_luminosidade: float = Field(ge=0.0, le=1.0)

    visual_densidade_predial: float = Field(ge=0.0, le=1.0)
    visual_paleta_temperatura: float = Field(ge=0.0, le=1.0)
    visual_escala_urbana: float = Field(ge=0.0, le=1.0)
    visual_variedade_arquitetonica: float = Field(ge=0.0, le=1.0)
    visual_densidade_marcos: float = Field(ge=0.0, le=1.0)

    centralidade: dict[District, float]
    paleta_shift: dict[District, float]


class UrbanistaNet(nn.Module):
    def __init__(self, input_dim: int = 33):
        super().__init__()
        self.trunk = nn.Sequential(
            nn.Linear(input_dim, 128),
            nn.GELU(),
            nn.Linear(128, 64),
            nn.GELU(),
        )
        self.dna_head = nn.Sequential(nn.Linear(64, 7), nn.Sigmoid())
        self.visual_head = nn.Sequential(nn.Linear(64, 5), nn.Sigmoid())
        self.district_head = nn.Sequential(nn.Linear(64, 16), nn.Sigmoid())

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.trunk(x)
        return torch.cat([self.dna_head(h), self.visual_head(h), self.district_head(h)], dim=-1)


def seed_from_player(player_id: str) -> int:
    return int(hashlib.sha256(player_id.encode("utf-8")).hexdigest()[:8], 16)


def _normalizar_distribuicao(valores: list[float], n_chaves: int) -> list[float]:
    arr = np.maximum(0.0, np.array(valores, dtype=np.float64))
    soma = float(arr.sum())
    if soma <= 1e-12:
        return [1.0 / n_chaves] * n_chaves
    return (arr / soma).tolist()


def _entropia_normalizada(probs: list[float]) -> float:
    arr = np.maximum(0.0, np.array(probs, dtype=np.float64))
    soma = float(arr.sum())
    if soma <= 1e-12 or len(arr) <= 1:
        return 0.0
    p = arr / soma
    mask = p > 1e-12
    ent = -float(np.sum(p[mask] * np.log(p[mask])))
    return float(np.clip(ent / np.log(len(arr)), 0.0, 1.0))


def _extrair_stats_logs(stats: dict[str, float]) -> list[float]:
    return [
        np.log1p(max(0.0, float(stats.get("n_jogos", 0.0)))),
        np.log1p(max(0.0, float(stats.get("horas_totais", 0.0)))),
        np.log1p(max(0.0, float(stats.get("horas_medias", 0.0)))),
        np.log1p(max(0.0, float(stats.get("horas_medianas", 0.0)))),
        float(np.clip(stats.get("pct_backlog", 0.0), 0.0, 1.0)),
        np.log1p(max(0.0, float(stats.get("n_jogos_zero_h", 0.0)))),
    ]


def calcular_targets_heuristicos(
    genre_pct: dict[District, float],
    tag_family_pct: dict[str, float],
    top20_weights: dict[District, float],
    stats: dict[str, float],
) -> np.ndarray:
    g = {d: float(genre_pct.get(d, 0.0)) for d in DISTRICTS}
    tf = {k: float(tag_family_pct.get(k, 0.0)) for k in TAG_FAMILIES}
    t20 = {d: float(top20_weights.get(d, 0.0)) for d in DISTRICTS}

    n_jogos = max(0.0, float(stats.get("n_jogos", 0.0)))
    horas_totais = max(0.0, float(stats.get("horas_totais", 0.0)))
    pct_backlog = float(np.clip(stats.get("pct_backlog", 0.0), 0.0, 1.0))

    org_raw = 0.5 + 0.5 * (
        (g["aventura"] + g["indie_casual"] + 0.5 * g["rpg"] + tf["aventura_exploracao"] + tf["cozy_natureza"])
        - (g["simulacao"] + g["estrategia"] + g["esportes_corrida"] + 0.5 * g["acao"] + tf["simulacao_construcao"])
    )
    mod_raw = 0.5 + 0.5 * (
        (g["simulacao"] + g["esportes_corrida"] + tf["simulacao_construcao"] + tf["esportes_corrida"])
        - (g["rpg"] + g["terror_sobrevivencia"] + tf["rpg_progressao"] + tf["terror_sobrevivencia"])
    )
    h_max_est = max(horas_totais * max(t20.values()), 0.0)
    h_top10_est = max(horas_totais * sum(sorted(t20.values(), reverse=True)[:5]), 1.0)
    foco_horas = g["rpg"] + g["estrategia"] + g["esportes_corrida"]
    mono_raw = (0.5 * (h_max_est / h_top10_est) + 0.5 * foco_horas) if horas_totais > 0 else 0.0

    orn_raw = 0.5 + 0.5 * (
        (g["rpg"] + 0.5 * g["aventura"] + tf["rpg_progressao"] + tf["narrativa_historia"])
        - (g["acao"] + 0.5 * g["indie_casual"] + tf["acao_combate"])
    )
    det_raw = float(
        np.clip(
            0.65 * pct_backlog + 0.35 * (g["terror_sobrevivencia"] + tf["terror_sobrevivencia"]),
            0.0,
            1.0,
        )
    )
    nat_raw = 0.5 + 0.5 * (
        (g["aventura"] + g["indie_casual"] + tf["cozy_natureza"] + tf["aventura_exploracao"])
        - (g["simulacao"] + g["estrategia"] + g["esportes_corrida"] + g["terror_sobrevivencia"])
    )
    lum_raw = 0.5 + 0.5 * (
        (g["simulacao"] + g["esportes_corrida"] + g["acao"] + tf["multijogador_competitivo"])
        - (g["rpg"] + g["terror_sobrevivencia"] + tf["terror_sobrevivencia"])
    )

    dna_7 = [
        float(np.clip(org_raw, 0.0, 1.0)),
        float(np.clip(mod_raw, 0.0, 1.0)),
        float(np.clip(mono_raw, 0.0, 1.0)),
        float(np.clip(orn_raw, 0.0, 1.0)),
        det_raw,
        float(np.clip(nat_raw, 0.0, 1.0)),
        float(np.clip(lum_raw, 0.0, 1.0)),
    ]

    dens_predial = float(np.clip(1.0 - np.exp(-n_jogos / 80.0), 0.0, 1.0))
    temp_delta = float(
        np.clip(
            (tf["cozy_natureza"] + tf["casual_puzzle"] + tf["esportes_corrida"])
            - (tf["terror_sobrevivencia"] + g["terror_sobrevivencia"]),
            -1.0,
            1.0,
        )
    )
    paleta_temp = float(np.clip(0.5 + 0.5 * temp_delta, 0.0, 1.0))
    escala_urb = float(np.clip(np.log1p(horas_totais) / np.log1p(10000.0), 0.0, 1.0))
    var_arq = _entropia_normalizada(list(g.values()))
    n_distritos_ativos = sum(1 for v in g.values() if v >= 0.05)
    dens_marcos = float(
        np.clip(0.3 + 0.5 * dna_7[2] + 0.2 * (n_distritos_ativos / len(DISTRICTS)), 0.0, 1.0)
    )

    vis_5 = [dens_predial, paleta_temp, escala_urb, var_arq, dens_marcos]

    cent_8 = [
        float(np.clip(CENTRALIDADE_TARGETS[d] + 0.45 * (g[d] - 0.125), *CENTRALIDADE_CLAMPS[d]))
        for d in DISTRICTS
    ]
    shift_8 = [
        float(np.clip(PALETA_SHIFT_TARGETS[d] + 0.15 * (0.5 - paleta_temp), *PALETA_SHIFT_CLAMPS[d]))
        for d in DISTRICTS
    ]

    return np.array(dna_7 + vis_5 + cent_8 + shift_8, dtype=np.float32)


def montar_vetor_entrada(
    inp: UrbanInput,
    norm_stats: dict | None = None,
) -> np.ndarray:
    g_vec = _normalizar_distribuicao([inp.genre_pct.get(d, 0.0) for d in DISTRICTS], len(DISTRICTS))
    tf_vec = _normalizar_distribuicao([inp.tag_family_pct.get(f, 0.0) for f in TAG_FAMILIES], len(TAG_FAMILIES))
    t20_vec = _normalizar_distribuicao(
        [inp.top20_district_weights.get(d, 0.0) for d in DISTRICTS], len(DISTRICTS)
    )

    raw_s = np.array(_extrair_stats_logs(inp.stats), dtype=np.float32)

    if norm_stats:
        mean = np.array(norm_stats["stats_mean"], dtype=np.float32)
        std = np.maximum(np.array(norm_stats["stats_std"], dtype=np.float32), 1e-6)
        raw_s = (raw_s - mean) / std

    return np.array(g_vec + tf_vec + t20_vec + raw_s.tolist(), dtype=np.float32)


def apply_noise(output: UrbanOutput, seed: int) -> UrbanOutput:
    rng = np.random.default_rng(seed)
    dados = output.model_dump()

    for campo, sigma in NOISE_SIGMA.items():
        if sigma <= 0.0 or campo in ("centralidade", "paleta_shift"):
            continue
        ruido = float(rng.normal(0.0, sigma))
        dados[campo] = float(np.clip(dados[campo] + ruido, 0.0, 1.0))

    cent_sigma = NOISE_SIGMA["centralidade"]
    for d in DISTRICTS:
        lo, hi = CENTRALIDADE_CLAMPS[d]
        val = float(dados["centralidade"][d]) + float(rng.normal(0.0, cent_sigma))
        dados["centralidade"][d] = float(np.clip(val, lo, hi))

    shift_sigma = NOISE_SIGMA["paleta_shift"]
    for d in DISTRICTS:
        lo, hi = PALETA_SHIFT_CLAMPS[d]
        val = float(dados["paleta_shift"][d]) + float(rng.normal(0.0, shift_sigma))
        dados["paleta_shift"][d] = float(np.clip(val, lo, hi))

    return UrbanOutput(**dados)


def _gerar_dataset_sintetico(n_amostras: int = 2200) -> tuple[list[UrbanInput], list[np.ndarray], list[list[float]]]:
    rng = np.random.default_rng(42)
    inputs_raw: list[UrbanInput] = []
    targets_raw: list[np.ndarray] = []
    stats_logs: list[list[float]] = []

    mapa_dist_fam: dict[District, str] = {
        "acao": "acao_combate",
        "aventura": "aventura_exploracao",
        "simulacao": "simulacao_construcao",
        "rpg": "rpg_progressao",
        "indie_casual": "casual_puzzle",
        "terror_sobrevivencia": "terror_sobrevivencia",
        "estrategia": "estrategia_tatica",
        "esportes_corrida": "esportes_corrida",
    }

    for i in range(n_amostras):
        if i % 4 == 0:
            alfa_g = np.full(len(DISTRICTS), 0.15, dtype=np.float64)
            foco_idx = int(rng.integers(0, len(DISTRICTS)))
            alfa_g[foco_idx] = float(rng.uniform(6.0, 12.0))
            if rng.random() < 0.4:
                sec_idx = int(rng.integers(0, len(DISTRICTS)))
                alfa_g[sec_idx] += float(rng.uniform(2.0, 4.0))
            g_vals = rng.dirichlet(alfa_g).tolist()
        else:
            g_vals = rng.dirichlet(rng.uniform(0.3, 2.5, size=len(DISTRICTS))).tolist()

        genre_pct = {DISTRICTS[idx]: float(g_vals[idx]) for idx in range(len(DISTRICTS))}

        alfa_tf = np.full(len(TAG_FAMILIES), 0.35, dtype=np.float64)
        for idx_d, d in enumerate(DISTRICTS):
            fam_alvo = mapa_dist_fam[d]
            idx_f = TAG_FAMILIES.index(fam_alvo)
            alfa_tf[idx_f] += g_vals[idx_d] * 5.0
        tf_vals = rng.dirichlet(alfa_tf).tolist()
        tag_family_pct = {TAG_FAMILIES[idx]: float(tf_vals[idx]) for idx in range(len(TAG_FAMILIES))}

        t20_vals = rng.dirichlet(np.array(g_vals) * 10.0 + 0.1).tolist()
        top20_w = {DISTRICTS[idx]: float(t20_vals[idx]) for idx in range(len(DISTRICTS))}

        n_jogos = int(rng.integers(5, 450))
        horas_totais = float(np.exp(rng.uniform(np.log1p(10.0), np.log1p(12000.0))) - 1.0)
        pct_backlog = float(rng.uniform(0.05, 0.75))
        n_zero = int(round(n_jogos * pct_backlog * rng.uniform(0.5, 1.0)))
        horas_medias = horas_totais / max(1, n_jogos - n_zero)
        horas_medianas = horas_medias * rng.uniform(0.15, 0.65)

        stats = {
            "n_jogos": float(n_jogos),
            "horas_totais": horas_totais,
            "horas_medias": horas_medias,
            "horas_medianas": horas_medianas,
            "pct_backlog": pct_backlog,
            "n_jogos_zero_h": float(n_zero),
        }

        inp = UrbanInput(
            player_id=f"synth_{i}",
            genre_pct=genre_pct,
            tag_family_pct=tag_family_pct,
            top20_district_weights=top20_w,
            stats=stats,
        )
        inputs_raw.append(inp)
        targets_raw.append(calcular_targets_heuristicos(genre_pct, tag_family_pct, top20_w, stats))
        stats_logs.append(_extrair_stats_logs(stats))

    return inputs_raw, targets_raw, stats_logs


def _carregar_perfis_reais_do_db(
    repeticoes_por_jogador: int = 4,
) -> tuple[list[UrbanInput], list[np.ndarray], list[list[float]], int]:
    """Lê jogadores reais do steamcity.db, roda a DnaNet e aplica jitter leve para treino híbrido."""
    if not DB_PATH.exists():
        return [], [], [], 0

    db.init_db()
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute(
            "SELECT DISTINCT steam_id FROM player_games WHERE steam_id IS NOT NULL AND steam_id != ''"
        ).fetchall()

    steam_ids = [str(r[0]) for r in rows]
    if not steam_ids:
        return [], [], [], 0

    modelo_dna, vocab_dna = carregar_dna_net()
    tags_csv = carregar_tags_csv()
    rng = np.random.default_rng(2026)

    inputs_reais: list[UrbanInput] = []
    targets_reais: list[np.ndarray] = []
    logs_reais: list[list[float]] = []
    jogadores_validos = 0

    for sid in steam_ids:
        jogos_jogados = db.get_player_games(sid, incluir_nao_jogados=False)
        if not jogos_jogados:
            continue

        vetores = []
        for g in jogos_jogados:
            appid = int(g["appid"])
            tags_jogo = tags_csv.get(appid)
            if not tags_jogo and g.get("tags"):
                tags_jogo = {
                    str(k).strip().lower(): float(np.log1p(v))
                    for k, v in g["tags"].items()
                    if v > 0
                }
            vetores.append(montar_vetor_jogo(tags_jogo or {}, g.get("genres") or [], vocab_dna))

        X_dna = torch.tensor(np.stack(vetores))
        with torch.no_grad():
            probs_r8 = torch.softmax(modelo_dna(X_dna), dim=-1).numpy()

        base_inp = montar_urban_input_do_db(sid, probs_r8, jogos_jogados)
        jogadores_validos += 1

        for rep in range(max(1, repeticoes_por_jogador)):
            if rep == 0:
                inp_item = base_inp
            else:
                fator_horas = float(rng.uniform(0.85, 1.15))
                g_arr = np.array([base_inp.genre_pct[d] for d in DISTRICTS], dtype=np.float64)
                g_jitter = _normalizar_distribuicao(
                    (g_arr * rng.uniform(0.9, 1.1, size=len(DISTRICTS))).tolist(),
                    len(DISTRICTS),
                )
                tf_arr = np.array([base_inp.tag_family_pct[f] for f in TAG_FAMILIES], dtype=np.float64)
                tf_jitter = _normalizar_distribuicao(
                    (tf_arr * rng.uniform(0.9, 1.1, size=len(TAG_FAMILIES))).tolist(),
                    len(TAG_FAMILIES),
                )
                t20_arr = np.array([base_inp.top20_district_weights[d] for d in DISTRICTS], dtype=np.float64)
                t20_jitter = _normalizar_distribuicao(
                    (t20_arr * rng.uniform(0.9, 1.1, size=len(DISTRICTS))).tolist(),
                    len(DISTRICTS),
                )

                stats_j = dict(base_inp.stats)
                stats_j["horas_totais"] = max(0.0, stats_j["horas_totais"] * fator_horas)
                stats_j["horas_medias"] = max(0.0, stats_j["horas_medias"] * fator_horas)
                stats_j["horas_medianas"] = max(0.0, stats_j["horas_medianas"] * fator_horas)

                inp_item = UrbanInput(
                    player_id=f"{sid}_aug_{rep}",
                    genre_pct={DISTRICTS[i]: g_jitter[i] for i in range(len(DISTRICTS))},
                    tag_family_pct={TAG_FAMILIES[i]: tf_jitter[i] for i in range(len(TAG_FAMILIES))},
                    top20_district_weights={DISTRICTS[i]: t20_jitter[i] for i in range(len(DISTRICTS))},
                    stats=stats_j,
                )

            inputs_reais.append(inp_item)
            targets_reais.append(
                calcular_targets_heuristicos(
                    inp_item.genre_pct,
                    inp_item.tag_family_pct,
                    inp_item.top20_district_weights,
                    inp_item.stats,
                )
            )
            logs_reais.append(_extrair_stats_logs(inp_item.stats))

    return inputs_reais, targets_reais, logs_reais, jogadores_validos


def treinar_urbanista(epochs: int = 200, batch_size: int = 64, lr: float = 2e-3) -> None:
    torch.manual_seed(42)

    inp_reais, tgt_reais, logs_reais, n_jogadores_reais = _carregar_perfis_reais_do_db(
        repeticoes_por_jogador=4
    )
    inp_sint, tgt_sint, logs_sint = _gerar_dataset_sintetico(2200)

    inputs_all = inp_reais + inp_sint
    targets_all = tgt_reais + tgt_sint
    logs_all = logs_reais + logs_sint

    arr_logs = np.array(logs_all, dtype=np.float32)
    norm_stats = {
        "stats_mean": arr_logs.mean(axis=0).tolist(),
        "stats_std": arr_logs.std(axis=0).tolist(),
    }

    X = np.stack([montar_vetor_entrada(inp, norm_stats) for inp in inputs_all])
    Y = np.stack(targets_all)
    print(
        f"Dataset híbrido: {len(inputs_all)} amostras "
        f"({n_jogadores_reais} jogadores reais x4 + {len(inp_sint)} sintéticos)"
    )

    loader = DataLoader(
        TensorDataset(torch.tensor(X), torch.tensor(Y)),
        batch_size=batch_size,
        shuffle=True,
    )
    X_t = torch.tensor(X)
    Y_t = torch.tensor(Y)

    modelo = UrbanistaNet(input_dim=X.shape[1])
    optimizer = torch.optim.AdamW(modelo.parameters(), lr=lr, weight_decay=1e-5)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)
    mse = nn.MSELoss()

    melhor_mse = float("inf")
    melhores_pesos = None

    for epoch in range(1, epochs + 1):
        modelo.train()
        for bx, by in loader:
            optimizer.zero_grad()
            out = modelo(bx)

            l_dna = mse(out[:, :7], by[:, :7])
            l_visual = mse(out[:, 7:12], by[:, 7:12])

            dominancia = torch.clamp((bx[:, :8] - 0.35) * 2.0, min=0.0, max=1.0)
            l_consistency = (torch.abs(out[:, 12:20] - by[:, 12:20]) * dominancia).mean()
            l_regularize = torch.mean((out - 0.5) ** 2)

            loss = 1.0 * l_dna + 0.5 * l_visual + 0.4 * l_consistency + 0.02 * l_regularize
            loss.backward()
            optimizer.step()

        scheduler.step()

        modelo.eval()
        with torch.no_grad():
            total_mse = float(mse(modelo(X_t), Y_t))
        if total_mse < melhor_mse:
            melhor_mse = total_mse
            melhores_pesos = {k: v.cpu().clone() for k, v in modelo.state_dict().items()}

        if epoch % 40 == 0 or epoch == 1:
            print(f"Epoch {epoch:03d}/{epochs} | MSE Total: {total_mse:.5f} (Best: {melhor_mse:.5f})")

    if melhores_pesos is not None:
        modelo.load_state_dict(melhores_pesos)

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    torch.save(modelo.state_dict(), MODEL_DIR / "urbanista_net.pt")
    (MODEL_DIR / "norm_stats.json").write_text(
        json.dumps(norm_stats, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"UrbanistaNet salva em {MODEL_DIR} (Best MSE: {melhor_mse:.5f})")


@lru_cache(maxsize=1)
def carregar_urbanista() -> tuple[UrbanistaNet, dict]:
    norm_stats = json.loads((MODEL_DIR / "norm_stats.json").read_text(encoding="utf-8"))
    modelo = UrbanistaNet(input_dim=33)
    state = torch.load(MODEL_DIR / "urbanista_net.pt", map_location="cpu", weights_only=True)
    modelo.load_state_dict(state)
    modelo.eval()
    return modelo, norm_stats


def prever_blueprint(inp: UrbanInput, usar_ruido: bool = True) -> UrbanOutput:
    if inp.stats.get("n_jogos", 0.0) <= 0.0:
        neutro = {d: 0.5 for d in DISTRICTS}
        return UrbanOutput(
            dna_organicidade=0.5,
            dna_modernidade=0.5,
            dna_monumentalidade=0.5,
            dna_ornamentacao=0.5,
            dna_deterioracao=0.5,
            dna_naturalidade=0.5,
            dna_luminosidade=0.5,
            visual_densidade_predial=0.5,
            visual_paleta_temperatura=0.5,
            visual_escala_urbana=0.5,
            visual_variedade_arquitetonica=0.5,
            visual_densidade_marcos=0.5,
            centralidade=dict(neutro),
            paleta_shift=dict(neutro),
        )

    modelo, norm_stats = carregar_urbanista()
    x = torch.tensor(montar_vetor_entrada(inp, norm_stats)).unsqueeze(0)
    with torch.no_grad():
        y = modelo(x).squeeze(0).numpy().tolist()

    cent_dict = {DISTRICTS[i]: float(np.clip(y[12 + i], 0.0, 1.0)) for i in range(len(DISTRICTS))}
    shift_dict = {DISTRICTS[i]: float(np.clip(y[20 + i], 0.0, 1.0)) for i in range(len(DISTRICTS))}

    base_out = UrbanOutput(
        dna_organicidade=float(np.clip(y[0], 0.0, 1.0)),
        dna_modernidade=float(np.clip(y[1], 0.0, 1.0)),
        dna_monumentalidade=float(np.clip(y[2], 0.0, 1.0)),
        dna_ornamentacao=float(np.clip(y[3], 0.0, 1.0)),
        dna_deterioracao=float(np.clip(y[4], 0.0, 1.0)),
        dna_naturalidade=float(np.clip(y[5], 0.0, 1.0)),
        dna_luminosidade=float(np.clip(y[6], 0.0, 1.0)),
        visual_densidade_predial=float(np.clip(y[7], 0.0, 1.0)),
        visual_paleta_temperatura=float(np.clip(y[8], 0.0, 1.0)),
        visual_escala_urbana=float(np.clip(y[9], 0.0, 1.0)),
        visual_variedade_arquitetonica=float(np.clip(y[10], 0.0, 1.0)),
        visual_densidade_marcos=float(np.clip(y[11], 0.0, 1.0)),
        centralidade=cent_dict,
        paleta_shift=shift_dict,
    )

    if not usar_ruido:
        return base_out
    return apply_noise(base_out, seed_from_player(inp.player_id))


@lru_cache(maxsize=1)
def _carregar_tags_por_appid() -> dict[int, list[tuple[str, float]]]:
    df_tags = pd.read_csv(GAMES_TAGS_CSV) if GAMES_TAGS_CSV.exists() else pd.DataFrame()
    tags_por_appid: dict[int, list[tuple[str, float]]] = {}
    if not df_tags.empty and "tag" in df_tags.columns:
        df_tags = df_tags[df_tags["tag"].notna() & (df_tags["tag"].astype(str).str.strip() != "")].copy()
        df_tags["tag_norm"] = df_tags["tag"].astype(str).str.strip().str.lower()
        df_tags["votes"] = pd.to_numeric(df_tags["votes"], errors="coerce").fillna(0)
        df_tags = df_tags[df_tags["votes"] > 0]
        for aid, grupo in df_tags.groupby("appid"):
            tags_por_appid[int(aid)] = [
                (str(r["tag_norm"]), float(np.log1p(r["votes"]))) for _, r in grupo.iterrows()
            ]
    return tags_por_appid


def montar_urban_input_do_db(steam_id: str, probs_jogos: np.ndarray, jogos_db: list[dict]) -> UrbanInput:
    """Constrói UrbanInput a partir do steamcity.db e das probabilidades R^8 da DnaNet."""
    tags_por_appid = _carregar_tags_por_appid()

    mapa_idx_to_dist: dict[int, District] = {
        0: "acao",
        1: "rpg",
        2: "estrategia",
        3: "aventura",
        4: "simulacao",
        5: "esportes_corrida",
        6: "terror_sobrevivencia",
        7: "indie_casual",
    }

    horas_lista = np.array([max(0.0, float(g["playtime_forever"]) / 60.0) for g in jogos_db], dtype=np.float64)
    pesos_log = np.log1p(horas_lista)
    soma_pesos = max(float(pesos_log.sum()), 1e-6)

    dna_dist = (probs_jogos * pesos_log[:, None]).sum(axis=0) / soma_pesos
    genre_pct: dict[District, float] = {d: 0.0 for d in DISTRICTS}
    for idx_r8, val in enumerate(dna_dist):
        genre_pct[mapa_idx_to_dist[idx_r8]] += float(val)
    norm_g = _normalizar_distribuicao([genre_pct[d] for d in DISTRICTS], len(DISTRICTS))
    genre_pct = {DISTRICTS[i]: norm_g[i] for i in range(len(DISTRICTS))}

    fam_scores = {f: 0.0 for f in TAG_FAMILIES}
    for idx_g, g in enumerate(jogos_db):
        aid = int(g["appid"])
        w_jogo = max(float(pesos_log[idx_g]), 0.1)
        for t_norm, w_tag in tags_por_appid.get(aid, []):
            fam = TAG_TO_FAMILY.get(t_norm)
            if fam:
                fam_scores[fam] += w_jogo * w_tag
        for raw_g in g.get("genres") or []:
            gn = str(raw_g).strip().lower()
            if gn in GENEROS_STEAM_VALIDOS:
                if gn == "action":
                    fam_scores["acao_combate"] += w_jogo * 0.5
                elif gn == "adventure":
                    fam_scores["aventura_exploracao"] += w_jogo * 0.5
                elif gn == "simulation":
                    fam_scores["simulacao_construcao"] += w_jogo * 0.5
                elif gn == "rpg":
                    fam_scores["rpg_progressao"] += w_jogo * 0.5
                elif gn == "strategy":
                    fam_scores["estrategia_tatica"] += w_jogo * 0.5
                elif gn in ("sports", "racing"):
                    fam_scores["esportes_corrida"] += w_jogo * 0.5

    norm_tf = _normalizar_distribuicao([fam_scores[f] for f in TAG_FAMILIES], len(TAG_FAMILIES))
    tag_family_pct = {TAG_FAMILIES[i]: norm_tf[i] for i in range(len(TAG_FAMILIES))}

    ordem_top20 = np.argsort(horas_lista)[::-1][:20]
    t20_scores = {d: 0.0 for d in DISTRICTS}
    for idx_j in ordem_top20:
        w_h = max(float(horas_lista[idx_j]), 1e-3)
        top_r8 = int(np.argmax(probs_jogos[idx_j]))
        dist_j = mapa_idx_to_dist[top_r8]
        t20_scores[dist_j] += w_h
    norm_t20 = _normalizar_distribuicao([t20_scores[d] for d in DISTRICTS], len(DISTRICTS))
    top20_district_weights = {DISTRICTS[i]: norm_t20[i] for i in range(len(DISTRICTS))}

    with sqlite3.connect(DB_PATH) as conn:
        todos_jogos = conn.execute(
            "SELECT playtime_forever FROM player_games WHERE steam_id = ?", (steam_id,)
        ).fetchall()

    n_total = len(todos_jogos)
    todas_horas = np.array([max(0.0, float(r[0]) / 60.0) for r in todos_jogos], dtype=np.float64)
    n_zero = int(np.sum(todas_horas <= 0.0))
    jogados = todas_horas[todas_horas > 0.0]

    stats = {
        "n_jogos": float(n_total),
        "horas_totais": float(todas_horas.sum()),
        "horas_medias": float(jogados.mean()) if len(jogados) > 0 else 0.0,
        "horas_medianas": float(np.median(jogados)) if len(jogados) > 0 else 0.0,
        "pct_backlog": float(n_zero / n_total) if n_total > 0 else 0.0,
        "n_jogos_zero_h": float(n_zero),
    }

    return UrbanInput(
        player_id=steam_id,
        genre_pct=genre_pct,
        tag_family_pct=tag_family_pct,
        top20_district_weights=top20_district_weights,
        stats=stats,
    )


if __name__ == "__main__":
    treinar_urbanista()