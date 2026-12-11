import { getGeometryLibrary } from "../geometries.js";
import { GROUND_TOP_Y, makeLocalPlacer, shapeCityHeight } from "../core/instancing.js";
import { clamp } from "../utils.js";

export const SIMULACAO_VARIANTS = {
  1: [
    { id: "sim_1a", name: "Torre de Telemetria (1×1)", base: "sim_base_pilotis", body: "sim_body_capsules", crown: "sim_crown_radar" },
    { id: "sim_1b", name: "Módulo Solar (1×1)", base: "sim_base_cooling", body: "sim_body_cantilever", crown: "sim_crown_solar" },
    { id: "sim_1c", name: "Estação Giroscópica (1×1)", base: "sim_base_dock", body: "sim_body_twin_core", crown: "sim_crown_gyro" },
  ],
  2: [
    { id: "sim_2a", name: "Núcleo Metabolista (2×2)", base: "sim_base_pilotis", body: "sim_body_capsules", crown: "sim_crown_geodome" },
    { id: "sim_2b", name: "Bloco em Balanço (2×2)", base: "sim_base_dock", body: "sim_body_cantilever", crown: "sim_crown_solar" },
    { id: "sim_2c", name: "Observatório Geodésico (2×2)", base: "sim_base_cooling", body: "sim_body_twin_core", crown: "sim_crown_radar" },
  ],
  3: [
    { id: "sim_3a", name: "Torres Gêmeas Conectadas (3×3)", base: "sim_base_pilotis", body: "sim_body_twin_core", crown: "sim_crown_gyro" },
    { id: "sim_3b", name: "Complexo de Cápsulas (3×3)", base: "sim_base_dock", body: "sim_body_capsules", crown: "sim_crown_geodome" },
    { id: "sim_3c", name: "Centro Aeroespacial (3×3)", base: "sim_base_cooling", body: "sim_body_cantilever", crown: "sim_crown_solar" },
  ],
  4: [
    { id: "sim_4a", name: "Megatorre Modular (4×4)", base: "sim_base_pilotis", body: "sim_body_capsules", crown: "sim_crown_geodome" },
    { id: "sim_4b", name: "Hub Orbital em Balanço (4×4)", base: "sim_base_dock", body: "sim_body_cantilever", crown: "sim_crown_gyro" },
  ],
  5: [
    { id: "sim_5a", name: "Arcologia Orbital (5×5)", base: "sim_base_dock", body: "sim_body_capsules", crown: "sim_crown_geodome" },
  ],
};

export const SIMULACAO_CONFIG = {
  label: "Simulação",
  uiColor: "#06b6d4",
  facadeStyle: "tech_grid",
  allowTerraceFoliage: false,
  palette: {
    body: ["#a6bacf", "#c2d1e0", "#8299b0"],
    podium: "#2f4154",
    crown: "#465c73",
    accent: "#06b6d4",
    window: "#e0f2fe",
    windowAlt: "#67e8f9",
    glass: "#1a3147",
  },
  materialBias: { rough: 0.25, metal: 0.68 },
  variantsByTier: SIMULACAO_VARIANTS,
  archetypes: [
    ...SIMULACAO_VARIANTS[1].map((v) => ({ ...v, minFp: 1, maxFp: 1 })),
    ...SIMULACAO_VARIANTS[2].map((v) => ({ ...v, minFp: 2, maxFp: 2 })),
    ...SIMULACAO_VARIANTS[3].map((v) => ({ ...v, minFp: 3, maxFp: 3 })),
    ...SIMULACAO_VARIANTS[4].map((v) => ({ ...v, minFp: 4, maxFp: 4 })),
    ...SIMULACAO_VARIANTS[5].map((v) => ({ ...v, minFp: 5, maxFp: 5 })),
  ],
};

const BASE_KEYS = ["sim_base_pilotis", "sim_base_dock", "sim_base_cooling"];
const BODY_KEYS = ["sim_body_capsules", "sim_body_cantilever", "sim_body_twin_core"];
const CROWN_KEYS = ["sim_crown_geodome", "sim_crown_solar", "sim_crown_radar", "sim_crown_gyro"];

// Guarda por instância de cidade (chaveada por cityMaterials) garantindo <= 1 Marco por distrito
const renderedWondersByCity = new WeakMap();

function getRenderedWonderDistricts(cityMaterials) {
  let set = renderedWondersByCity.get(cityMaterials);
  if (!set) {
    set = new Set();
    renderedWondersByCity.set(cityMaterials, set);
  }
  return set;
}

function pickGeo(lib, preferred, fallback = "box") {
  return lib && lib[preferred] ? preferred : fallback;
}

/**
 * Fachada procedural High-Tech Modular:
 * Painéis limpos de alumínio escovado e vidro estrutural com andares iluminados agrupados,
 * sem ruído xadrez ("QR Code"), atenuada por dna_deterioracao.
 */
export function generateSimulacaoFacade(palette, bp, rng, aCtx, eCtx, rCtx, size, wallRough) {
  const det = bp?.dna_deterioracao ?? 0.2;
  const cols = 4;
  const rows = 4;
  const cw = size / cols;
  const rh = size / rows;

  // Base em alumínio claro frio
  aCtx.fillStyle = "#b4c5d6";
  aCtx.fillRect(0, 0, size, size);

  // Painéis modulares sutis por baia (sem ruído granular)
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    // Faixa estrutural horizontal (spandrel de alumínio)
    aCtx.fillStyle = "#95abc0";
    aCtx.fillRect(0, y0, size, rh * 0.22);
    aCtx.fillStyle = "rgba(255, 255, 255, 0.28)";
    aCtx.fillRect(0, y0 + rh * 0.22, size, 2);
    aCtx.fillStyle = "rgba(26, 49, 71, 0.26)";
    aCtx.fillRect(0, y0 + rh - 3, size, 3);

    rCtx.fillStyle = `rgb(${wallRough},${wallRough},${wallRough})`;
    rCtx.fillRect(0, y0, size, rh * 0.24);
  }

  // Montantes verticais estruturais limpos
  for (let c = 0; c < cols; c++) {
    const x0 = c * cw;
    aCtx.fillStyle = "#8a9fb5";
    aCtx.fillRect(x0, 0, 5, size);
    aCtx.fillStyle = "rgba(255, 255, 255, 0.22)";
    aCtx.fillRect(x0 + 5, 0, 2, size);
  }

  const litProb = clamp(0.62 * (1 - det * 0.40), 0.22, 0.76);

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    const floorLit = rng() < litProb;
    // Agrupamento contíguo de salas acesas no andar (evita xadrez aleatório)
    const runStart = Math.floor(rng() * cols);
    const runLen = 2 + Math.floor(rng() * 2);

    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const padX = cw * 0.10;
      const padTop = rh * 0.24;
      const padBot = rh * 0.08;
      const wx = x0 + padX;
      const wy = y0 + padTop;
      const ww = cw - padX * 2;
      const wh = rh - padTop - padBot;

      // Moldura metálica recuada
      aCtx.fillStyle = "#6c8299";
      aCtx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      // Vidro técnico contínuo com gradiente frio
      const grad = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, palette.glass || "#1a3147");
      grad.addColorStop(0.55, "#244360");
      grad.addColorStop(1, "#182d42");
      aCtx.fillStyle = grad;
      aCtx.fillRect(wx, wy, ww, wh);

      // Divisória central limpa de alumínio
      aCtx.fillStyle = "#8ea3b8";
      aCtx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);

      // Reflexo especular do vidro no mapa de roughness
      rCtx.fillStyle = "rgb(34,34,34)";
      rCtx.fillRect(wx, wy, ww, wh);

      const inLitRun = floorLit && ((c - runStart + cols) % cols) < runLen;
      if (inLitRun) {
        eCtx.fillStyle = rng() < 0.34 ? (palette.windowAlt || "#67e8f9") : (palette.window || "#e0f2fe");
        eCtx.globalAlpha = clamp(0.86 * (1 - det * 0.30), 0.38, 0.96);
        eCtx.fillRect(wx + 1.5, wy + 1.5, ww - 3, wh - 3);
        eCtx.globalAlpha = 1;
        // Mantém montante central escuro na emissiva
        eCtx.fillStyle = "#000000";
        eCtx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
      }
    }
  }
}

export function buildSimulacaoBuilding(ctx) {
  const { district = "simulacao", fp, rawH, wx, wz, lotW, rotY, pal, idx, arch, isLandmark, rng, cityMaterials, placePart } = ctx;
  const tier = clamp(Math.round(fp), 1, 5);
  const h = shapeCityHeight(rawH);
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);
  const lib = getGeometryLibrary(["simulacao"]);

  const solidMat = cityMaterials.solidMat;
  const metalMat = cityMaterials.metalMat || solidMat;
  const facadeMat = cityMaterials.facadeMaterials.simulacao || solidMat;
  const glowMat = cityMaterials.accentGlowMat;
  const accentColor = pal.accentColor;

  const wonderDistricts = getRenderedWonderDistricts(cityMaterials);

  // ============================================================================
  // Tier 5 / Marco Monumental (máximo 1 por distrito): sim_wonder_arcology
  // ============================================================================
  if (isLandmark && fp >= 4 && !wonderDistricts.has(district)) {
    wonderDistricts.add(district);

    const padH = clamp(lotW * 0.14, 0.36, 0.72);
    const padKey = pickGeo(lib, "sim_base_dock", "stepped_podium");
    placeLocal(padKey, "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW * 1.02, padH, lotW * 1.02, 0, pal.podiumColor, idx);

    const deckY = GROUND_TOP_Y + padH;
    const arcologyW = lotW * 0.96;
    const arcologyH = Math.max(11.0, h - padH);
    const wonderKey = pickGeo(lib, "sim_wonder_arcology", "octa_tower");
    placeLocal(wonderKey, "facade_simulacao", facadeMat, 0, deckY + arcologyH / 2, 0, arcologyW, arcologyH, arcologyW, 0, pal.bodyColor, idx);

    // Anéis emissivos ciano nos terraços em balanço, colar da base do domo e farol no topo
    placeLocal("halo_ring", "glow", glowMat, 0, deckY + arcologyH * 0.45, 0, arcologyW * 0.84, 0.10, arcologyW * 0.84, 0, accentColor);
    placeLocal("halo_ring", "glow", glowMat, 0, deckY + arcologyH * 0.66, 0, arcologyW * 0.69, 0.10, arcologyW * 0.69, 0, accentColor);
    placeLocal("spire_crystal", "glow", glowMat, 0, deckY + arcologyH + 0.14, 0, 0.48, 0.68, 0.48, 0, accentColor);

    return padH + arcologyH + 0.32;
  }

  // ============================================================================
  // Tiers 1–4 (e demais prédios grandes fp >= 4 não-marcos): Montagem Combinatória
  // ============================================================================
  const w = lotW * (tier === 1 ? 0.90 : 0.94);
  const randPick = (arr, salt = 0) => {
    const r = rng ? rng() : ((idx + salt) % 10) / 10;
    return arr[Math.floor(r * arr.length + idx + salt) % arr.length];
  };

  // Para megatorres não-marco (tier >= 4), evita repetir um único preset e varia base/corpo/coroa
  const useVariedCombo = tier >= 4;
  const baseKey = pickGeo(lib, (!useVariedCombo && arch?.base) || randPick(BASE_KEYS, 1), "box");
  const bodyKey = pickGeo(lib, (!useVariedCombo && arch?.body) || randPick(BODY_KEYS, 2), "octa_tower");
  const crownKey = pickGeo(lib, (!useVariedCombo && arch?.crown) || randPick(CROWN_KEYS, 3), "geo_dome");

  // 1. Base: altura própria proporcional a lotW (nunca esticada com h)
  const baseH = clamp(lotW * (tier >= 3 ? 0.58 : 0.72), 0.78, 2.25);
  placeLocal(baseKey, "solid", solidMat, 0, GROUND_TOP_Y + baseH / 2, 0, w, baseH, w, 0, pal.podiumColor, idx);

  let curY = GROUND_TOP_Y + baseH;

  // 2. Corpos: 1 a 3 estágios escalonados conforme h e fp
  const stageCount = h >= 13.0 || tier >= 4 ? 3 : h >= 6.2 || tier >= 2 ? 2 : 1;
  const crownRefW = w * (stageCount === 3 ? 0.76 : stageCount === 2 ? 0.84 : 0.92);
  const crownH = clamp(crownRefW * 0.90, 0.72, 2.50);
  const totalBodyH = Math.max(1.35, h - baseH - crownH);

  const stageWeights =
    stageCount === 3 ? [0.40, 0.34, 0.26] : stageCount === 2 ? [0.56, 0.44] : [1.0];
  const stageScales =
    stageCount === 3 ? [0.96, 0.86, 0.76] : stageCount === 2 ? [0.96, 0.84] : [0.92];

  for (let s = 0; s < stageCount; s++) {
    const stageH = totalBodyH * stageWeights[s];
    const stageW = w * stageScales[s];
    const stageBodyKey =
      s === 0
        ? bodyKey
        : pickGeo(lib, BODY_KEYS[(BODY_KEYS.indexOf(bodyKey) + s) % BODY_KEYS.length], "octa_tower");
    const stageRot = s % 2 === 1 ? Math.PI / 2 : 0;

    placeLocal(stageBodyKey, "facade_simulacao", facadeMat, 0, curY + stageH / 2, 0, stageW, stageH, stageW, stageRot, pal.bodyColor, idx);

    // Colar estrutural metálico entre estágios modulares + faixa ciano emissiva noturna
    if (s < stageCount - 1) {
      const collarH = clamp(stageW * 0.08, 0.08, 0.18);
      placeLocal("cornice_slab", "metal", metalMat, 0, curY + stageH, 0, stageW * 1.03, collarH, stageW * 1.03, 0, pal.crownColor);

      if (fp >= 2 || isLandmark) {
        placeLocal("cornice_slab", "glow", glowMat, 0, curY + stageH, 0, stageW * 1.045, collarH * 0.38, stageW * 1.045, 0, accentColor);
      }
    }

    curY += stageH;
  }

  // 3. Coroa: assinatura de silhueta
  const crownW = crownRefW;
  placeLocal(crownKey, "metal", metalMat, 0, curY + crownH / 2, 0, crownW, crownH, crownW, 0, pal.crownColor, idx);

  // 4. Acento emissivo ciano discreto na ponta de sensores / torres maiores
  const hasTopBeacon = crownKey === "sim_crown_geodome" || crownKey === "sim_crown_gyro" || crownKey === "sim_crown_radar";
  if (hasTopBeacon && (fp >= 2 || isLandmark)) {
    const beaconS = clamp(crownW * 0.14, 0.18, 0.42);
    placeLocal("spire_crystal", "glow", glowMat, 0, curY + crownH + beaconS * 0.25, 0, beaconS, beaconS * 1.4, beaconS, 0, accentColor);
  }

  return curY + crownH - GROUND_TOP_Y;
}

/**
 * Registra fallbacks procedurais para as 11 peças do kit sim_* antes do carregamento
 * assíncrono do GLB (que sobrescreve estas chaves com os meshes do Blender).
 */
export function buildSimulacaoGeometries(lib) {
  if (!lib.sim_base_pilotis) lib.sim_base_pilotis = lib.plinth_podium || lib.box;
  if (!lib.sim_base_dock) lib.sim_base_dock = lib.stepped_podium || lib.box;
  if (!lib.sim_base_cooling) lib.sim_base_cooling = lib.chamfer_podium || lib.box;
  if (!lib.sim_body_capsules) lib.sim_body_capsules = lib.octa_tower || lib.box;
  if (!lib.sim_body_cantilever) lib.sim_body_cantilever = lib.cantilever_tech || lib.box;
  if (!lib.sim_body_twin_core) lib.sim_body_twin_core = lib.twin_slab || lib.box;
  if (!lib.sim_crown_geodome) lib.sim_crown_geodome = lib.geo_dome || lib.box;
  if (!lib.sim_crown_solar) lib.sim_crown_solar = lib.solar_array || lib.box;
  if (!lib.sim_crown_radar) lib.sim_crown_radar = lib.observatory_arch || lib.box;
  if (!lib.sim_crown_gyro) lib.sim_crown_gyro = lib.halo_ring || lib.box;
  if (!lib.sim_wonder_arcology) lib.sim_wonder_arcology = lib.octa_tower || lib.box;
}

export const SIMULACAO_MODULE = {
  key: "simulacao",
  config: SIMULACAO_CONFIG,
  generateFacade: generateSimulacaoFacade,
  buildGeometries: buildSimulacaoGeometries,
  buildBuilding: buildSimulacaoBuilding,
};
