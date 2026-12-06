import asyncio
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch

import db
import steam_client
from map_generator import classificar_faixa
from train_dna_model import DnaNet

ROOT_DIR = Path(__file__).resolve().parent.parent
GAMES_TAGS_CSV = ROOT_DIR / "data" / "games_tags.csv"
MODEL_DIR = ROOT_DIR / "data" / "dna_model"

# Multiplicador de engajamento alinhado às faixas de terreno do SteamCity (1x1 a 5x5)
MULTIPLICADOR_POR_LOTE = {
    1: 1.00,  # < 1h (quiosques / casas compactas)
    2: 1.15,  # 1h – 6h (sobrados / prédios residenciais)
    3: 1.35,  # 6h – 40h (conjuntos / torres residenciais)
    4: 1.55,  # 40h – 999h (torres centrais)
    5: 1.80,  # 1.000h+ (marcos da cidade)
}


def calcular_peso_engajamento(minutos: int) -> float:
    """Combina escala logarítmica das horas com o multiplicador da faixa de lote."""
    horas = max(1, minutos) / 60.0
    faixa = classificar_faixa(max(1, minutos))
    mult = MULTIPLICADOR_POR_LOTE.get(faixa["lote"], 1.0)
    return float(np.log1p(horas) * mult)


def carregar_tags_csv() -> dict[int, dict[str, float]]:
    """Lê data/games_tags.csv e retorna {appid: {tag_lower: peso_log}}."""
    if not GAMES_TAGS_CSV.exists():
        return {}
    df = pd.read_csv(GAMES_TAGS_CSV)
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


def carregar_modelo():
    vocab = json.loads((MODEL_DIR / "vocab.json").read_text(encoding="utf-8"))
    input_dim = len(vocab["vocab_tags"]) + len(vocab["vocab_genres"])
    output_dim = len(vocab["generos_dna"])

    modelo = DnaNet(input_dim=input_dim, output_dim=output_dim)
    state_dict = torch.load(MODEL_DIR / "dna_net.pt", map_location="cpu", weights_only=True)
    modelo.load_state_dict(state_dict)
    modelo.eval()
    return modelo, vocab


def montar_vetor_jogo(
    tags_jogo: dict[str, float],
    genres_jogo: list[str],
    vocab: dict,
) -> np.ndarray:
    vocab_tags = vocab["vocab_tags"]
    vocab_genres = vocab["vocab_genres"]
    peso_genero = vocab.get("peso_genero_steam", 0.35)

    idx_tag = {t: i for i, t in enumerate(vocab_tags)}
    idx_genre = {g: len(vocab_tags) + i for i, g in enumerate(vocab_genres)}

    x_vec = np.zeros(len(vocab_tags) + len(vocab_genres), dtype=np.float32)

    for tag_norm, w in tags_jogo.items():
        if tag_norm in idx_tag:
            x_vec[idx_tag[tag_norm]] = w

    norma = np.linalg.norm(x_vec[: len(vocab_tags)])
    if norma > 0:
        x_vec[: len(vocab_tags)] /= norma

    for g in genres_jogo:
        gn = str(g).strip().lower()
        if gn in idx_genre:
            x_vec[idx_genre[gn]] = peso_genero

    return x_vec


async def calcular_dna_perfil(steam_id_or_vanity: str, forcar_sync: bool = False) -> dict:
    db.init_db()
    steam_id, vanity = await steam_client.resolve_steam_id(steam_id_or_vanity)
    player_cache = db.get_player(steam_id)

    if forcar_sync or player_cache is None:
        resumo = await steam_client.get_player_summary(steam_id)
        jogos_api = await steam_client.get_owned_games(steam_id)
        db.upsert_player(
            steam_id=steam_id,
            persona_name=resumo["persona_name"],
            vanity=vanity,
            avatar_url=resumo["avatar_url"],
        )
        db.save_player_library(steam_id, jogos_api)
        persona_name = resumo["persona_name"]
    else:
        persona_name = player_cache["persona_name"]

    jogos_db = db.get_player_games(steam_id, incluir_nao_jogados=False)
    if not jogos_db:
        raise RuntimeError("Nenhum jogo com tempo registrado encontrado para este perfil.")

    modelo, vocab = carregar_modelo()
    tags_csv = carregar_tags_csv()
    generos_dna = vocab["generos_dna"]

    vetores = []
    pesos = []
    jogos_detalhe = []

    for g in jogos_db:
        appid = int(g["appid"])
        minutos = int(g["playtime_forever"])
        horas = minutos / 60.0

        tags_jogo = tags_csv.get(appid)
        if not tags_jogo and g.get("tags"):
            tags_jogo = {
                str(k).strip().lower(): float(np.log1p(v))
                for k, v in g["tags"].items()
                if v > 0
            }

        x_vec = montar_vetor_jogo(tags_jogo or {}, g.get("genres") or [], vocab)
        peso_jogo = calcular_peso_engajamento(minutos)

        vetores.append(x_vec)
        pesos.append(peso_jogo)
        jogos_detalhe.append(
            {
                "appid": appid,
                "name": g["name"],
                "horas": round(horas, 1),
                "peso": round(peso_jogo, 3),
            }
        )

    X = torch.tensor(np.stack(vetores))
    with torch.no_grad():
        probs = torch.softmax(modelo(X), dim=-1).numpy()

    pesos_arr = np.array(pesos, dtype=np.float32)
    dna_probs = (probs * pesos_arr[:, None]).sum(axis=0) / pesos_arr.sum()

    distribuicao = sorted(
        [
            {
                "genero": generos_dna[i],
                "probabilidade": round(float(dna_probs[i]), 4),
                "percentual": round(float(dna_probs[i]) * 100.0, 2),
            }
            for i in range(len(generos_dna))
        ],
        key=lambda item: item["probabilidade"],
        reverse=True,
    )

    for idx, info in enumerate(jogos_detalhe):
        top_idx = int(np.argmax(probs[idx]))
        info["genero_dominante"] = generos_dna[top_idx]
        info["prob_dominante"] = round(float(probs[idx][top_idx]), 4)
        info["distribuicao"] = {
            generos_dna[i]: round(float(probs[idx][i]), 4) for i in range(len(generos_dna))
        }

    return {
        "steam_id": steam_id,
        "player": persona_name,
        "total_jogos_analisados": len(jogos_db),
        "dna": distribuicao,
        "top_10_jogos": jogos_detalhe[:10],
    }


if __name__ == "__main__":
    perfil = sys.argv[1] if len(sys.argv) > 1 else input("SteamID64 ou vanity: ").strip()
    resultado = asyncio.run(calcular_dna_perfil(perfil))

    print(f"\n=== DNA SteamCity: {resultado['player']} ({resultado['steam_id']}) ===")
    print(f"Jogos analisados: {resultado['total_jogos_analisados']}\n")

    for item in resultado["dna"]:
        barra = "█" * int(item["probabilidade"] * 40)
        print(f"{item['genero']:<24} {item['probabilidade']:.4f} ({item['percentual']:>5.2f}%)  {barra}")

    print("\n--- Top 10 Jogos Mais Jogados (Classificação da Rede) ---")
    for j in resultado["top_10_jogos"]:
        print(
            f"  {j['horas']:>6.1f}h (peso {j['peso']:>5.2f}) | "
            f"{j['genero_dominante']:<22} [{j['prob_dominante']:.4f}] | {j['name']}"
        )