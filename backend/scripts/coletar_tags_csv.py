import csv
import json
import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DB_PATH = ROOT_DIR / "steamcity.db"
DATA_DIR = ROOT_DIR / "data"
OUTPUT_CSV = DATA_DIR / "games_tags.csv"

STEAMSPY_URL = "https://steamspy.com/api.php"
DELAY_SEGUNDOS = 1.05


def carregar_appids_ja_no_csv(csv_path: Path) -> set[int]:
    if not csv_path.exists():
        return set()
    existentes: set[int] = set()
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            if row.get("appid"):
                existentes.add(int(row["appid"]))
    return existentes


def buscar_jogos_unicos_db(apenas_jogados: bool = True) -> list[tuple[int, str]]:
    if not DB_PATH.exists():
        raise FileNotFoundError(f"Banco não encontrado em {DB_PATH}")

    with sqlite3.connect(DB_PATH) as conn:
        if apenas_jogados:
            rows = conn.execute(
                """
                SELECT DISTINCT gc.appid, gc.name
                FROM player_games pg
                JOIN games_catalog gc ON gc.appid = pg.appid
                WHERE pg.playtime_forever > 0
                ORDER BY pg.playtime_forever DESC
                """
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT appid, name FROM games_catalog ORDER BY appid"
            ).fetchall()
    return [(int(r[0]), str(r[1])) for r in rows]


def atualizar_sqlite(appid: int, genres: list[str], tags: dict[str, int]) -> None:
    agora = datetime.now(timezone.utc).isoformat()
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            UPDATE games_catalog
            SET genres = ?, tags = ?, metadata_fetched = 1, updated_at = ?
            WHERE appid = ?
            """,
            (
                json.dumps(genres, ensure_ascii=False),
                json.dumps(tags, ensure_ascii=False),
                agora,
                appid,
            ),
        )


def coletar(apenas_jogados: bool = True) -> None:
    DATA_DIR.mkdir(exist_ok=True)
    ja_coletados = carregar_appids_ja_no_csv(OUTPUT_CSV)
    jogos_unicos = buscar_jogos_unicos_db(apenas_jogados=apenas_jogados)
    pendentes = [(aid, nome) for aid, nome in jogos_unicos if aid not in ja_coletados]

    print(f"Jogos únicos no banco: {len(jogos_unicos)}")
    print(f"Já presentes no CSV:   {len(ja_coletados)}")
    print(f"Faltam coletar:        {len(pendentes)}")
    if not pendentes:
        print("Tudo já está atualizado em data/games_tags.csv.")
        return

    arquivo_novo = not OUTPUT_CSV.exists()
    with OUTPUT_CSV.open("a", encoding="utf-8", newline="") as f, httpx.Client(timeout=15.0) as client:
        writer = csv.writer(f)
        if arquivo_novo:
            writer.writerow(["appid", "name", "tag", "votes"])

        for idx, (appid, nome) in enumerate(pendentes, start=1):
            try:
                resp = client.get(STEAMSPY_URL, params={"request": "appdetails", "appid": appid})
                resp.raise_for_status()
                data = resp.json()

                raw_tags = data.get("tags")
                tags: dict[str, int] = raw_tags if isinstance(raw_tags, dict) else {}
                raw_genre = data.get("genre") or ""
                genres = [g.strip() for g in raw_genre.split(",") if g.strip()]

                if tags:
                    for tag, votos in tags.items():
                        writer.writerow([appid, nome, tag, int(votos)])
                else:
                    # Registra linha vazia para não consultar esse appid de novo
                    writer.writerow([appid, nome, "", 0])

                f.flush()
                atualizar_sqlite(appid, genres, tags)
                print(f"[{idx}/{len(pendentes)}] {nome} ({appid}) -> {len(tags)} tags")

            except Exception as exc:
                print(f"[{idx}/{len(pendentes)}] Erro em {nome} ({appid}): {exc}")

            if idx < len(pendentes):
                time.sleep(DELAY_SEGUNDOS)


if __name__ == "__main__":
    coletar(apenas_jogados=True)