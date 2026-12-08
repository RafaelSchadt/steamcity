import { GROUND_TOP_Y, shapeCityHeight } from "../core/instancing.js";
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

export function buildGenericDistrictBuilding(ctx) {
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
