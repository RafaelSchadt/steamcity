import json
import sqlite3
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DB_PATH = ROOT_DIR / "steamcity.db"
DATA_DIR = ROOT_DIR / "data"
GAMES_TAGS_CSV = DATA_DIR / "games_tags.csv"
MODEL_DIR = DATA_DIR / "dna_model"

GENEROS_DNA = [
    "Ação",
    "RPG",
    "Estratégia",
    "Aventura",
    "Simulação",
    "Esportes e Corrida",
    "Terror e Sobrevivência",
    "Indie e Casual",
]

# Mapeia os gêneros oficiais da Steam + tags-âncora diretas para os 8 eixos do DNA
ANCORAS_PARA_DNA8 = {
    # Ação de verdade (sem a tag/gênero genérico "action")
    "fps": "Ação",
    "shooter": "Ação",
    "third-person shooter": "Ação",
    "hack and slash": "Ação",
    "beat 'em up": "Ação",
    "fighting": "Ação",
    "bullet hell": "Ação",
    "souls-like": "Ação",
    "stealth": "Ação",
    "action roguelike": "Ação",
    "arena shooter": "Ação",
    "tactical": "Ação",

    # RPG
    "rpg": "RPG",
    "action rpg": "RPG",
    "jrpg": "RPG",
    "crpg": "RPG",
    "mmorpg": "RPG",
    "massively multiplayer": "RPG",
    "turn-based combat": "RPG",
    "dungeon crawler": "RPG",

    # Estratégia
    "strategy": "Estratégia",
    "rts": "Estratégia",
    "turn-based strategy": "Estratégia",
    "grand strategy": "Estratégia",
    "4x": "Estratégia",
    "tower defense": "Estratégia",
    "card battler": "Estratégia",
    "auto battler": "Estratégia",

    # Aventura & Exploração
    "adventure": "Aventura",
    "open world": "Aventura",
    "metroidvania": "Aventura",
    "story rich": "Aventura",
    "exploration": "Aventura",
    "visual novel": "Aventura",
    "point & click": "Aventura",

    # Simulação & Construção
    "simulation": "Simulação",
    "city builder": "Simulação",
    "management": "Simulação",
    "sandbox": "Simulação",
    "automation": "Simulação",
    "life sim": "Simulação",
    "farming sim": "Simulação",
    "driving": "Simulação",

    # Esportes e Corrida
    "sports": "Esportes e Corrida",
    "racing": "Esportes e Corrida",
    "football (soccer)": "Esportes e Corrida",
    "e-sports": "Esportes e Corrida",

    # Terror e Sobrevivência
    "horror": "Terror e Sobrevivência",
    "survival": "Terror e Sobrevivência",
    "survival horror": "Terror e Sobrevivência",
    "psychological horror": "Terror e Sobrevivência",
    "zombies": "Terror e Sobrevivência",
    "post-apocalyptic": "Terror e Sobrevivência",

    # Casual, Puzzle & Arcade (sem a etiqueta comercial "indie")
    "casual": "Indie e Casual",
    "puzzle": "Indie e Casual",
    "platformer": "Indie e Casual",
    "rhythm": "Indie e Casual",
    "party": "Indie e Casual",
    "relaxing": "Indie e Casual",
    "clicker": "Indie e Casual",
}

GENEROS_STEAM_VALIDOS = {
    "action",
    "adventure",
    "casual",
    "indie",
    "massively multiplayer",
    "racing",
    "rpg",
    "simulation",
    "sports",
    "strategy",
}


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


def carregar_generos_sqlite() -> dict[int, list[str]]:
    if not DB_PATH.exists():
        return {}
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute("SELECT appid, genres FROM games_catalog").fetchall()

    resultado: dict[int, list[str]] = {}
    for appid, raw_genres in rows:
        try:
            lista = json.loads(raw_genres or "[]")
            filtrados = sorted(
                {str(g).strip().lower() for g in lista if str(g).strip().lower() in GENEROS_STEAM_VALIDOS}
            )
            resultado[int(appid)] = filtrados
        except json.JSONDecodeError:
            resultado[int(appid)] = []
    return resultado


def preparar_dataset():
    df_tags = pd.read_csv(GAMES_TAGS_CSV)
    df_tags = df_tags[df_tags["tag"].notna() & (df_tags["tag"].astype(str).str.strip() != "")].copy()
    df_tags["tag_norm"] = df_tags["tag"].astype(str).str.strip().str.lower()
    df_tags["votes"] = pd.to_numeric(df_tags["votes"], errors="coerce").fillna(0)
    df_tags = df_tags[df_tags["votes"] > 0]

    df_tags = df_tags.sort_values(["appid", "votes"], ascending=[True, False]).groupby("appid").head(20)
    df_tags["peso_log"] = np.log1p(df_tags["votes"])

    generos_db = carregar_generos_sqlite()
    idx_dna = {g: i for i, g in enumerate(GENEROS_DNA)}

    contagem_tags = df_tags["tag_norm"].value_counts()
    vocab_tags = sorted(contagem_tags[contagem_tags >= 3].index.tolist())
    idx_tag = {t: i for i, t in enumerate(vocab_tags)}

    vocab_genres = sorted(
        {g for gl in generos_db.values() for g in gl if g in GENEROS_STEAM_VALIDOS}
    )
    idx_genre = {g: len(vocab_tags) + i for i, g in enumerate(vocab_genres)}

    peso_genero_steam = 0.35
    input_dim = len(vocab_tags) + len(vocab_genres)

    X_list, Y_list = [], []

    for appid, grupo in df_tags.groupby("appid"):
        aid = int(appid)
        x_vec = np.zeros(input_dim, dtype=np.float32)
        y_vec = np.zeros(len(GENEROS_DNA), dtype=np.float32)

        # 1. Preenche entrada com todas as tags do jogo + soma âncoras de tags no alvo Y
        for _, row in grupo.iterrows():
            t = row["tag_norm"]
            w = float(row["peso_log"])
            if t in idx_tag:
                x_vec[idx_tag[t]] = w
            if t in ANCORAS_PARA_DNA8:
                y_vec[idx_dna[ANCORAS_PARA_DNA8[t]]] += w

        norma_tags = np.linalg.norm(x_vec[: len(vocab_tags)])
        if norma_tags > 0:
            x_vec[: len(vocab_tags)] /= norma_tags

        # 2. Preenche gêneros oficiais na entrada X e como sinal forte no alvo Y
        generos_jogo = generos_db.get(aid, [])
        for g in generos_jogo:
            if g in idx_genre:
                x_vec[idx_genre[g]] = peso_genero_steam
            if g in ANCORAS_PARA_DNA8:
                # Peso 2.5 equilibra a presença do gênero oficial com a escala log das tags
                y_vec[idx_dna[ANCORAS_PARA_DNA8[g]]] += 2.5

        soma_y = float(y_vec.sum())
        if soma_y > 0:
            y_vec /= soma_y
            X_list.append(x_vec)
            Y_list.append(y_vec)

    X = np.stack(X_list)
    Y = np.stack(Y_list)
    artefatos_vocab = {
        "generos_dna": GENEROS_DNA,
        "vocab_tags": vocab_tags,
        "vocab_genres": vocab_genres,
        "peso_genero_steam": peso_genero_steam,
    }
    return X, Y, artefatos_vocab


def treinar(epochs: int = 80, batch_size: int = 32, lr: float = 1e-3):
    torch.manual_seed(42)
    np.random.seed(42)

    X, Y, vocab = preparar_dataset()
    n = len(X)
    print(f"Dataset pronto: {n} jogos | Features: {X.shape[1]} ({len(vocab['vocab_tags'])} tags + {len(vocab['vocab_genres'])} generos)")

    perm = np.random.permutation(n)
    corte = int(n * 0.85)
    idx_tr, idx_va = perm[:corte], perm[corte:]

    loader_treino = DataLoader(
        TensorDataset(torch.tensor(X[idx_tr]), torch.tensor(Y[idx_tr])),
        batch_size=batch_size,
        shuffle=True,
    )
    X_val = torch.tensor(X[idx_va])
    Y_val = torch.tensor(Y[idx_va])

    modelo = DnaNet(input_dim=X.shape[1], output_dim=len(GENEROS_DNA))
    optimizer = torch.optim.AdamW(modelo.parameters(), lr=lr, weight_decay=1e-4)
    criterion = nn.KLDivLoss(reduction="batchmean")

    melhor_val = float("inf")
    melhor_pesos = None

    for epoch in range(1, epochs + 1):
        modelo.train()
        for bx, by in loader_treino:
            optimizer.zero_grad()
            log_probs = torch.log_softmax(modelo(bx), dim=-1)
            loss = criterion(log_probs, by)
            loss.backward()
            optimizer.step()

        modelo.eval()
        with torch.no_grad():
            val_loss = float(criterion(torch.log_softmax(modelo(X_val), dim=-1), Y_val))

        if val_loss < melhor_val:
            melhor_val = val_loss
            melhor_pesos = {k: v.cpu().clone() for k, v in modelo.state_dict().items()}

        if epoch % 20 == 0 or epoch == 1:
            print(f"Epoch {epoch:02d}/{epochs} | Val KL-Loss: {val_loss:.4f}")

    modelo.load_state_dict(melhor_pesos)
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    torch.save(modelo.state_dict(), MODEL_DIR / "dna_net.pt")
    (MODEL_DIR / "vocab.json").write_text(
        json.dumps(vocab, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Modelo salvo em {MODEL_DIR} (Melhor Val KL-Loss: {melhor_val:.4f})")


if __name__ == "__main__":
    treinar()