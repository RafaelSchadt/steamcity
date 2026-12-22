import asyncio
from functools import lru_cache
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import torch
import torch.nn as nn

_BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from services import db, steam_client
from ml.train_dna_model import GENEROS_DNA, GENEROS_STEAM_VALIDOS

ROOT_DIR = _BACKEND_DIR.parent
DATA_DIR = ROOT_DIR / "data"
GAMES_TAGS_CSV = DATA_DIR / "games_tags.csv"
MODEL_DIR = DATA_DIR / "dna_model"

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

class DnaNet(nn.Module):
    def __init__(self, input_dim: int, output_dim: int = 8):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(input_dim, 64),
            nn.ReLU(),
            nn.Dropout(0.25),
            nn.Linear(64, 32),
            nn.ReLU(),
            nn.Linear(32, output_dim),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


@lru_cache(maxsize=1)
def carregar_modelo() -> tuple[DnaNet, dict[str, Any]]:
    vocab = json.loads((MODEL_DIR / "vocab.json").read_text(encoding="utf-8"))
    generos_dna = vocab.get("generos_dna", GENEROS_DNA)
    input_dim = len(vocab.get("vocab_tags", [])) + len(vocab.get("vocab_genres", []))

    modelo = DnaNet(input_dim=input_dim, output_dim=len(generos_dna))
    state = torch.load(MODEL_DIR / "dna_net.pt", map_location="cpu", weights_only=True)
    modelo.load_state_dict(state)
    modelo.eval()
    return modelo, vocab


@lru_cache(maxsize=1)
def carregar_tags_csv() -> dict[int, dict[str, float]]:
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


def montar_vetor_jogo(
    tags_jogo: dict[str, float],
    genres_jogo: list[str] | None,
    vocab: dict[str, Any],
) -> np.ndarray:
    vocab_tags: list[str] = vocab.get("vocab_tags", [])
    vocab_genres: list[str] = vocab.get("vocab_genres", [])
    peso_genero = float(vocab.get("peso_genero_steam", 0.35))

    idx_tag = {t: i for i, t in enumerate(vocab_tags)}
    idx_genre = {g: len(vocab_tags) + i for i, g in enumerate(vocab_genres)}

    x = np.zeros(len(vocab_tags) + len(vocab_genres), dtype=np.float32)

    for tag, peso in (tags_jogo or {}).items():
        t_norm = str(tag).strip().lower()
        if t_norm in idx_tag:
            x[idx_tag[t_norm]] = float(peso)

    norma_tags = float(np.linalg.norm(x[: len(vocab_tags)]))
    if norma_tags > 0.0:
        x[: len(vocab_tags)] /= norma_tags

    for g in genres_jogo or []:
        g_norm = str(g).strip().lower()
        if g_norm in GENEROS_STEAM_VALIDOS and g_norm in idx_genre:
            x[idx_genre[g_norm]] = peso_genero

    return x


async def calcular_dna_perfil(steam_id_or_vanity: str) -> dict[str, Any]:
    db.init_db()
    steam_id, _ = await steam_client.resolve_steam_id(steam_id_or_vanity)
    player_cache = db.get_player(steam_id)
    persona_name = player_cache["persona_name"] if player_cache else steam_id

    jogos_db = db.get_player_games(steam_id, incluir_nao_jogados=False)
    if not jogos_db:
        raise RuntimeError(f"Nenhum jogo encontrado para {steam_id}.")

    modelo, vocab = carregar_modelo()
    tags_csv = carregar_tags_csv()
    generos_dna = vocab.get("generos_dna", GENEROS_DNA)

    vetores = []
    horas_lista = []
    for g in jogos_db:
        appid = int(g["appid"])
        horas = max(0.0, float(g.get("playtime_forever", 0)) / 60.0)
        horas_lista.append(horas)
        tags_jogo = tags_csv.get(appid)
        if not tags_jogo and g.get("tags"):
            tags_jogo = {
                str(k).strip().lower(): float(np.log1p(v))
                for k, v in g["tags"].items()
                if float(v) > 0.0
            }
        vetores.append(montar_vetor_jogo(tags_jogo or {}, g.get("genres") or [], vocab))

    X = torch.tensor(np.stack(vetores))
    with torch.no_grad():
        probs = torch.softmax(modelo(X), dim=-1).numpy()

    pesos = np.log1p(np.array(horas_lista, dtype=np.float64))
    soma_pesos = max(float(pesos.sum()), 1e-6)
    perfil = (probs * pesos[:, None]).sum(axis=0) / soma_pesos

    top_indices = np.argsort(horas_lista)[::-1][:10]
    top10 = []
    for idx in top_indices:
        p = probs[idx]
        top_idx = int(np.argmax(p))
        faixa = classificar_faixa(float(jogos_db[idx].get("playtime_forever", 0)))
        top10.append(
            {
                "name": jogos_db[idx].get("name"),
                "hours": round(horas_lista[idx], 1),
                "faixa": faixa["nome"],
                "genero": generos_dna[top_idx],
                "prob": round(float(p[top_idx]), 4),
            }
        )

    return {
        "steam_id": steam_id,
        "player": persona_name,
        "jogos_analisados": len(jogos_db),
        "dna": {generos_dna[i]: round(float(perfil[i]), 4) for i in range(len(generos_dna))},
        "top10": top10,
    }


if __name__ == "__main__":
    alvo = sys.argv[1] if len(sys.argv) > 1 else input("SteamID64 ou vanity: ").strip()
    res = asyncio.run(calcular_dna_perfil(alvo))
    print(f"\n=== DNA SteamCity: {res['player']} ({res['steam_id']}) ===")
    for genero, val in sorted(res["dna"].items(), key=lambda kv: kv[1], reverse=True):
        print(f"  {genero:<24} {val:.4f} ({val * 100:5.2f}%)")
    print("\n--- Top 10 ---")
    for item in res["top10"]:
        print(
            f"  {item['hours']:7.1f}h | {item['genero']:<22} [{item['prob']:.4f}] | "
            f"{item['name']} ({item['faixa']})"
        )