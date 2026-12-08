from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import db
import steam_client
from map_generator import gerar_cidade_com_urbanista

app = FastAPI(title="SteamCity API")

BASE_DIR = Path(__file__).resolve().parent
LOGS_DIR = BASE_DIR / "logs"
LOGS_DIR.mkdir(exist_ok=True)

FRONTEND_DIR = BASE_DIR.parent / "frontend"
FRONTEND_DIR.mkdir(exist_ok=True)
app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")


@app.middleware("http")
async def _revalidate_frontend_assets(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path == "/" or path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-cache"
    return response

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


@app.get("/api/city/{steam_id_or_vanity}")
async def obter_cidade_steam(
    steam_id_or_vanity: str,
    background_tasks: BackgroundTasks,
    incluir_nao_jogados: bool = Query(default=False),
    refresh: bool = Query(default=False),
    enriquecer_top: int = Query(default=0, ge=0, le=50),
    usar_ruido_blueprint: bool = Query(default=True),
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
                background_tasks.add_task(
                    steam_client.enrich_appids_rate_limited,
                    faltantes,
                    db.update_game_metadata,
                )

        if not jogos_db:
            raise HTTPException(
                status_code=404,
                detail="Nenhum jogo encontrado para gerar a cidade deste perfil.",
            )

        return gerar_cidade_com_urbanista(
            steam_id=steam_id,
            persona_name=persona_name,
            jogos_db=jogos_db,
            usar_ruido_blueprint=usar_ruido_blueprint,
        )

    except steam_client.SteamAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/")
def abrir_visualizador():
    return FileResponse(FRONTEND_DIR / "index.html")


@app.get("/api/logs")
def listar_logs_disponiveis():
    arquivos = sorted(p.name for p in LOGS_DIR.glob("*.txt"))
    return {"arquivos": arquivos}


@app.get("/api/cidade-arquivo")
def obter_cidade_por_arquivo(arquivo: str = Query(...)):
    caminho = (LOGS_DIR / Path(arquivo).name).resolve()
    if not caminho.exists() or caminho.parent != LOGS_DIR.resolve():
        raise HTTPException(status_code=404, detail="Arquivo .txt não encontrado.")
    raise HTTPException(
        status_code=501,
        detail="Geração por arquivo .txt legado foi descontinuada em favor da UrbanistaNet.",
    )


@app.post("/api/cidade-texto")
def obter_cidade_por_texto(payload: PayloadTextoLog):
    raise HTTPException(
        status_code=501,
        detail="Geração por texto legado foi descontinuada em favor da UrbanistaNet.",
    )