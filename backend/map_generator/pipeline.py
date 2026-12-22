"""Orquestração completa da geração da cidade SteamCity e serialização do JSON final."""

import logging
import math
from typing import Any

import numpy as np

logger = logging.getLogger(__name__)

from ml.urbanista_net import (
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
    CLASS_HEIGHT_PROFILES,
    CRESCIMENTO_POR_TENTATIVA,
    FOOTPRINT_TIERS_BY_ID,
    FootprintTierConfig,
    Forma,
    GAP_BASE,
    GAP_LIMITE,
    GAP_MAX,
    GameSpec,
    Geo,
    MAPA_R8_PARA_DISTRITO,
    MARCO_BONUS_ALTURA,
    MARGEM_SUPERQUADRA,
    MAX_TENTATIVAS,
    MORPHOLOGY_LABELS,
    MORPHOLOGY_PROFILES,
    Morphology,
    OCUPACAO_REALISTA_ILHA,
    ORLA,
    PlacedBuilding,
    UrbanityParams,
    calcular_indice_urbanidade,
    classificar_porte_cidade,
    interpolar_parametros_urbanidade,
    limites_pegada_tier,
    obter_tier_por_horas,
)
from .dna_inference import inferir_probs_r8
from .geometry import calcular_setores_angulares, construir_forma, criar_geo, escolher_morfologia
from .grid_ops import extrair_quadras_terreno, mascara_orla
from .metrics import calcular_metricas_urbanas
from .placement import alocar_predios, atribuir_rho
from .roads import montar_superblock_spec, tracar_esqueleto_arterial, tracar_malha_urbana
from .zoning import gerar_parques, reservar_backlog


def footprint_por_horas(horas: float, rank_idx: int = 0, total_jogos: int = 1) -> int:
    """Retorna o lado mínimo ideal da faixa F0–F8 correspondente às horas jogadas."""
    del rank_idx, total_jogos
    cfg = obter_tier_por_horas(horas)
    fp_lo, _, _ = limites_pegada_tier(cfg, horas)
    return fp_lo


def calcular_fator_conta(total_jogos: int) -> float:
    """Calcula FatorConta suave baseado no total de jogos da conta, com clamp em [0.85, 1.50]."""
    n = max(1.0, float(total_jogos))
    progresso = (math.log10(n) - math.log10(20.0)) / (math.log10(4000.0) - math.log10(20.0))
    return float(np.clip(0.85 + 0.65 * progresso, 0.85, 1.50))


def altura_procedural(
    horas: float,
    urbanidade: float,
    fator_conta: float = 1.0,
) -> float:
    """
    Calcula H_base apenas pelas horas jogadas + urbanidade, multiplicado por FatorConta
    (totalmente desacoplado da pegada `fp`).
    """
    h = max(0.0, float(horas))
    u = float(np.clip(urbanidade, 0.0, 1.0))
    escala_u = 0.52 + 0.58 * (u**0.85)
    curva_horas = 1.15 + math.log1p(h) * 1.65 + (math.log1p(h / 25.0) ** 1.65) * 1.45
    return curva_horas * escala_u * float(fator_conta)


def _progresso_dentro_da_faixa(horas: float, cfg: FootprintTierConfig) -> float:
    """Calcula a posição normalizada [0, 1] das horas dentro da faixa declarativa."""
    h = max(0.0, float(horas))
    if math.isfinite(cfg.max_hours) and cfg.max_hours > cfg.min_hours:
        num = math.log1p(h) - math.log1p(cfg.min_hours)
        den = max(1e-6, math.log1p(cfg.max_hours) - math.log1p(cfg.min_hours))
        return float(np.clip(num / den, 0.0, 1.0))
    if cfg.log2_growth_mult > 0.0:
        x_log = math.log2(h / cfg.log2_anchor_hours + 1.0) * cfg.log2_growth_mult
        return float(np.clip(x_log - math.floor(x_log), 0.0, 1.0))
    return 0.0


def _gerar_intencao_porte(
    horas_exatas: float,
    distrito: District,
    u_params: UrbanityParams,
    var: float,
    marco: bool,
    rng: np.random.Generator,
) -> tuple[FootprintTierConfig, int, int, int, int, BuildingClass]:
    """
    Gera a intenção de porte horizontal a partir da tabela F0–F8:
    retorna (tier_cfg, fp_w, fp_d, min_fp_w, min_fp_d, building_class).
    """
    cfg = obter_tier_por_horas(horas_exatas)
    fp_lo, fp_hi, fb_lo = limites_pegada_tier(cfg, horas_exatas)

    r_w = float(rng.random())
    r_asp = float(rng.random())
    r_vert = float(rng.random())
    r_alt = float(rng.random())

    t_tier = _progresso_dentro_da_faixa(horas_exatas, cfg)
    peso_rng = 0.30 + 0.25 * var
    mix_w = (1.0 - peso_rng) * t_tier + peso_rng * r_w
    fp_w = int(np.clip(round(fp_lo + (fp_hi - fp_lo) * mix_w), fp_lo, fp_hi))

    forcar_estadio = marco and distrito == "esportes_corrida" and cfg.base_max >= 5
    eh_vertical = (not forcar_estadio) and (r_vert < cfg.vertical_weight * u_params.vertical_prob)

    asp_lo = 0.85 if eh_vertical else cfg.aspect_min
    asp_hi = 1.00 if eh_vertical else cfg.aspect_max
    aspect = asp_lo + (asp_hi - asp_lo) * r_asp
    fp_d = int(np.clip(round(fp_w * aspect), fp_lo, fp_w))

    usa_alt_residencial = cfg.horizontal_class == "house" and fp_w >= 2 and fp_d == 1
    usa_alt_variedade = cfg.horizontal_class != "house" and (not forcar_estadio) and r_alt < 0.28 * var and fp_d <= 3
    classe_horizontal = cfg.alt_horizontal_class if (usa_alt_residencial or usa_alt_variedade) else cfg.horizontal_class
    b_class: BuildingClass = cfg.vertical_class if eh_vertical else ("palace" if forcar_estadio else classe_horizontal)

    min_fp_w = int(np.clip(math.floor(fp_w * 0.68), fb_lo, fp_w))
    min_fp_d = int(np.clip(math.floor(fp_d * 0.68), fb_lo, min(fp_d, min_fp_w)))

    return cfg, fp_w, fp_d, min_fp_w, min_fp_d, b_class


def _preparar_registros_jogos(
    jogos_jogados: list[dict[str, Any]],
    probs_r8: np.ndarray,
    morfologia: Morphology,
    u_params: UrbanityParams,
    bp: UrbanOutput,
    n_marcos: int,
    rng: np.random.Generator,
    total_conta: int | None = None,
) -> list[GameSpec]:
    total = total_conta if total_conta is not None else len(jogos_jogados)
    fator_conta = calcular_fator_conta(total)
    var = float(bp.visual_variedade_arquitetonica)
    dens = float(bp.visual_densidade_predial)
    dens_marcos = float(bp.visual_densidade_marcos)

    profile = MORPHOLOGY_PROFILES[morfologia]
    registros: list[GameSpec] = []

    for rank, jogo in enumerate(jogos_jogados):
        minutos_jogo = max(0.0, float(jogo.get("playtime_forever") or 0.0))
        horas_exatas = minutos_jogo / 60.0
        horas_exibicao = round(horas_exatas, 2) if 0.0 < horas_exatas < 0.1 else round(horas_exatas, 1)

        probs = probs_r8[rank]
        distrito: District = MAPA_R8_PARA_DISTRITO[int(np.argmax(probs))]
        marco = (minutos_jogo > 0.0) and (rank < n_marcos)

        tier_cfg, fp_w, fp_d, min_fp_w, min_fp_d, b_class = _gerar_intencao_porte(
            horas_exatas, distrito, u_params, var, marco, rng
        )
        fp = max(fp_w, fp_d)

        gap_medio = (
            profile.gap_factor
            * (GAP_BASE + (GAP_MAX - GAP_BASE) * (1.0 - dens))
            * float(np.clip(fp / 4.0, 0.45, 1.35))
        )
        if b_class == "rowhouse":
            gap_medio *= 0.65
        gap = int(math.floor(gap_medio)) + (1 if rng.random() < gap_medio - math.floor(gap_medio) else 0)
        gap = 0 if (marco and distrito == "esportes_corrida" and fp_w * fp_d >= 35) else min(gap, GAP_LIMITE)

        h_base = altura_procedural(horas_exatas, u_params.u, fator_conta)
        mult_c, h_min_c, h_max_c = CLASS_HEIGHT_PROFILES[b_class]
        altura = float(np.clip(h_base * mult_c, h_min_c, h_max_c))
        altura *= float(np.clip(1.0 + rng.normal(0.0, 0.08 * var), 0.85, 1.18))
        teto_classe = h_max_c * (1.0 + MARCO_BONUS_ALTURA * dens_marcos) if (marco and b_class in ("midrise", "tower")) else h_max_c
        if marco and b_class in ("midrise", "tower"):
            altura *= 1.0 + MARCO_BONUS_ALTURA * dens_marcos

        teto_altura = min(u_params.max_height_cap, teto_classe)
        if tier_cfg.height_cap is not None:
            teto_altura = min(teto_altura, tier_cfg.height_cap)
        altura = float(np.clip(altura, min(h_min_c, teto_altura), teto_altura))

        registros.append(
            GameSpec(
                jogo=jogo,
                horas=horas_exibicao,
                distrito=distrito,
                conf=round(float(np.max(probs)), 4),
                fp=fp,
                gap=gap,
                altura=round(altura, 2),
                marco=marco,
                rho=0.5,
                fp_w=fp_w,
                fp_d=fp_d,
                min_fp_w=min_fp_w,
                min_fp_d=min_fp_d,
                tier_id=tier_cfg.tier_id,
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
    registros: list[GameSpec] | None = None,
    somente_esqueleto: bool = False,
) -> tuple[Geo, np.ndarray] | None:
    """
    Etapa 1 da tentativa: cria ilha, orla e esqueleto arterial (ou malha completa se
    `somente_esqueleto=False`, preservando compatibilidade com chamadas isoladas).
    """
    fases = rng.uniform(0.0, 2.0 * math.pi, 12)
    geo = criar_geo(raio, forma, fases)
    grid = geo.terra.astype(np.int8)
    orla_mask = mascara_orla(geo.terra)
    grid[orla_mask] = ORLA

    lados = sorted((max(r.fp_w, r.fp_d) for r in registros), reverse=True) if registros else []
    max_lot_side = lados[0] if lados else 0
    limiar_mega = max(12, max_lot_side - 3)
    lados_inter = [s for s in lados if forma.lado_quadra < s < limiar_mega]
    mid_lot_side = max(lados_inter, default=0)
    n_mega_lots = sum(1 for s in lados if s >= limiar_mega)
    sb_spec = montar_superblock_spec(
        forma,
        max_lot_side=max_lot_side,
        mid_lot_side=mid_lot_side,
        n_mega_lots=n_mega_lots,
    )

    if somente_esqueleto:
        tracar_esqueleto_arterial(
            geo,
            grid,
            orla_mask,
            forma,
            rng,
            use_avenues=use_avenues,
            superblock_spec=sb_spec,
        )
        return geo, grid

    tracar_malha_urbana(
        geo,
        grid,
        orla_mask,
        forma,
        rng,
        use_avenues=use_avenues,
        superblock_spec=sb_spec,
    )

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
    exigir_todos: bool = True,
) -> tuple[Geo, np.ndarray, list[PlacedBuilding]] | None:
    rng = np.random.default_rng([seed, 17])
    terreno_res = gerar_terreno_e_vias(
        raio,
        forma,
        n_backlog_celulas,
        ang_backlog,
        rng,
        use_avenues=use_avenues,
        registros=registros,
        somente_esqueleto=True,
    )
    if terreno_res is None:
        return None
    geo, grid = terreno_res
    orla_mask = grid == ORLA

    posicoes = alocar_predios(
        geo,
        grid,
        registros,
        setores,
        forma,
        rng,
        exigir_todos=exigir_todos,
        orla_mask=orla_mask,
        subdividir_sobras=True,
        gerar_parques_pos_macro=True,
        n_backlog_celulas=n_backlog_celulas,
        ang_backlog=ang_backlog,
    )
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
    if not jogos_db:
        raise ValueError("A biblioteca do jogador não possui jogos para gerar a cidade.")

    minutos = [max(0.0, float(g.get("playtime_forever") or 0.0)) for g in jogos_db]
    if not any(m > 0.0 for m in minutos):
        raise ValueError("A biblioteca do jogador não possui jogos com tempo registrado.")

    ordem_idx = sorted(range(len(jogos_db)), key=lambda i: (-minutos[i], i))
    jogos_ordenados = [jogos_db[i] for i in ordem_idx]
    horas_jogadas = [minutos[i] / 60.0 for i in ordem_idx if minutos[i] > 0.0]
    total_jogados = len(horas_jogadas)
    n_backlog = len(jogos_db) - total_jogados
    total_conta = len(jogos_ordenados)

    city_scale = classificar_porte_cidade(total_jogados)
    urbanidade = calcular_indice_urbanidade(total_jogados, horas_jogadas)
    u_params = interpolar_parametros_urbanidade(urbanidade)

    probs_r8 = inferir_probs_r8(jogos_ordenados)
    urban_input = montar_urban_input_do_db(steam_id, probs_r8, jogos_ordenados)
    bp: UrbanOutput = prever_blueprint(urban_input, usar_ruido=usar_ruido_blueprint)

    seed = seed_from_player(steam_id)
    rng = np.random.default_rng(seed)

    dens_marcos = float(bp.visual_densidade_marcos)
    n_backlog_celulas = 0
    n_marcos = (
        int(round(dens_marcos * min(12.0, 1.0 + math.sqrt(max(total_jogados, 1)) / 3.0)))
        if total_jogados
        else 0
    )

    morfologia, metricas = escolher_morfologia(
        bp,
        urban_input.genre_pct,
        urban_input.top20_district_weights,
        total_jogados,
    )

    registros = _preparar_registros_jogos(
        jogos_ordenados,
        probs_r8,
        morfologia,
        u_params,
        bp,
        n_marcos,
        rng,
        total_conta=total_conta,
    )

    def _area_estimada(r: GameSpec) -> float:
        gx = 0 if r.tier_id in ("F0", "F1", "F2") else r.gap
        gy = 0 if r.tier_id in ("F0", "F1", "F2") else (min(r.gap, 1) if r.fp_d == 1 and r.fp_w > 1 else r.gap)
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
        total_jogados,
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

    area_precisa = sum(_area_estimada(r) for r in registros) + float(n_backlog_celulas)
    fator_parques = MORPHOLOGY_PROFILES[forma.morfologia].park_area_factor * forma.naturalidade
    ocupacao_realista = float(
        np.clip(
            (OCUPACAO_REALISTA_ILHA + 0.14) * (1.0 - fator_parques) + (0.02 if not u_params.use_avenues else 0.0),
            0.42,
            0.56,
        )
    )
    raio_necessario = math.sqrt((area_precisa / ocupacao_realista) / math.pi)
    max_lado_demanda = max((max(r.fp_w, r.fp_d) for r in registros), default=0)
    raio_min_superquadra = (
        (max_lado_demanda + MARGEM_SUPERQUADRA) * 1.18 + 8.0
        if max_lado_demanda > forma.lado_quadra
        else 0.0
    )
    raio0 = max(u_params.min_radius, raio_necessario, raio_min_superquadra)

    resultado = None
    raio = round(raio0, 1)
    tentativas_crescimento = 0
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
            exigir_todos=True,
        )
        if resultado is not None:
            tentativas_crescimento = tentativa
            break

    if resultado is None:
        tentativas_crescimento = MAX_TENTATIVAS
        resultado = _construir_tentativa(
            raio,
            registros,
            setores,
            forma,
            n_backlog_celulas,
            ang_backlog,
            seed,
            use_avenues=u_params.use_avenues,
            exigir_todos=False,
        )
    if resultado is None or not resultado[2]:
        logger.error(
            "Falha de alocação para %s após %d tentativas de crescimento de raio (raio=%.1f, %d jogos sem alocação).",
            steam_id,
            tentativas_crescimento,
            raio,
            len(registros),
        )
        raise RuntimeError("Não foi possível acomodar todos os jogos na ilha.")

    geo, grid, posicoes = resultado
    jogos_sem_alocacao = max(0, len(registros) - len(posicoes))
    if jogos_sem_alocacao > 0:
        logger.warning(
            "Alocação parcial para %s (raio=%.1f): %d tentativa(s) de crescimento de raio, %d jogo(s) sem alocação (%d/%d alocados).",
            steam_id,
            raio,
            tentativas_crescimento,
            jogos_sem_alocacao,
            len(posicoes),
            len(registros),
        )
    else:
        logger.info(
            "Alocação concluída para %s (raio=%.1f): %d tentativa(s) de crescimento de raio, %d jogo(s) sem alocação (%d/%d alocados).",
            steam_id,
            raio,
            tentativas_crescimento,
            0,
            len(posicoes),
            len(registros),
        )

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
                "tier_id": reg.tier_id,
                "district": reg.distrito,
                "district_label": DISPLAY_NAMES[reg.distrito],
                "district_confidence": reg.conf,
                "x": placed.x,
                "y": placed.y,
                "width": int(placed.w),
                "depth": int(placed.d),
                "footprint": int(placed.footprint),
                "ideal_width": int(reg.fp_w),
                "ideal_depth": int(reg.fp_d),
                "min_width": int(reg.min_fp_w),
                "min_depth": int(reg.min_fp_d),
                "building_class": reg.building_class,
                "height": altura_out,
                "facing": int(placed.facing),
                "adjacent_left": bool(placed.adjacent_left),
                "adjacent_right": bool(placed.adjacent_right),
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

    resultado_dict = {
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
    quality_metrics = calcular_metricas_urbanas(resultado_dict)
    resultado_dict["quality_metrics"] = quality_metrics
    logger.info(
        "Métricas %s: vias=%.1f%% lotes=%.1f%% parques=%.1f%% ocioso=%.1f%% dead_ends=%d ideal=%.1f%% row=%.1f%%",
        steam_id,
        quality_metrics["vias_pct"],
        quality_metrics["lotes_pct"],
        quality_metrics["parques_pct"],
        quality_metrics["ocioso_pct"],
        quality_metrics["dead_ends"],
        quality_metrics["ideal_pct"],
        quality_metrics["rowhouse_grouped_pct"],
    )
    return resultado_dict
