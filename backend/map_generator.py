import math
import random
import re


FAIXAS = [
    {"id": 1, "min": 1, "max": 5, "lote": 1},
    {"id": 2, "min": 6, "max": 20, "lote": 1},
    {"id": 3, "min": 21, "max": 59, "lote": 1},
    {"id": 4, "min": 60, "max": 119, "lote": 2},
    {"id": 5, "min": 120, "max": 359, "lote": 2},
    {"id": 6, "min": 360, "max": 899, "lote": 3},
    {"id": 7, "min": 900, "max": 2399, "lote": 3},
    {"id": 8, "min": 2400, "max": 5999, "lote": 4},
    {"id": 9, "min": 6000, "max": 59999, "lote": 4},
    {"id": 10, "min": 60000, "max": math.inf, "lote": 5},
]


def classificar_faixa(minutos: int) -> dict:
    for f in FAIXAS:
        if f["min"] <= minutos <= f["max"]:
            return f
    return FAIXAS[0] if minutos < 1 else FAIXAS[-1]


def parsear_log_steam(texto_log: str, nome_padrao: str = "Jogador") -> dict:
    """Converte o log no formato 'tempo - qtdx' em lista de jogos classificados."""
    jogador = nome_padrao
    lendo_horas = False
    jogos: list[dict] = []

    for linha_bruta in texto_log.splitlines():
        linha = linha_bruta.strip()
        if not linha:
            continue

        m_player = re.search(r"player\s*:\s*(.+)$", linha, re.IGNORECASE)
        if m_player:
            jogador = m_player.group(1).strip()
            continue

        if re.search(r"hora", linha, re.IGNORECASE) and not re.match(r"^\d+\s*[-:]", linha):
            lendo_horas = True
            continue

        m_item = re.match(r"^(\d+(?:[.,]\d+)?)\s*[-:]\s*(\d+)\s*x?", linha, re.IGNORECASE)
        if not m_item:
            continue

        valor = float(m_item.group(1).replace(",", "."))
        freq = int(m_item.group(2))
        if valor <= 0 or freq <= 0:
            continue

        minutos = round(valor * 60) if lendo_horas else round(valor)
        faixa = classificar_faixa(minutos)

        for _ in range(freq):
            jogos.append(
                {
                    "minutes": minutos,
                    "is_hour_entry": lendo_horas,
                    "tier_id": faixa["id"],
                    "lote": faixa["lote"],
                }
            )

    return {"player": jogador, "games": jogos}


def calcular_raio_mapa(
    num_jogos: int,
    area_construcao_m2: int | None = None,
    area_media_por_jogo: float = 3.2,
    fator_folga: float = 1.65,
    area_base_minima: float = 55.0,
    taxa_terreno_util: float = 0.62,
) -> int:
    if area_construcao_m2 is not None:
        area_jogos = max(1, area_construcao_m2)
    else:
        area_jogos = max(1, num_jogos) * area_media_por_jogo

    area_alvo = area_jogos * fator_folga + area_base_minima
    raio = math.ceil(math.sqrt(area_alvo / (taxa_terreno_util * math.pi)))
    return max(11, raio)


def gerar_mapa_terreno(
    num_jogos: int,
    curva: float,
    id_identificador: str | int,
    area_construcao_m2: int | None = None,
    fator_folga: float = 1.65,
) -> list[list[int]]:
    """
    Gera matriz 2D em ilha circular com malha viária orgânica e aleatória:
      -1 = fora da ilha
       0 = terreno livre / lote (1 m²)
       1 = rua secundária / quarteirão (1 m²)
       2 = anel viário / coletora (1 m²)
       3 = avenida arterial / rotatória (1 m²)
    """
    rng = random.Random(str(id_identificador))
    curva = max(0.0, min(1.0, curva))
    num_jogos = max(1, num_jogos)

    raio = calcular_raio_mapa(
        num_jogos=num_jogos,
        area_construcao_m2=area_construcao_m2,
        fator_folga=fator_folga,
    )
    lado = raio * 2 + 3
    centro = lado // 2

    # 1) Centro viário deslocado aleatoriamente (quebra a simetria fixa no meio)
    hub_x = rng.uniform(-raio * 0.22, raio * 0.22)
    hub_y = rng.uniform(-raio * 0.22, raio * 0.22)

    # 2) Rotatória central (~65% de chance) e anéis viários parciais
    tem_rotatoria = rng.random() < 0.65
    raio_rotatoria = rng.uniform(4.2, min(7.5, raio * 0.34)) if tem_rotatoria else 0.0

    aneis: list[tuple[float, float, float]] = []
    if raio >= 18:
        qtd_aneis = rng.choice([0, 1, 1, 2])
        for i in range(qtd_aneis):
            r_anel = raio * rng.uniform(0.48 + i * 0.20, 0.62 + i * 0.18)
            ang_inicio = rng.uniform(0, math.tau)
            arco = rng.uniform(math.pi * 0.85, math.tau)  # Anel completo ou parcial
            aneis.append((r_anel, ang_inicio, arco))

    # 3) Avenidas radiais em ângulos aleatórios (2 a 5 braços)
    qtd_arteriais = rng.randint(2, 5)
    ang_base = rng.uniform(0, math.tau)
    arteriais: list[tuple[float, float]] = []
    for i in range(qtd_arteriais):
        ang = ang_base + (i * math.tau / qtd_arteriais) + rng.uniform(-0.35, 0.35)
        largura_meia = rng.uniform(0.95, 1.35)
        arteriais.append((ang, largura_meia))

    # 4) Malha secundária rotacionada e com espaçamento independente por eixo
    rot_grade = rng.uniform(0, math.pi / 2)
    cos_r, sin_r = math.cos(rot_grade), math.sin(rot_grade)
    passo_x = rng.uniform(8.0, 11.5)
    passo_y = rng.uniform(8.0, 11.5)
    off_x = rng.uniform(0, passo_x)
    off_y = rng.uniform(0, passo_y)

    # 5) Deformação dupla controlada por `curva`
    amp1 = curva * rng.uniform(2.0, 3.4)
    amp2 = curva * rng.uniform(0.8, 1.6)
    f1x, f1y = rng.uniform(0.08, 0.14), rng.uniform(0.08, 0.14)
    f2x, f2y = rng.uniform(0.16, 0.24), rng.uniform(0.16, 0.24)
    p1x, p1y = rng.uniform(0, math.tau), rng.uniform(0, math.tau)
    p2x, p2y = rng.uniform(0, math.tau), rng.uniform(0, math.tau)

    # Seed para quebrar alguns trechos de ruas secundárias aleatoriamente
    seed_quebra = rng.randint(1, 9999)

    def celula_quebrada(bx: int, by: int, eixo: int) -> bool:
        h = (bx * 73856093 ^ by * 19349663 ^ (eixo + seed_quebra) * 83492791) & 0xFFFF
        return (h % 100) < 28  # ~28% dos trechos secundários são omitidos

    mapa = [[-1 for _ in range(lado)] for _ in range(lado)]

    for y in range(lado):
        for x in range(lado):
            dx = x - centro
            dy = y - centro

            if math.hypot(dx, dy) > raio:
                continue

            # Distorção suave para gerar curvas orgânicas
            wx = dx + amp1 * math.sin(f1y * dy + p1x) + amp2 * math.cos(f2x * dx + p2x)
            wy = dy + amp1 * math.sin(f1x * dx + p1y) + amp2 * math.cos(f2y * dy + p2y)

            # Coordenadas relativas ao hub viário
            hx = wx - hub_x
            hy = wy - hub_y
            dist_hub = math.hypot(hx, hy)
            ang_hub = math.atan2(hy, hx) % math.tau

            # A) Rotatória central
            if tem_rotatoria and abs(dist_hub - raio_rotatoria) <= 1.05:
                mapa[y][x] = 3
                continue

            # B) Avenidas arteriais radiais (saem da borda da rotatória ou do hub)
            eh_arterial = False
            if (not tem_rotatoria) or (dist_hub >= raio_rotatoria - 0.5):
                for ang, meia_larg in arteriais:
                    # Projeção no raio que sai do hub na direção `ang`
                    ca, sa = math.cos(ang), math.sin(ang)
                    proj_frente = hx * ca + hy * sa
                    dist_reta = abs(-hx * sa + hy * ca)
                    if proj_frente >= (raio_rotatoria - 0.6 if tem_rotatoria else -0.5) and dist_reta <= meia_larg:
                        eh_arterial = True
                        break
            if eh_arterial:
                mapa[y][x] = 3
                continue

            # C) Anéis viários parciais ou completos
            eh_anel = False
            for r_anel, ang_ini, arco in aneis:
                if abs(dist_hub - r_anel) <= 0.72:
                    delta_ang = (ang_hub - ang_ini) % math.tau
                    if delta_ang <= arco:
                        eh_anel = True
                        break
            if eh_anel:
                mapa[y][x] = 2
                continue

            # D) Malha secundária rotacionada (não cruza dentro da rotatória)
            if tem_rotatoria and dist_hub < raio_rotatoria - 1.1:
                mapa[y][x] = 0
                continue

            gx = wx * cos_r - wy * sin_r + off_x
            gy = wx * sin_r + wy * cos_r + off_y

            bx = math.floor(gx / passo_x)
            by = math.floor(gy / passo_y)
            mx = gx - bx * passo_x
            my = gy - by * passo_y

            eh_rua_x = (mx < 1.05) and not celula_quebrada(bx, by, 1)
            eh_rua_y = (my < 1.05) and not celula_quebrada(bx, by, 2)

            mapa[y][x] = 1 if (eh_rua_x or eh_rua_y) else 0

    return mapa


def _bloco_livre(mapa: list[list[int]], ocupado: list[list[bool]], x: int, y: int, k: int) -> bool:
    for dy in range(k):
        linha_m = mapa[y + dy]
        linha_o = ocupado[y + dy]
        for dx in range(k):
            if linha_m[x + dx] != 0 or linha_o[x + dx]:
                return False
    return True


def _toca_estrada(mapa: list[list[int]], x: int, y: int, k: int) -> bool:
    lado = len(mapa)
    for dx in range(k):
        if y - 1 >= 0 and mapa[y - 1][x + dx] >= 1:
            return True
        if y + k < lado and mapa[y + k][x + dx] >= 1:
            return True
    for dy in range(k):
        if x - 1 >= 0 and mapa[y + dy][x - 1] >= 1:
            return True
        if x + k < lado and mapa[y + dy][x + k] >= 1:
            return True
    return False


def _tem_folga_ao_redor(
    ocupado: list[list[bool]],
    x: int,
    y: int,
    k: int,
    margem: int,
) -> bool:
    """Verifica se existe uma borda livre de `margem` células ao redor do lote."""
    lado = len(ocupado)
    y0 = max(0, y - margem)
    y1 = min(lado, y + k + margem)
    x0 = max(0, x - margem)
    x1 = min(lado, x + k + margem)
    for yy in range(y0, y1):
        linha = ocupado[yy]
        for xx in range(x0, x1):
            if linha[xx]:
                return False
    return True


def alocar_construcoes(
    mapa: list[list[int]],
    jogos: list[dict],
    id_identificador: str | int,
) -> tuple[list[dict], int]:
    """
    Aloca lotes 5×5 até 1×1 com zoneamento radial e espalhamento suburbano:
      - 5×5 e 4×4 no centro;
      - 3×3 no anel intermediário;
      - 2×2 e 1×1 na faixa externa, espalhados com respiro entre lotes.
    """
    rng = random.Random(f"lotes_{id_identificador}")
    lado = len(mapa)
    centro = (lado - 1) / 2.0
    raio_mapa = (lado - 3) / 2.0
    ocupado = [[False] * lado for _ in range(lado)]

    jogos_ordenados = sorted(jogos, key=lambda g: (g["lote"], g["minutes"]), reverse=True)
    construcoes: list[dict] = []
    predios_maiores: list[tuple[float, float, int]] = []  # (cx, cy, lote)
    nao_alocados = 0

    alvo_radial = {
        5: 0.05 * raio_mapa,
        4: 0.16 * raio_mapa,
        3: 0.38 * raio_mapa,
        2: 0.76 * raio_mapa,
        1: 0.92 * raio_mapa,
    }

    def perto_de_predio_maior(cx: float, cy: float, k_atual: int) -> bool:
        for tx, ty, k_outro in predios_maiores:
            dist = math.hypot(cx - tx, cy - ty)
            if k_atual == 1:
                # 1×1 evita ficar colada em 5×5, 4×4 e 3×3
                limite = k_outro * 1.15 + (3.2 if k_outro >= 4 else 2.0)
                if dist < limite:
                    return True
            elif k_atual == 2 and k_outro >= 3:
                limite = k_outro * 0.95 + (2.4 if k_outro >= 4 else 1.2)
                if dist < limite:
                    return True
        return False

    for k in (5, 4, 3, 2, 1):
        jogos_k = [g for g in jogos_ordenados if g["lote"] == k]
        if not jogos_k:
            continue

        dist_ideal = alvo_radial[k]
        candidatos_prioritarios: list[tuple[int, float, int, int]] = []
        candidatos_fallback: list[tuple[int, float, int, int]] = []

        for y in range(lado - k + 1):
            for x in range(lado - k + 1):
                if not _bloco_livre(mapa, ocupado, x, y, k):
                    continue

                cx = x + (k - 1) / 2.0
                cy = y + (k - 1) / 2.0
                dist = math.hypot(cx - centro, cy - centro)
                toca = 0 if _toca_estrada(mapa, x, y, k) else 1

                # Ruído maior para 1×1 e 2×2 distribui pelos 360° em vez de aglomerar num canto
                ruido = rng.uniform(0, 10.0 if k == 1 else (7.5 if k == 2 else 2.2))
                score = abs(dist - dist_ideal) + ruido

                escondida = (k <= 2) and perto_de_predio_maior(cx, cy, k)
                item = (toca, score, x, y)
                if escondida:
                    candidatos_fallback.append(item)
                else:
                    candidatos_prioritarios.append(item)

        candidatos_prioritarios.sort(key=lambda it: (it[0], it[1]))
        candidatos_fallback.sort(key=lambda it: (it[0], it[1]))
        candidatos = candidatos_prioritarios + candidatos_fallback

        # Passadas de margem decrescente: primeiro tenta alocar bem espalhado, depois relaxa
        margens = (2, 1, 0) if k == 1 else ((1, 0) if k == 2 else (0,))
        pendentes = list(jogos_k)

        for margem in margens:
            if not pendentes:
                break

            restantes: list[dict] = []
            idx_cand = 0

            for jogo in pendentes:
                alocado = False
                while idx_cand < len(candidatos):
                    _, _, x, y = candidatos[idx_cand]
                    idx_cand += 1
                    if not _bloco_livre(mapa, ocupado, x, y, k):
                        continue
                    if margem > 0 and not _tem_folga_ao_redor(ocupado, x, y, k, margem):
                        continue

                    for dy in range(k):
                        for dx in range(k):
                            ocupado[y + dy][x + dx] = True

                    if k >= 3:
                        predios_maiores.append((x + (k - 1) / 2.0, y + (k - 1) / 2.0, k))

                    construcoes.append(
                        {
                            "x": x,
                            "y": y,
                            "lote": k,
                            "tier_id": jogo["tier_id"],
                            "minutes": jogo["minutes"],
                            "is_hour_entry": jogo["is_hour_entry"],
                        }
                    )
                    alocado = True
                    break

                if not alocado:
                    restantes.append(jogo)

            pendentes = restantes

        nao_alocados += len(pendentes)

    return construcoes, nao_alocados


def gerar_cidade_por_texto(
    texto_log: str,
    nome_padrao: str = "Jogador",
    curva: float = 0.35,
    id_identificador: str = "player_123",
) -> dict:
    """Pipeline completo: texto de log .txt -> mapa aleatório -> alocação de prédios."""
    parsed = parsear_log_steam(texto_log, nome_padrao=nome_padrao)
    jogos = parsed["games"]
    if not jogos:
        return {
            "player": parsed["player"],
            "lado": 0,
            "curva": curva,
            "id_identificador": id_identificador,
            "total_jogos": 0,
            "alocados": 0,
            "nao_alocados": 0,
            "area_construcao_m2": 0,
            "contagem_lotes": {f"{k}x{k}": 0 for k in (1, 2, 3, 4, 5)},
            "mapa": [],
            "construcoes": [],
        }

    area_exata = sum(g["lote"] ** 2 for g in jogos)
    # Folga maior para criar o cinturão suburbano espaçado para 1×1 e 2×2
    fator_folga = 2.15

    for _ in range(5):
        mapa = gerar_mapa_terreno(
            num_jogos=len(jogos),
            curva=curva,
            id_identificador=id_identificador,
            area_construcao_m2=area_exata,
            fator_folga=fator_folga,
        )
        construcoes, nao_alocados = alocar_construcoes(mapa, jogos, id_identificador)
        if nao_alocados == 0:
            break
        fator_folga += 0.35

    contagem_lotes = {f"{k}x{k}": 0 for k in (1, 2, 3, 4, 5)}
    for c in construcoes:
        contagem_lotes[f"{c['lote']}x{c['lote']}"] += 1

    return {
        "player": parsed["player"],
        "lado": len(mapa),
        "curva": curva,
        "id_identificador": id_identificador,
        "total_jogos": len(jogos),
        "alocados": len(construcoes),
        "nao_alocados": nao_alocados,
        "area_construcao_m2": area_exata,
        "contagem_lotes": contagem_lotes,
        "mapa": mapa,
        "construcoes": construcoes,
    }