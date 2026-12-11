import * as THREE from "three";
import { GROUND_TOP_Y, makeLocalPlacer, shapeCityHeight } from "../core/instancing.js";
import { clamp, lerp } from "../utils.js";

export const GENERIC_DISTRICT_CONFIGS = {
  aventura: {
    label: "Aventura",
    uiColor: "#10b981",
    facadeStyle: "terrace_warm",
    allowTerraceFoliage: true,
    palette: {
      body: ["#bfa482", "#a88f70", "#8e9984"],
      podium: "#70604e",
      crown: "#4b7260",
      accent: "#34d399",
      window: "#fef08a",
      windowAlt: "#fde68a",
      glass: "#26332f",
    },
    materialBias: { rough: 0.80, metal: 0.14 },
    archetypes: [
      { id: "av_pavilion", name: "Pavilhão de Terraço", base: "stepped_podium", shaft: "box", mid: "terrace_body", setback: "chamfer_box", crown: "sloped_skylight", accent: "terrace_foliage", minFp: 1, maxFp: 2 },
      { id: "av_keep", name: "Mirante Escalonado", base: "stepped_podium", shaft: "terrace_body", mid: "terrace_body", setback: "box", crown: "garden_pergola", accent: "terrace_foliage", minFp: 2, maxFp: 4 },
      { id: "av_spire", name: "Monólito Explorador", base: "grand_podium", shaft: "terrace_body", mid: "chamfer_box", setback: "octa_tower", crown: "observatory_arch", accent: "terrace_foliage", minFp: 3, maxFp: 5 },
    ],
  },

  simulacao: {
    label: "Simulação",
    uiColor: "#06b6d4",
    facadeStyle: "tech_grid",
    allowTerraceFoliage: false,
    palette: {
      body: ["#9fb3c8", "#b9c9d8", "#7c94ad"],
      podium: "#334457",
      crown: "#44586e",
      accent: "#06b6d4",
      window: "#e0f2fe",
      windowAlt: "#67e8f9",
      glass: "#1d354d",
    },
    materialBias: { rough: 0.26, metal: 0.66 },
    archetypes: [
      { id: "sim_mod", name: "Módulo Metabolista", base: "plinth_podium", shaft: "cantilever_tech", mid: "box", setback: "box", crown: "solar_array", accent: "halo_ring", minFp: 1, maxFp: 2 },
      { id: "sim_lab", name: "Núcleo Sistêmico", base: "plinth_podium", shaft: "cantilever_tech", mid: "cross_tower", setback: "box", crown: "geo_dome", accent: "halo_ring", minFp: 2, maxFp: 4 },
      { id: "sim_arcology", name: "Arcologia High-Tech", base: "grand_podium", shaft: "cantilever_tech", mid: "cantilever_tech", setback: "cross_tower", crown: "sensor_spire", accent: "halo_ring", minFp: 3, maxFp: 5 },
    ],
  },

  indie_casual: {
    label: "Indie e Casual",
    uiColor: "#f59e0b",
    facadeStyle: "cozy_village",
    allowTerraceFoliage: "med_nat",
    palette: {
      body: ["#d8b18a", "#c9967a", "#c4be98"],
      podium: "#7a6355",
      crown: "#9e5340",
      accent: "#fbbf24",
      window: "#fef3c7",
      windowAlt: "#fed7aa",
      glass: "#2b323d",
    },
    materialBias: { rough: 0.85, metal: 0.06 },
    archetypes: [
      { id: "indie_house", name: "Sobrado Criativo", base: "plinth_podium", shaft: "box", mid: "offset_loft", setback: "box", crown: "gable_chimney", accent: "terrace_foliage", minFp: 1, maxFp: 2 },
      { id: "indie_atelier", name: "Ateliê Empilhado", base: "stepped_podium", shaft: "offset_loft", mid: "offset_loft", setback: "box", crown: "sawtooth_roof", accent: "terrace_foliage", minFp: 2, maxFp: 4 },
      { id: "indie_clock", name: "Torre Campanário", base: "stepped_podium", shaft: "offset_loft", mid: "chamfer_box", setback: "box", crown: "mansard_cupola", accent: "spire_crystal", minFp: 3, maxFp: 5 },
    ],
  },

  estrategia: {
    label: "Estratégia",
    uiColor: "#3b82f6",
    facadeStyle: "artdeco_vertical",
    allowTerraceFoliage: false,
    palette: {
      body: ["#48607e", "#566e8d", "#63768b"],
      podium: "#29384d",
      crown: "#2b3a4f",
      accent: "#eab308",
      window: "#fef9c3",
      windowAlt: "#bae6fd",
      glass: "#1a2838",
    },
    materialBias: { rough: 0.46, metal: 0.46 },
    archetypes: [
      { id: "est_bastion", name: "Bastião Geométrico", base: "grand_podium", shaft: "artdeco_fluted", mid: "chamfer_box", setback: "chamfer_box", crown: "ziggurat_cap", accent: "spire_crystal", minFp: 1, maxFp: 2 },
      { id: "est_warroom", name: "Cúpula de Comando", base: "grand_podium", shaft: "octa_tower", mid: "octa_tower", setback: "octa_tower", crown: "ribbed_dome", accent: "halo_ring", minFp: 2, maxFp: 4 },
      { id: "est_deco", name: "Zigurate Art Déco", base: "grand_podium", shaft: "artdeco_fluted", mid: "artdeco_fluted", setback: "cross_tower", crown: "artdeco_crown", accent: "spire_crystal", minFp: 3, maxFp: 5 },
    ],
  },

  esportes_corrida: {
    label: "Esportes e Corrida",
    uiColor: "#ec4899",
    facadeStyle: "aero_ribbons",
    allowTerraceFoliage: false,
    palette: {
      body: ["#d4dce6", "#b3bfce", "#685a78"],
      podium: "#2c3340",
      crown: "#384152",
      accent: "#ec4899",
      window: "#f0f9ff",
      windowAlt: "#f472b6",
      glass: "#1c2c40",
    },
    materialBias: { rough: 0.24, metal: 0.68 },
    archetypes: [
      { id: "esp_pit", name: "Pavilhão Aero", base: "aero_podium", shaft: "chamfer_box", mid: "aero_fin_tower", setback: "box", crown: "aero_wing", accent: "halo_ring", minFp: 1, maxFp: 2 },
      { id: "esp_arena", name: "Arena Esportiva", base: "aero_podium", shaft: "cyl_tower", mid: "cyl_tower", setback: "cyl_tower", crown: "stadium_canopy", accent: "halo_ring", minFp: 2, maxFp: 5 },
      { id: "esp_spire", name: "Torre Aerodinâmica", base: "aero_podium", shaft: "aero_fin_tower", mid: "aero_fin_tower", setback: "cyl_tower", crown: "aero_sail", accent: "halo_ring", minFp: 3, maxFp: 5 },
    ],
  },
};

function buildSquircleShellGeometry(
  profilePts,
  nExp = 2.8,
  segU = 64,
  diamondRows = 0,
  diamondCols = 24,
  puffAmp = 0.0
) {
  const segV = profilePts.length - 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  const squircle = (ang) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const p = 2 / nExp;
    return [
      Math.sign(c) * Math.pow(Math.abs(c), p),
      Math.sign(s) * Math.pow(Math.abs(s), p),
    ];
  };

  for (let iv = 0; iv <= segV; iv++) {
    const pt = profilePts[iv];
    const vFrac = iv / segV;

    // Relevo de almofadas ETFE em losango apenas na face externa visível
    const isOuterZone = diamondRows > 0 && pt.outer;

    for (let iu = 0; iu <= segU; iu++) {
      const uFrac = iu / segU;
      const ang = uFrac * Math.PI * 2;
      const [cx, cz] = squircle(ang);

      let r = pt.r;
      if (isOuterZone && puffAmp > 0) {
        const vGrid = pt.vCoord * diamondRows;
        const row = Math.floor(vGrid);
        const dv = (vGrid - row) - 0.5;
        const uGrid = uFrac * diamondCols + (row % 2 === 1 ? 0.5 : 0);
        const du = (uGrid - Math.floor(uGrid)) - 0.5;
        const dDiamond = Math.min(1.0, (Math.abs(du) + Math.abs(dv)) * 2.0);
        const puff = Math.max(0, 1.0 - dDiamond * dDiamond);
        r += puffAmp * puff;
      }

      positions.push(cx * r, pt.y, cz * r);
      uvs.push(uFrac, vFrac);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

export function buildEsportesGeometries(lib) {
  if (lib.esp_stadium_podium) return;

  // 1. Esplanada baixa em planta squircle suave (y ∈ [-0.5, +0.5])
  const podiumPts = [
    { r: 0.0, y: -0.5 },
    { r: 0.515, y: -0.5 },
    { r: 0.505, y: 0.15 },
    { r: 0.488, y: 0.5 },
    { r: 0.0, y: 0.5 },
  ];
  lib.esp_stadium_podium = buildSquircleShellGeometry(podiumPts, 2.8, 48);

  // 2. Casco único contínuo estilo Allianz Arena (toroidal fechado até o óculo, com almofadas ETFE)
  const shellPts = [
    { r: 0.405, y: -0.5, outer: false, vCoord: 0 },
    { r: 0.435, y: -0.5, outer: true, vCoord: 0.0 },
    { r: 0.468, y: -0.34, outer: true, vCoord: 0.16 },
    { r: 0.492, y: -0.14, outer: true, vCoord: 0.34 },
    { r: 0.500, y: 0.06, outer: true, vCoord: 0.52 },
    { r: 0.486, y: 0.26, outer: true, vCoord: 0.70 },
    { r: 0.448, y: 0.42, outer: true, vCoord: 0.86 },
    { r: 0.382, y: 0.49, outer: true, vCoord: 0.96 },
    { r: 0.295, y: 0.50, outer: false, vCoord: 1.0 },
    { r: 0.295, y: 0.41, outer: false, vCoord: 1.0 },
    { r: 0.385, y: 0.33, outer: false, vCoord: 0.0 },
    { r: 0.405, y: -0.5, outer: false, vCoord: 0.0 },
  ];
  lib.esp_allianz_shell = buildSquircleShellGeometry(shellPts, 2.8, 64, 5, 28, 0.015);

  // 3. Faixa emissiva fina e contínua acompanhando a curvatura da casca
  const glowBandPts = [
    { r: 0.494, y: -0.5 },
    { r: 0.503, y: 0.0 },
    { r: 0.496, y: 0.5 },
    { r: 0.486, y: 0.5 },
    { r: 0.486, y: -0.5 },
    { r: 0.494, y: -0.5 },
  ];
  lib.esp_allianz_glow_band = buildSquircleShellGeometry(glowBandPts, 2.8, 56);

  // 4. Arquibancadas internas em 4 degraus (raios 0.235..0.380, sem sobrepor a casca)
  const tierPts = [
    { r: 0.235, y: -0.5 },
    { r: 0.235, y: -0.32 },
    { r: 0.272, y: -0.32 },
    { r: 0.272, y: -0.06 },
    { r: 0.308, y: -0.06 },
    { r: 0.308, y: 0.22 },
    { r: 0.344, y: 0.22 },
    { r: 0.344, y: 0.48 },
    { r: 0.380, y: 0.48 },
    { r: 0.380, y: -0.5 },
    { r: 0.235, y: -0.5 },
  ];
  lib.esp_stadium_tiers = buildSquircleShellGeometry(tierPts, 2.8, 48);
}

export function buildEsportesLandmarkStadium(ctx) {
  const { wx, wz, lotW, lotD, rotY, idx, cityMaterials, placePart } = ctx;
  const effD = lotD || lotW;
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const metalMat = cityMaterials.metalMat || solidMat;
  const foliageMat = cityMaterials.foliageMat || solidMat;
  const glowMat = cityMaterials.accentGlowMat;

  // Paleta limpa estilo Allianz Arena
  const esplanadeConcrete = new THREE.Color("#cbd5e1");
  const pearlShell = new THREE.Color("#f4f7fb");
  const tierSlate = new THREE.Color("#475569");
  const turfGreen = new THREE.Color("#2d8a4e");
  const lineWhite = new THREE.Color("#f8fafc");
  const facadeGlow = new THREE.Color("#ec4899");

  const minSpan = Math.min(lotW, effD);

  // 1. Esplanada baixa em concreto claro (0.22–0.34)
  const podiumH = clamp(0.22 + minSpan * 0.018, 0.22, 0.34);
  placeLocal("esp_stadium_podium", "solid", solidMat, 0, GROUND_TOP_Y + podiumH / 2, 0, lotW, podiumH, effD, 0, esplanadeConcrete, idx);
  const deckY = GROUND_TOP_Y + podiumH;

  // 2. Proporção baixa de estádio real: altura total entre 0.26*minSpan e 0.34*minSpan
  const totalTargetH = clamp(minSpan * 0.30, 1.55, 2.45);
  const shellH = Math.max(1.25, totalTargetH - podiumH);

  // 3. Gramado central + linhas brancas simples (alturas separadas, zero z-fighting)
  const fieldH = 0.08;
  placeLocal("box", "foliage", foliageMat, 0, deckY + fieldH / 2, 0, lotW * 0.44, fieldH, effD * 0.44, 0, turfGreen);
  placeLocal("box", "solid", solidMat, 0, deckY + fieldH + 0.015, 0, lotW * 0.38, 0.02, 0.05, 0, lineWhite);
  placeLocal("box", "solid", solidMat, 0, deckY + fieldH + 0.015, 0, 0.05, 0.02, effD * 0.38, 0, lineWhite);

  // 4. Arquibancadas em degraus (raios internos estritamente menores que o casco)
  const tiersH = shellH * 0.72;
  placeLocal("esp_stadium_tiers", "solid", solidMat, 0, deckY + 0.03 + tiersH / 2, 0, lotW * 0.94, tiersH, effD * 0.94, 0, tierSlate, idx);

  // 5. Casco único squircle com almofadas ETFE facetadas em branco-pérola
  placeLocal("esp_allianz_shell", "metal", metalMat, 0, deckY + shellH / 2, 0, lotW * 0.96, shellH, effD * 0.96, 0, pearlShell, idx);

  // 6. Faixa emissiva fina e suave acompanhando a curvatura da casca
  const glowH = clamp(shellH * 0.14, 0.14, 0.26);
  placeLocal("esp_allianz_glow_band", "glow", glowMat, 0, deckY + shellH * 0.52, 0, lotW * 0.962, glowH, effD * 0.962, 0, facadeGlow);

  return podiumH + shellH;
}

export function buildGenericDistrictBuilding(ctx) {
  if (ctx.district === "esportes_corrida" && ctx.isLandmark) {
    return buildEsportesLandmarkStadium(ctx);
  }
  const {
    district,
    fp,
    rawH,
    wx,
    wz,
    lotW,
    rotY,
    pal,
    idx,
    arch,
    isLandmark,
    useFoliage,
    bp,
    rng,
    cityMaterials,
    placePart,
  } = ctx;

  const h = shapeCityHeight(rawH);
  const mon = bp?.dna_monumentalidade ?? 0.4;
  const orn = bp?.dna_ornamentacao ?? 0.5;

  const facadeMat = cityMaterials.facadeMaterials[district] || cityMaterials.facadeMaterials.simulacao;
  const facadeKey = `facade_${district}`;

  let curY = GROUND_TOP_Y;

  const hasPodium = h >= 2.5 || fp >= 2;
  const podiumH = hasPodium
    ? clamp(h * (isLandmark ? 0.12 : 0.11), 0.45, Math.min(2.6, 0.55 + fp * 0.38 + mon * 0.45))
    : 0;

  if (podiumH > 0) {
    placePart(arch.base, "solid", cityMaterials.solidMat, wx, curY + podiumH / 2, wz, lotW, podiumH, lotW, rotY, pal.podiumColor, idx);
    curY += podiumH;
  }

  const crownH = clamp(
    (fp * 0.40 + (isLandmark ? 1.15 : 0.28)) * lerp(0.88, 1.38, mon),
    0.42,
    Math.min(h * 0.36, isLandmark ? 4.4 : 2.5)
  );

  const usableShaftH = Math.max(0.55, h - podiumH - crownH * 0.72);
  const slenderness = h / lotW;

  let topW = lotW * (hasPodium ? 0.92 : 0.98);

  if (usableShaftH >= 11.0 && fp >= 2) {
    const h1 = usableShaftH * 0.46;
    const h2 = usableShaftH * 0.33;
    const h3 = usableShaftH - h1 - h2;

    const w1 = lotW * 0.94;
    const w2 = w1 * lerp(0.76, 0.82, rng());
    const w3 = w2 * lerp(0.68, 0.76, rng());

    placePart(arch.shaft, facadeKey, facadeMat, wx, curY + h1 / 2, wz, w1, h1, w1, rotY, pal.bodyColor, idx);
    curY += h1;

    if (useFoliage) {
      placePart("terrace_foliage", "foliage", cityMaterials.foliageMat, wx, curY + 0.08, wz, w1 * 0.96, 0.30, w1 * 0.96, rotY, pal.foliageColor);
    } else {
      placePart("cornice_slab", "solid", cityMaterials.solidMat, wx, curY + 0.07, wz, w1 * 0.98, 0.16, w1 * 0.98, rotY, pal.podiumColor);
    }

    placePart(arch.mid, facadeKey, facadeMat, wx, curY + h2 / 2, wz, w2, h2, w2, rotY, pal.bodyColor, idx);
    curY += h2;

    if (useFoliage) {
      placePart("terrace_foliage", "foliage", cityMaterials.foliageMat, wx, curY + 0.08, wz, w2 * 0.96, 0.28, w2 * 0.96, rotY, pal.foliageColor);
    } else {
      placePart("cornice_slab", "solid", cityMaterials.solidMat, wx, curY + 0.06, wz, w2 * 0.98, 0.15, w2 * 0.98, rotY, pal.podiumColor);
    }

    placePart(arch.setback, facadeKey, facadeMat, wx, curY + h3 / 2, wz, w3, h3, w3, rotY, pal.bodyColor, idx);
    curY += h3;
    topW = w3;
  } else if (usableShaftH >= 4.8 && (fp >= 2 || slenderness > 4.2)) {
    const lowerRatio = lerp(0.56, 0.66, rng());
    const h1 = usableShaftH * lowerRatio;
    const h2 = usableShaftH - h1;

    const w1 = lotW * (hasPodium ? 0.92 : 0.96);
    const w2 = w1 * lerp(0.68, 0.78, rng());

    placePart(arch.shaft, facadeKey, facadeMat, wx, curY + h1 / 2, wz, w1, h1, w1, rotY, pal.bodyColor, idx);
    curY += h1;

    if (useFoliage) {
      placePart("terrace_foliage", "foliage", cityMaterials.foliageMat, wx, curY + 0.07, wz, w1 * 0.95, 0.26, w1 * 0.95, rotY, pal.foliageColor);
    } else {
      placePart("cornice_slab", "solid", cityMaterials.solidMat, wx, curY + 0.06, wz, w1 * 0.96, 0.14, w1 * 0.96, rotY, pal.podiumColor);
    }

    placePart(arch.setback, facadeKey, facadeMat, wx, curY + h2 / 2, wz, w2, h2, w2, rotY, pal.bodyColor, idx);
    curY += h2;
    topW = w2;
  } else {
    placePart(arch.shaft, facadeKey, facadeMat, wx, curY + usableShaftH / 2, wz, topW, usableShaftH, topW, rotY, pal.bodyColor, idx);
    curY += usableShaftH;
  }

  placePart(arch.crown, "solid", cityMaterials.solidMat, wx, curY + crownH / 2, wz, topW * 1.03, crownH, topW * 1.03, rotY, pal.crownColor, idx);

  const isMajorTower = isLandmark || (fp >= 4 && h >= 13 && orn > 0.52);
  if (arch.accent === "terrace_foliage") {
    if (useFoliage && (fp >= 2 || isMajorTower)) {
      placePart("terrace_foliage", "foliage", cityMaterials.foliageMat, wx, curY + 0.06, wz, topW * 0.98, 0.28, topW * 0.98, rotY, pal.foliageColor);
    }
  } else if (isMajorTower) {
    if (arch.accent === "spire_crystal") {
      const s = Math.max(0.36, topW * 0.24);
      placePart("spire_crystal", "accent", cityMaterials.accentGlowMat, wx, curY + crownH + s * 0.85, wz, s, s * 1.65, s, rotY, pal.accentColor);
    } else if (arch.accent === "halo_ring") {
      placePart("halo_ring", "accent", cityMaterials.accentGlowMat, wx, curY + crownH * 0.16, wz, topW * 1.06, 0.28, topW * 1.06, rotY, pal.accentColor);
    } else {
      placePart("beacon_bar", "accent", cityMaterials.accentGlowMat, wx, curY + 0.06, wz, topW * 1.04, 0.18, topW * 1.04, rotY, pal.accentColor);
    }
  }

  return h;
}
