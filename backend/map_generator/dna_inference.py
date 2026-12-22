"""Carregamento de tags CSV e inferência R^8 com a DnaNet."""

from typing import Any

import numpy as np
import pandas as pd

from .config import GAMES_TAGS_CSV


def carregar_tags_csv_local() -> dict[int, dict[str, float]]:
    """Carrega localmente o CSV de tags por appid quando o loader padrão falhar."""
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


def inferir_probs_r8(jogos_db: list[dict[str, Any]]) -> np.ndarray:
    """Executa inferência da DnaNet retornando probabilidades softmax R^8 por jogo."""
    import torch
    from ml.predict_player_dna import (
        carregar_modelo as carregar_dna_net,
        carregar_tags_csv,
        montar_vetor_jogo,
    )

    modelo_dna, vocab_dna = carregar_dna_net()
    try:
        tags_csv = carregar_tags_csv()
    except Exception:
        tags_csv = carregar_tags_csv_local()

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
