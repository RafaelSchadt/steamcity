import json
import sqlite3
from pathlib import Path

import numpy as np
import pandas as pd
import plotly.express as px
from sklearn.decomposition import PCA
import torch

from predict_player_dna import carregar_modelo, montar_vetor_jogo
from train_dna_model import GENEROS_STEAM_VALIDOS

ROOT_DIR = Path(__file__).resolve().parent.parent
DB_PATH = ROOT_DIR / "steamcity.db"
DATA_DIR = ROOT_DIR / "data"
GAMES_TAGS_CSV = DATA_DIR / "games_tags.csv"
OUTPUT_HTML = DATA_DIR / "espaco_jogos_3d.html"

CORES_GENEROS = {
    "Ação": "#e06c75",
    "RPG": "#c678dd",
    "Estratégia": "#e5c07b",
    "Aventura": "#61afef",
    "Simulação": "#56b6c2",
    "Esportes e Corrida": "#98c379",
    "Terror e Sobrevivência": "#be5046",
    "Indie e Casual": "#d19a66",
}


def carregar_catalogo_e_tags():
    df_tags = pd.read_csv(GAMES_TAGS_CSV)
    df_tags = df_tags[df_tags["tag"].notna() & (df_tags["tag"].astype(str).str.strip() != "")].copy()
    df_tags["tag_norm"] = df_tags["tag"].astype(str).str.strip().str.lower()
    df_tags["votes"] = pd.to_numeric(df_tags["votes"], errors="coerce").fillna(0)
    df_tags = df_tags[df_tags["votes"] > 0]
    df_tags = df_tags.sort_values(["appid", "votes"], ascending=[True, False]).groupby("appid").head(20)
    df_tags["peso_log"] = np.log1p(df_tags["votes"])

    nomes_csv = df_tags.groupby("appid")["name"].first().to_dict()
    tags_por_appid: dict[int, dict[str, float]] = {}
    for appid, grupo in df_tags.groupby("appid"):
        tags_por_appid[int(appid)] = dict(zip(grupo["tag_norm"], grupo["peso_log"]))

    generos_db: dict[int, list[str]] = {}
    nomes_db: dict[int, str] = {}
    if DB_PATH.exists():
        with sqlite3.connect(DB_PATH) as conn:
            rows = conn.execute("SELECT appid, name, genres FROM games_catalog").fetchall()
        for appid, name, raw_genres in rows:
            aid = int(appid)
            nomes_db[aid] = str(name)
            try:
                lista = json.loads(raw_genres or "[]")
                generos_db[aid] = sorted(
                    {str(g).strip().lower() for g in lista if str(g).strip().lower() in GENEROS_STEAM_VALIDOS}
                )
            except json.JSONDecodeError:
                generos_db[aid] = []

    appids = sorted(set(tags_por_appid.keys()) | set(generos_db.keys()))
    registros = []
    for aid in appids:
        nome = nomes_csv.get(aid) or nomes_db.get(aid) or f"App {aid}"
        registros.append(
            {
                "appid": aid,
                "name": nome,
                "tags": tags_por_appid.get(aid, {}),
                "genres": generos_db.get(aid, []),
            }
        )
    return registros


def gerar_visualizacao_3d():
    modelo, vocab = carregar_modelo()
    generos_dna = vocab["generos_dna"]
    registros = carregar_catalogo_e_tags()

    vetores = [montar_vetor_jogo(r["tags"], r["genres"], vocab) for r in registros]
    X = torch.tensor(np.stack(vetores))

    with torch.no_grad():
        probs_r8 = torch.softmax(modelo(X), dim=-1).numpy()

    # Projeta o espaço de probabilidades R^8 para R^3 via PCA
    pca = PCA(n_components=3, random_state=42)
    coords_r3 = pca.fit_transform(probs_r8)
    variancia = pca.explained_variance_ratio_.sum() * 100.0

    linhas = []
    for idx, reg in enumerate(registros):
        p = probs_r8[idx]
        top_idx = int(np.argmax(p))
        top2_idx = int(np.argsort(p)[-2])

        linhas.append(
            {
                "appid": reg["appid"],
                "Jogo": reg["name"],
                "Gênero Dominante": generos_dna[top_idx],
                "Confiança (%)": round(float(p[top_idx]) * 100.0, 1),
                "2º Gênero": f"{generos_dna[top2_idx]} ({p[top2_idx] * 100:.1f}%)",
                "PC1": float(coords_r3[idx, 0]),
                "PC2": float(coords_r3[idx, 1]),
                "PC3": float(coords_r3[idx, 2]),
            }
        )

    df_plot = pd.DataFrame(linhas)

    fig = px.scatter_3d(
        df_plot,
        x="PC1",
        y="PC2",
        z="PC3",
        color="Gênero Dominante",
        color_discrete_map=CORES_GENEROS,
        hover_name="Jogo",
        hover_data={
            "appid": True,
            "Confiança (%)": True,
            "2º Gênero": True,
            "PC1": ":.3f",
            "PC2": ":.3f",
            "PC3": ":.3f",
        },
        title=f"SteamCity — Espaço Latente dos Jogos (R⁸ → R³ via PCA | {variancia:.1f}% da variância)",
        opacity=0.82,
    )

    fig.update_traces(marker=dict(size=4))
    fig.update_layout(
        template="plotly_dark",
        margin=dict(l=0, r=0, b=0, t=45),
        legend_title_text="Gênero Dominante",
    )

    DATA_DIR.mkdir(exist_ok=True)
    fig.write_html(OUTPUT_HTML, auto_open=True)
    print(f"Gráfico 3D gerado com {len(df_plot)} jogos em: {OUTPUT_HTML}")


if __name__ == "__main__":
    gerar_visualizacao_3d()