import asyncio
import os
import re
from pathlib import Path

import httpx
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent.parent / ".env")

STEAM_API_BASE = "https://api.steampowered.com"
STEAMSPY_API_BASE = "https://steamspy.com/api.php"


class SteamAPIError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


def _get_api_key() -> str:
    key = os.getenv("STEAM_API_KEY", "").strip()
    if not key:
        raise SteamAPIError(
            "STEAM_API_KEY não configurada. Adicione a chave no arquivo .env na raiz do projeto.",
            status_code=500,
        )
    return key


def _extrair_identificador(entrada: str) -> str:
    """Aceita SteamID64, vanity puro ou URL completa do perfil Steam."""
    texto = entrada.strip().rstrip("/")
    m_profile = re.search(r"steamcommunity\.com/profiles/(\d{17})", texto)
    if m_profile:
        return m_profile.group(1)
    m_id = re.search(r"steamcommunity\.com/id/([^/]+)", texto)
    if m_id:
        return m_id.group(1)
    return texto


async def resolve_steam_id(steam_id_or_vanity: str) -> tuple[str, str | None]:
    """Retorna (steam_id_64, vanity_ou_none)."""
    ident = _extrair_identificador(steam_id_or_vanity)
    if re.fullmatch(r"\d{17}", ident):
        return ident, None

    api_key = _get_api_key()
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            f"{STEAM_API_BASE}/ISteamUser/ResolveVanityURL/v1/",
            params={"key": api_key, "vanityurl": ident},
        )
        resp.raise_for_status()
        data = resp.json().get("response", {})

    if data.get("success") != 1 or not data.get("steamid"):
        raise SteamAPIError(
            f"Perfil Steam '{ident}' não encontrado.",
            status_code=404,
        )
    return data["steamid"], ident


async def get_player_summary(steam_id: str) -> dict:
    api_key = _get_api_key()
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            f"{STEAM_API_BASE}/ISteamUser/GetPlayerSummaries/v2/",
            params={"key": api_key, "steamids": steam_id},
        )
        resp.raise_for_status()
        players = resp.json().get("response", {}).get("players", [])

    if not players:
        raise SteamAPIError(f"SteamID '{steam_id}' não encontrado.", status_code=404)

    p = players[0]
    return {
        "steam_id": steam_id,
        "persona_name": p.get("personaname", steam_id),
        "avatar_url": p.get("avatarfull"),
    }


async def get_owned_games(steam_id: str) -> list[dict]:
    api_key = _get_api_key()
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(
            f"{STEAM_API_BASE}/IPlayerService/GetOwnedGames/v1/",
            params={
                "key": api_key,
                "steamid": steam_id,
                "include_appinfo": 1,
                "include_played_free_games": 1,
                "format": "json",
            },
        )
        resp.raise_for_status()
        body = resp.json().get("response", {})

    if "games" not in body:
        raise SteamAPIError(
            "Biblioteca vazia ou privada. Verifique se 'Detalhes dos jogos' está como Público na Steam.",
            status_code=403,
        )
    return body["games"]


async def fetch_steamspy_metadata(appid: int, client: httpx.AsyncClient) -> dict | None:
    """Busca gêneros e tags na SteamSpy para um appid."""
    try:
        resp = await client.get(
            STEAMSPY_API_BASE,
            params={"request": "appdetails", "appid": appid},
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        raw_genre = data.get("genre") or ""
        genres = [g.strip() for g in raw_genre.split(",") if g.strip()]
        raw_tags = data.get("tags")
        tags = raw_tags if isinstance(raw_tags, dict) else {}
        return {"genres": genres, "tags": tags}
    except httpx.HTTPError:
        return None


async def enrich_appids_rate_limited(
    appids: list[int],
    on_save,
    delay_seconds: float = 1.05,
) -> int:
    """
    Enriquece metadados respeitando rate-limit (~1 req/s na SteamSpy).
    `on_save(appid, genres, tags)` persiste cada jogo no SQLite assim que chega.
    """
    atualizados = 0
    async with httpx.AsyncClient(timeout=15.0) as client:
        for i, appid in enumerate(appids):
            meta = await fetch_steamspy_metadata(appid, client)
            if meta is not None:
                on_save(appid, meta["genres"], meta["tags"])
                atualizados += 1
            if i < len(appids) - 1:
                await asyncio.sleep(delay_seconds)
    return atualizados