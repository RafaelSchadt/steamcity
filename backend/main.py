from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import db
import steam_client
from map_generator import (
    alocar_construcoes,
    classificar_faixa,
    gerar_cidade_por_texto,
    gerar_mapa_terreno,
)

app = FastAPI(title="SteamCity API")

BASE_DIR = Path(__file__).resolve().parent
LOGS_DIR = BASE_DIR / "logs"
LOGS_DIR.mkdir(exist_ok=True)

FRONTEND_DIR = BASE_DIR.parent / "frontend"
FRONTEND_DIR.mkdir(exist_ok=True)
app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")

CACHE_TTL_HOURS = 24


@app.on_event("startup")
def startup() -> None:
    db.init_db()


class PayloadTextoLog(BaseModel):
    nome: str = "Jogador"
    conteudo: str
    curva: float = Field(default=0.35, ge=0.0, le=1.0)
    id_identificador: str = "player_123"


def _cache_valido(updated_at_iso: str) -> bool:
    atualizado = datetime.fromisoformat(updated_at_iso)
    return datetime.now(timezone.utc) - atualizado < timedelta(hours=CACHE_TTL_HOURS)


def _montar_cidade_dos_jogos_db(
    steam_id: str,
    persona_name: str,
    jogos_db: list[dict],
    curva: float,
) -> dict:
    """Converte registros do SQLite para o pipeline do map_generator preservando metadados."""
    resumo_tempo = db.get_player_playtime_summary(steam_id)

    jogos_classificados = []
    for g in jogos_db:
        minutos = max(1, int(g["playtime_forever"]))
        faixa = classificar_faixa(minutos)
        jogos_classificados.append(
            {
                "appid": g["appid"],
                "name": g["name"],
                "header_image": g["header_image"],
                "genres": g["genres"],
                "tags": g["tags"],
                "minutes": minutos,
                "is_hour_entry": minutos >= 60,
                "tier_id": faixa["id"],
                "lote": faixa["lote"],
            }
        )

    if not jogos_classificados:
        return {
            "steam_id": steam_id,
            "player": persona_name,
            "lado": 0,
            "curva": curva,
            "total_jogos": 0,
            "alocados": 0,
            "nao_alocados": 0,
            "minutos_totais": resumo_tempo["minutos_totais"],
            "horas_totais": resumo_tempo["horas_totais"],
            "area_construcao_m2": 0,
            "contagem_lotes": {f"{k}x{k}": 0 for k in (1, 2, 3, 4, 5)},
            "mapa": [],
            "construcoes": [],
        }

    area_exata = sum(g["lote"] ** 2 for g in jogos_classificados)
    fator_folga = 2.15

    for _ in range(5):
        mapa = gerar_mapa_terreno(
            num_jogos=len(jogos_classificados),
            curva=curva,
            id_identificador=steam_id,
            area_construcao_m2=area_exata,
            fator_folga=fator_folga,
        )
        construcoes, nao_alocados = alocar_construcoes(
            mapa, jogos_classificados, steam_id
        )
        if nao_alocados == 0:
            break
        fator_folga += 0.35

    ordenados = sorted(
        jogos_classificados, key=lambda g: (g["lote"], g["minutes"]), reverse=True
    )
    por_chave: dict[tuple[int, int, int], list[dict]] = {}
    for g in ordenados:
        chave = (g["lote"], g["tier_id"], g["minutes"])
        por_chave.setdefault(chave, []).append(g)

    for c in construcoes:
        chave = (c["lote"], c["tier_id"], c["minutes"])
        fila = por_chave.get(chave)
        if fila:
            origem = fila.pop(0)
            c["appid"] = origem["appid"]
            c["name"] = origem["name"]
            c["header_image"] = origem["header_image"]
            c["genres"] = origem["genres"]
            c["tags"] = origem["tags"]

    contagem_lotes = {f"{k}x{k}": 0 for k in (1, 2, 3, 4, 5)}
    for c in construcoes:
        contagem_lotes[f"{c['lote']}x{c['lote']}"] += 1

    return {
        "steam_id": steam_id,
        "player": persona_name,
        "lado": len(mapa),
        "curva": curva,
        "total_jogos": len(jogos_classificados),
        "alocados": len(construcoes),
        "nao_alocados": nao_alocados,
        "minutos_totais": resumo_tempo["minutos_totais"],
        "horas_totais": resumo_tempo["horas_totais"],
        "area_construcao_m2": area_exata,
        "contagem_lotes": contagem_lotes,
        "mapa": mapa,
        "construcoes": construcoes,
    }


@app.get("/api/city/{steam_id_or_vanity}")
async def obter_cidade_steam(
    steam_id_or_vanity: str,
    curva: float = Query(default=0.45, ge=0.0, le=1.0),
    incluir_nao_jogados: bool = Query(default=False),
    refresh: bool = Query(default=False),
    enriquecer_top: int = Query(default=0, ge=0, le=50),
):
    try:
        steam_id, vanity = await steam_client.resolve_steam_id(steam_id_or_vanity)
        player_cache = db.get_player(steam_id)

        precisa_sync = (
            refresh
            or player_cache is None
            or not _cache_valido(player_cache["updated_at"])
        )

        if precisa_sync:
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

        jogos_db = db.get_player_games(
            steam_id, incluir_nao_jogados=incluir_nao_jogados
        )

        if enriquecer_top > 0 and jogos_db:
            top_appids = [g["appid"] for g in jogos_db[:enriquecer_top]]
            faltantes = db.get_appids_sem_metadados(top_appids)
            if faltantes:
                await steam_client.enrich_appids_rate_limited(
                    faltantes, on_save=db.update_game_metadata
                )
                jogos_db = db.get_player_games(
                    steam_id, incluir_nao_jogados=incluir_nao_jogados
                )

        return _montar_cidade_dos_jogos_db(
            steam_id=steam_id,
            persona_name=persona_name,
            jogos_db=jogos_db,
            curva=curva,
        )

    except steam_client.SteamAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@app.get("/")
def abrir_visualizador():
    return FileResponse(FRONTEND_DIR / "index.html")


@app.get("/api/logs")
def listar_logs_disponiveis():
    arquivos = sorted(p.name for p in LOGS_DIR.glob("*.txt"))
    return {"arquivos": arquivos}


@app.get("/api/cidade-arquivo")
def obter_cidade_por_arquivo(
    arquivo: str = Query(...),
    curva: float = Query(default=0.35, ge=0.0, le=1.0),
    id_identificador: str = Query(default="player_123"),
):
    caminho = (LOGS_DIR / Path(arquivo).name).resolve()
    if not caminho.exists() or caminho.parent != LOGS_DIR.resolve():
        raise HTTPException(status_code=404, detail="Arquivo .txt não encontrado.")
    texto = caminho.read_text(encoding="utf-8", errors="ignore")
    return gerar_cidade_por_texto(
        texto_log=texto,
        nome_padrao=caminho.stem,
        curva=curva,
        id_identificador=id_identificador,
    )


@app.post("/api/cidade-texto")
def obter_cidade_por_texto(payload: PayloadTextoLog):
    return gerar_cidade_por_texto(
        texto_log=payload.conteudo,
        nome_padrao=payload.nome,
        curva=payload.curva,
        id_identificador=payload.id_identificador,
    )