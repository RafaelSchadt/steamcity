"""Orquestração completa da geração da cidade SteamCity e serialização do JSON final."""

import math
from typing import Any

import numpy as np

from urbanista_net import (
    DISTRICTS,
    DISPLAY_NAMES,
    District,
    UrbanOutput,
    montar_urban_input_do_db,
    prever_blueprint,
    seed_from_player,
)

from .config import (
    BuildingClass,
    CITY_SCALE_LABELS,
    CRESCIMENTO_POR_TENTATIVA,
    Forma,
    GAP_BASE,
    GAP_LIMITE,
    GAP_MAX,
    GameSpec,
    Geo,
    MAPA_R8_PARA_DISTRITO,
    MARCO_BONUS_ALTURA,
    MAX_TENTATIVAS,
    MORPHOLOGY_LABELS,
    MORPHOLOGY_PROFILES,
    Morphology,
    ORLA,
    PlacedBuilding,
    UrbanityParams,
    calcular_indice_urbanidade,
    classificar_porte_cidade,
    interpolar_parametros_urbanidade,
)
from .dna_inference import inferir_probs_r8
from .geometry import calcular_setores_angulares, construir_forma, criar_geo, escolher_morfologia
from .grid_ops import extrair_quadras_terreno, mascara_orla
from .placement import alocar_predios, atribuir_rho
from .roads import tracar_malha_urbana
from .zoning import gerar_parques, reservar_backlog


def footprint_por_horas(horas: float, rank_idx: int, total_jogos: int) -> int:
    """Define a referência de lote (1..5) conforme horas jogadas e ranking."""
    h = max(0.0, float(horas))
    if h >= 500.0 or (rank_idx == 0 and h >= 150.0):
        return 5
    if h >= 180.0 or (rank_idx < 3 and h >= 80.0):
        return 4
    if h >= 50.0 or rank_idx < max(6, int(total_jogos * 0.12)):
        return 3
    if h >= 10.0 or rank_idx < max(15, int(total_jogos * 0.35)):
        return 2
    return 1


def altura_procedural(
    horas: float,
    rank_idx: int,
    footprint: int,
    rank_mult: float = 1.0,
) -> float:
    """Calcula a altura base procedural antes do ajuste por classe e índice contínuo u."""
    h = max(0.0, float(horas))
    destaque_topo = (h / 120.0) ** 1.25
    bonus_rank = (max(0.0, (12 - rank_idx) * 0.45) if rank_idx < 12 else 0.0) * rank_mult
    return 1.4 + math.log1p(h) * 2.2 + destaque_topo + bonus_rank + (footprint - 1) * 1.4


def _escolher_classe_e_dimensoes(
    horas: float,
    rank: int,
    total: int,
    u_params: UrbanityParams,
    morfologia: Morphology,
    var: float,
    marco: bool,
    rng: np.random.Generator,
) -> tuple[int, int, BuildingClass, float]:
    """
    Define (fp_w, fp_d, building_class, altura_base) de forma contínua via `u_params.u`,
    eliminando saltos artificiais entre 99 e 100 jogos e integrando-se aos 3 anéis de densidade.
    """
    h = max(0.0, float(horas))
    u = u_params.u
    roll = float(rng.random())
    rank_frac = rank / max(total - 1, 1)

    # Limiar contínuo de horas para cada anel (cai suavemente conforme a cidade cresce)
    cut_core = 180.0 - 95.0 * u          # ~180h em Vila -> ~85h em Metrópole
    cut_mid = 34.0 - 20.0 * u            # ~34h em Vila -> ~14h em Metrópole
    cut_row = 5.5 - 3.6 * u              # ~5.5h em Vila -> ~1.9h em Metrópole

    # 1. ANEL NUCLEAR (Torres ou Palácios Horizontais)
    is_core = h >= cut_core or (rank_frac < 0.045 and h >= 42.0) or (rank == 0 and h >= 30.0)
    if is_core:
        # Em u baixo (Vila/Germinada), núcleos viram Palácios horizontais; em u alto, Torres + Palácios
        if roll < u_params.vertical_prob:
            fp = 5 if (h >= 480.0 or (rank == 0 and u >= 0.72)) else (4 if (h >= 160.0 or u >= 0.58) else 3)
            if not marco and 3 <= fp <= 4 and MORPHOLOGY_PROFILES[morfologia].allow_fp_jitter and rng.random() < 0.10 * var:
                fp += 1 if rng.random() < 0.5 else -1
            alt = altura_procedural(h, rank, fp, rank_mult=u_params.rank_height_mult) * u_params.height_mult
            alt = float(np.clip(alt, 5.2 + 3.0 * u, u_params.max_height_cap))
            return fp, fp, "tower", alt

        if h >= 460.0 or (rank == 0 and h >= 120.0):
            w, d = (5, 4) if roll < 0.65 else (5, 3)
        elif h >= 160.0:
            w, d = (5, 3) if roll < 0.45 else (4, 3)
        else:
            w, d = 4, 3
        alt_pal = float(np.clip(3.2 + math.log1p(h) * (0.24 + 0.10 * u), 3.1, min(6.6, u_params.max_height_cap)))
        return w, d, "palace", alt_pal

    # 2. ANEL MÉDIO (Complexos Horizontais ou Prédios Médios)
    is_mid = h >= cut_mid or rank_frac < (0.14 + 0.14 * u)
    if is_mid:
        if roll < u_params.vertical_prob * 0.90:
            fp = 3 if (h >= 65.0 or (u >= 0.68 and roll < 0.42)) else 2
            alt = altura_procedural(h, rank, fp, rank_mult=u_params.rank_height_mult * 0.8) * u_params.height_mult * 0.85
            alt = float(np.clip(alt, 3.6 + 1.4 * u, min(u_params.max_height_cap * 0.78, 18.0)))
            return fp, fp, "midrise", alt

        if h >= 80.0 and roll < 0.45:
            w, d = 4, 2
        elif h >= 28.0 and roll < 0.72:
            w, d = 3, 2
        else:
            w, d = 2, 2
        alt_comp = float(np.clip(2.2 + math.log1p(h) * 0.26, 2.2, min(4.6, u_params.max_height_cap)))
        return w, d, "compound", alt_comp

    # 3. TRANSIÇÃO MÉDIO-PERIFERIA (Conjuntos de Casas Geminadas ou Pequenos Prédios)
    is_row = h >= cut_row or rank_frac < (0.44 + 0.08 * (1.0 - u))
    if is_row:
        mid_spill = max(0.0, (u - 0.58) * 1.15)
        if roll < mid_spill:
            fp = 2 if (h >= 6.0 and roll < mid_spill * 0.45) else 1
            alt = altura_procedural(h, rank, fp, rank_mult=u_params.rank_height_mult * 0.5) * u_params.height_mult * 0.72
            return fp, fp, "midrise", float(np.clip(alt, 2.6, min(u_params.max_height_cap * 0.55, 8.5)))

        if h >= 14.0 and roll < 0.22 and u < 0.65:
            w = 4
        elif h >= 8.0 and roll < 0.48:
            w = 3
        else:
            w = 2
        alt_row = float(np.clip(1.60 + math.log1p(h) * 0.21, 1.55, 2.85))
        return w, 1, "rowhouse", alt_row

    # 4. PERIFERIA RESIDENCIAL (Casas Isoladas 1×1)
    alt_house = float(np.clip(1.15 + math.log1p(h) * 0.20, 1.15, 1.95))
    return 1, 1, "house", alt_house


def _preparar_registros_jogos(
    jogos_jogados: list[dict[str, Any]],
    probs_r8: np.ndarray,
    morfologia: Morphology,
    u_params: UrbanityParams,
    bp: UrbanOutput,
    n_marcos: int,
    rng: np.random.Generator,
) -> list[GameSpec]:
    total = len(jogos_jogados)
    var = float(bp.visual_variedade_arquitetonica)
    dens = float(bp.visual_densidade_predial)
    dens_marcos = float(bp.visual_densidade_marcos)

    profile = MORPHOLOGY_PROFILES[morfologia]
    registros: list[GameSpec] = []

    for rank, jogo in enumerate(jogos_jogados):
        horas = round(float(jogo.get("playtime_forever") or 0.0) / 60.0, 1)
        probs = probs_r8[rank]
        distrito: District = MAPA_R8_PARA_DISTRITO[int(np.argmax(probs))]
        marco = rank < n_marcos

        fp_w, fp_d, b_class, altura = _escolher_classe_e_dimensoes(
            horas, rank, total, u_params, morfologia, var, marco, rng
        )
        if marco and distrito == "esportes_corrida":
            h_norm = float(np.clip((math.log10(max(2.0, horas)) - 0.7) / 3.0, 0.0, 1.0))
            u_factor = 0.35 + 0.65 * float(u_params.u)
            escala_estadio = h_norm * u_factor
            fp_w = int(np.clip(round(5.0 + 8.0 * escala_estadio), 5, 13))
            fp_d = int(np.clip(round(fp_w / 1.42), 4, 9))
            b_class = "palace"
            altura = float(
                np.clip(
                    3.2 + math.log1p(max(0.0, horas)) * (0.28 + 0.10 * u_params.u),
                    3.2,
                    min(6.8, u_params.max_height_cap),
                )
            )
        fp = max(fp_w, fp_d)

        gap_medio = (
            profile.gap_factor
            * (GAP_BASE + (GAP_MAX - GAP_BASE) * (1.0 - dens))
            * float(np.clip(fp / 3.0, 0.5, 1.3))
        )
        if b_class == "rowhouse":
            gap_medio *= 0.65
        gap = int(math.floor(gap_medio)) + (1 if rng.random() < gap_medio - math.floor(gap_medio) else 0)
        gap = 0 if (marco and distrito == "esportes_corrida" and fp_w * fp_d >= 35) else min(gap, GAP_LIMITE)

        altura *= float(np.clip(1.0 + rng.normal(0.0, 0.08 * var), 0.85, 1.18))
        if marco and b_class in ("midrise", "tower"):
            altura *= 1.0 + MARCO_BONUS_ALTURA * dens_marcos
        altura = min(altura, u_params.max_height_cap)

        registros.append(
            GameSpec(
                jogo=jogo,
                horas=horas,
                distrito=distrito,
                conf=round(float(np.max(probs)), 4),
                fp=fp,
                gap=gap,
                altura=round(altura, 2),
                marco=marco,
                rho=0.5,
                fp_w=fp_w,
                fp_d=fp_d,
                building_class=b_class,
            )
        )

    return registros


def gerar_terreno_e_vias(
    raio: float,
    forma: Forma,
    n_backlog_celulas: int,
    ang_backlog: float,
    rng: np.random.Generator,
    use_avenues: bool = True,
) -> tuple[Geo, np.ndarray] | None:
    """Etapa 1 da tentativa: cria ilha, orla, malha viária, parques e reserva backlog."""
    fases = rng.uniform(0.0, 2.0 * math.pi, 12)
    geo = criar_geo(raio, forma, fases)
    grid = geo.terra.astype(np.int8)
    orla_mask = mascara_orla(geo.terra)
    grid[orla_mask] = ORLA

    tracar_malha_urbana(geo, grid, orla_mask, forma, rng, use_avenues=use_avenues)

    quadras_iniciais = extrair_quadras_terreno(grid)
    gerar_parques(geo, grid, quadras_iniciais, forma, rng)

    if not reservar_backlog(geo, grid, n_backlog_celulas, ang_backlog):
        return None
    return geo, grid


def _construir_tentativa(
    raio: float,
    registros: list[GameSpec],
    setores: dict[District, tuple[float, float]],
    forma: Forma,
    n_backlog_celulas: int,
    ang_backlog: float,
    seed: int,
    use_avenues: bool = True,
) -> tuple[Geo, np.ndarray, list[PlacedBuilding]] | None:
    rng = np.random.default_rng([seed, 17])
    terreno_res = gerar_terreno_e_vias(
        raio, forma, n_backlog_celulas, ang_backlog, rng, use_avenues=use_avenues
    )
    if terreno_res is None:
        return None
    geo, grid = terreno_res

    posicoes = alocar_predios(geo, grid, registros, setores, forma, rng)
    if posicoes is None:
        return None
    return geo, grid, posicoes


def gerar_cidade_com_urbanista(
    steam_id: str,
    persona_name: str,
    jogos_db: list[dict[str, Any]],
    usar_ruido_blueprint: bool = True,
) -> dict[str, Any]:
    """Pipeline principal: infere DNA + Blueprint, dimensiona a ilha por u contínuo e exporta JSON."""
    minutos = [float(g.get("playtime_forever") or 0.0) for g in jogos_db]
    jogados_idx = sorted((i for i in range(len(jogos_db)) if minutos[i] > 0.0), key=lambda i: -minutos[i])
    if not jogados_idx:
        raise ValueError("A biblioteca do jogador não possui jogos com tempo registrado.")

    jogos_jogados = [jogos_db[i] for i in jogados_idx]
    horas_jogadas = [minutos[i] / 60.0 for i in jogados_idx]
    n_backlog = len(jogos_db) - len(jogos_jogados)
    total = len(jogos_jogados)

    city_scale = classificar_porte_cidade(total)
    urbanidade = calcular_indice_urbanidade(total, horas_jogadas)
    u_params = interpolar_parametros_urbanidade(urbanidade)

    probs_r8 = inferir_probs_r8(jogos_jogados)
    urban_input = montar_urban_input_do_db(steam_id, probs_r8, jogos_jogados)
    bp: UrbanOutput = prever_blueprint(urban_input, usar_ruido=usar_ruido_blueprint)

    seed = seed_from_player(steam_id)
    rng = np.random.default_rng(seed)

    dens_marcos = float(bp.visual_densidade_marcos)
    n_backlog_celulas = min(n_backlog, max(32, int(round(total * 1.15)))) if n_backlog > 0 else 0
    n_marcos = int(round(dens_marcos * min(12.0, 1.0 + math.sqrt(max(total, 1)) / 3.0))) if total else 0

    morfologia, metricas = escolher_morfologia(
        bp,
        urban_input.genre_pct,
        urban_input.top20_district_weights,
        total,
    )

    registros = _preparar_registros_jogos(
        jogos_jogados, probs_r8, morfologia, u_params, bp, n_marcos, rng
    )

    def _area_estimada(r: GameSpec) -> float:
        if r.marco and r.fp_w * r.fp_d >= 35:
            return float((r.fp_w + 2) * (r.fp_d + 2))
        gx = r.gap
        gy = min(r.gap, 1) if r.fp_d == 1 and r.fp_w > 1 else r.gap
        return float((r.fp_w + gx) * (r.fp_d + gy))

    demanda: dict[District, float] = {d: 0.0 for d in DISTRICTS}
    for r in registros:
        demanda[r.distrito] += _area_estimada(r)
    soma_dem = sum(demanda.values()) or 1.0
    pesos = {
        d: max(0.04, 0.35 * float(urban_input.genre_pct.get(d, 0.0)) + 0.65 * demanda[d] / soma_dem)
        for d in DISTRICTS
    }
    setores = calcular_setores_angulares(pesos)
    forma = construir_forma(
        morfologia,
        metricas,
        bp,
        urban_input.genre_pct,
        setores,
        total,
        np.random.default_rng([seed, 23]),
        urbanidade=urbanidade,
    )

    for d in DISTRICTS:
        atribuir_rho([r for r in registros if r.distrito == d], float(bp.centralidade[d]), forma, rng)
    marcos = [r for r in registros if r.marco]
    if marcos:
        max(marcos, key=lambda r: (r.horas, r.fp_w * r.fp_d)).rho = 0.0

    d_menor = min(DISTRICTS, key=lambda d: pesos[d])
    ang_backlog = (setores[d_menor][0] + setores[d_menor][1]) * 0.5

    area_precisa = sum(_area_estimada(r) for r in registros) + n_backlog_celulas
    parcela_ruas = 0.28 if not u_params.use_avenues else 0.34
    parcela_parques = 0.085 * forma.naturalidade
    fill_alvo = max(0.24, (1.0 - parcela_ruas - parcela_parques) * 0.64)
    raio_necessario = math.sqrt(area_precisa / fill_alvo / math.pi)
    raio0 = max(u_params.min_radius, raio_necessario)

    resultado = None
    raio = raio0
    for tentativa in range(MAX_TENTATIVAS):
        raio = round(raio0 * (CRESCIMENTO_POR_TENTATIVA**tentativa), 1)
        resultado = _construir_tentativa(
            raio,
            registros,
            setores,
            forma,
            n_backlog_celulas,
            ang_backlog,
            seed,
            use_avenues=u_params.use_avenues,
        )
        if resultado is not None:
            break
    if resultado is None:
        raise RuntimeError("Não foi possível acomodar todos os jogos na ilha.")

    geo, grid, posicoes = resultado

    predios: list[dict[str, Any]] = []
    for placed in sorted(posicoes, key=lambda p: -p.spec.horas):
        reg = placed.spec
        jogo = reg.jogo
        altura_out = placed.altura if placed.altura > 0 else reg.altura
        predios.append(
            {
                "appid": int(jogo["appid"]),
                "name": str(jogo.get("name", f"App {jogo['appid']}")),
                "hours": reg.horas,
                "district": reg.distrito,
                "district_label": DISPLAY_NAMES[reg.distrito],
                "district_confidence": reg.conf,
                "x": placed.x,
                "y": placed.y,
                "width": int(placed.w),
                "depth": int(placed.d),
                "footprint": int(placed.footprint),
                "building_class": reg.building_class,
                "height": altura_out,
                "facing": int(placed.facing),
                "is_landmark": bool(reg.marco),
                "paleta_shift": round(float(bp.paleta_shift[reg.distrito]), 4),
            }
        )

    distritos_info = {
        d: {
            "label": DISPLAY_NAMES[d],
            "weight": round(float(urban_input.genre_pct[d]), 4),
            "centralidade": round(float(bp.centralidade[d]), 4),
            "paleta_shift": round(float(bp.paleta_shift[d]), 4),
            "angle_start": round(setores[d][0], 4),
            "angle_end": round(setores[d][1], 4),
        }
        for d in DISTRICTS
    }

    return {
        "steam_id": steam_id,
        "player": persona_name,
        "seed": seed,
        "city_scale": city_scale,
        "city_scale_label": CITY_SCALE_LABELS[city_scale],
        "urbanity": round(urbanidade, 4),
        "morphology": forma.morfologia,
        "morphology_label": MORPHOLOGY_LABELS[forma.morfologia],
        "grid_size": geo.G,
        "radius": raio,
        "buildings_count": len(predios),
        "backlog_count": n_backlog,
        "dna": {d: round(float(urban_input.genre_pct[d]), 4) for d in DISTRICTS},
        "urban_blueprint": bp.model_dump(),
        "districts": distritos_info,
        "grid_legend": {
            "0": "agua",
            "1": "terreno",
            "2": "rua_local",
            "3": "avenida",
            "4": "praca_civica",
            "5": "parque",
            "6": "backlog",
            "7": "orla",
        },
        "grid": grid.tolist(),
        "buildings": predios,
    }
