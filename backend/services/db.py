import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent.parent / "steamcity.db"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS players (
                steam_id TEXT PRIMARY KEY,
                vanity TEXT,
                persona_name TEXT,
                avatar_url TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS games_catalog (
                appid INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                header_image TEXT,
                genres TEXT DEFAULT '[]',
                tags TEXT DEFAULT '{}',
                metadata_fetched INTEGER DEFAULT 0,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS player_games (
                steam_id TEXT NOT NULL,
                appid INTEGER NOT NULL,
                playtime_forever INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (steam_id, appid),
                FOREIGN KEY (steam_id) REFERENCES players(steam_id),
                FOREIGN KEY (appid) REFERENCES games_catalog(appid)
            );

            CREATE INDEX IF NOT EXISTS idx_player_games_steam_id
                ON player_games(steam_id);
            """
        )


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def upsert_player(
    steam_id: str,
    persona_name: str,
    vanity: str | None = None,
    avatar_url: str | None = None,
) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO players (steam_id, vanity, persona_name, avatar_url, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(steam_id) DO UPDATE SET
                vanity = COALESCE(excluded.vanity, players.vanity),
                persona_name = excluded.persona_name,
                avatar_url = COALESCE(excluded.avatar_url, players.avatar_url),
                updated_at = excluded.updated_at
            """,
            (steam_id, vanity, persona_name, avatar_url, _now_iso()),
        )


def get_player(steam_id: str) -> dict | None:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM players WHERE steam_id = ?", (steam_id,)
        ).fetchone()
        return dict(row) if row else None


def save_player_library(steam_id: str, games: list[dict]) -> None:
    """Salva/atualiza jogos básicos no catálogo e substitui o vínculo em player_games."""
    agora = _now_iso()
    with get_connection() as conn:
        for g in games:
            appid = int(g["appid"])
            nome = g.get("name") or f"App {appid}"
            header = f"https://cdn.cloudflare.steamstatic.com/steam/apps/{appid}/header.jpg"

            conn.execute(
                """
                INSERT INTO games_catalog (appid, name, header_image, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(appid) DO UPDATE SET
                    name = excluded.name,
                    header_image = COALESCE(games_catalog.header_image, excluded.header_image)
                """,
                (appid, nome, header, agora),
            )

        conn.execute("DELETE FROM player_games WHERE steam_id = ?", (steam_id,))
        conn.executemany(
            """
            INSERT INTO player_games (steam_id, appid, playtime_forever)
            VALUES (?, ?, ?)
            """,
            [(steam_id, int(g["appid"]), int(g.get("playtime_forever", 0))) for g in games],
        )


def update_game_metadata(
    appid: int,
    genres: list[str],
    tags: dict[str, int],
    header_image: str | None = None,
) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE games_catalog
            SET genres = ?,
                tags = ?,
                header_image = COALESCE(?, header_image),
                metadata_fetched = 1,
                updated_at = ?
            WHERE appid = ?
            """,
            (json.dumps(genres, ensure_ascii=False), json.dumps(tags, ensure_ascii=False), header_image, _now_iso(), appid),
        )


def get_appids_sem_metadados(appids: list[int]) -> list[int]:
    if not appids:
        return []
    placeholders = ",".join("?" for _ in appids)
    with get_connection() as conn:
        rows = conn.execute(
            f"""
            SELECT appid FROM games_catalog
            WHERE appid IN ({placeholders}) AND metadata_fetched = 0
            """,
            appids,
        ).fetchall()
        return [int(r["appid"]) for r in rows]


def get_player_games(steam_id: str, incluir_nao_jogados: bool = False) -> list[dict]:
    filtro = "" if incluir_nao_jogados else "AND pg.playtime_forever > 0"
    with get_connection() as conn:
        rows = conn.execute(
            f"""
            SELECT
                pg.appid,
                pg.playtime_forever,
                gc.name,
                gc.header_image,
                gc.genres,
                gc.tags,
                gc.metadata_fetched
            FROM player_games pg
            JOIN games_catalog gc ON gc.appid = pg.appid
            WHERE pg.steam_id = ? {filtro}
            ORDER BY pg.playtime_forever DESC
            """,
            (steam_id,),
        ).fetchall()

    resultado = []
    for r in rows:
        item = dict(r)
        item["genres"] = json.loads(item["genres"] or "[]")
        item["tags"] = json.loads(item["tags"] or "{}")
        resultado.append(item)
    return resultado

def get_player_playtime_summary(steam_id: str) -> dict:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT
                COALESCE(SUM(playtime_forever), 0) AS minutos_totais,
                ROUND(COALESCE(SUM(playtime_forever), 0) / 60.0, 2) AS horas_totais
            FROM player_games
            WHERE steam_id = ?
            """,
            (steam_id,),
        ).fetchone()
        return {
            "minutos_totais": int(row["minutos_totais"]),
            "horas_totais": float(row["horas_totais"]),
        }