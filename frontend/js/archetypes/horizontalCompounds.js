import * as THREE from "three";
import { box, cyl, ico, makePitchedRoof, makeSlantedBlock, mergeParts } from "../core/primitives.js";
import { GROUND_TOP_Y, makeLocalPlacer, shapeCityHeight } from "../core/instancing.js";
import { buildEsportesLandmarkStadium } from "../districts/genericDistricts.js";
import { clamp } from "../utils.js";

export function buildCompoundGeometries(lib) {
  // Corpo em U aberto para pátio frontal (+Z)
  lib.comp_u_wing = mergeParts([
    box(0.98, 1.0, 0.44, 0, 0, -0.26),
    box(0.30, 0.86, 0.96, -0.34, -0.07, 0),
    box(0.30, 0.86, 0.96, 0.34, -0.07, 0),
  ]);

  // Telhado em U acompanhando o corpo de pátio
  lib.comp_u_roof = mergeParts([
    makePitchedRoof(0.48, 0.96, 1.02).rotateY(Math.PI / 2).translate(0, 0.02, -0.26),
    makePitchedRoof(0.34, 0.78, 0.98).translate(-0.34, -0.06, 0),
    makePitchedRoof(0.34, 0.78, 0.98).translate(0.34, -0.06, 0),
  ]);

  // Pórtico frontal colunado clássico / cívico (+Z)
  lib.comp_colonnade_portico = mergeParts([
    box(0.96, 0.18, 0.92, 0, 0.41, 0),
    box(0.96, 0.14, 0.96, 0, -0.43, 0),
    cyl(0.06, 0.07, 0.74, 8, -0.36, -0.02, 0.34),
    cyl(0.06, 0.07, 0.74, 8, -0.12, -0.02, 0.34),
    cyl(0.06, 0.07, 0.74, 8, 0.12, -0.02, 0.34),
    cyl(0.06, 0.07, 0.74, 8, 0.36, -0.02, 0.34),
  ]);

  // Galpão / complexo horizontal largo com clerestório
  lib.comp_hall_clerestory = mergeParts([
    box(0.96, 0.68, 0.92, 0, -0.16, 0),
    makeSlantedBlock(0.98, 0.24, 0.94, 0.45).rotateY(-Math.PI / 2).translate(0, 0.28, 0),
    box(0.68, 0.22, 0.44, 0, 0.39, -0.08),
  ]);

  // Telhado mansarda largo para palácios e mansões horizontais
  lib.comp_palace_mansard = mergeParts([
    box(1.04, 0.14, 1.04, 0, -0.43, 0),
    cyl(0.56, 0.74, 0.66, 4, 0, -0.03, 0, Math.PI / 4),
    box(0.58, 0.18, 0.46, 0, 0.38, 0),
  ]);

  // Fonte ornamental de pátio interno (y em [-0.5, +0.5])
  lib.comp_courtyard_fountain = mergeParts([
    cyl(0.46, 0.48, 0.28, 10, 0, -0.36, 0),
    cyl(0.14, 0.18, 0.44, 8, 0, -0.04, 0),
    cyl(0.28, 0.14, 0.14, 10, 0, 0.20, 0),
    ico(0.10, 0, 0.36, 0, 1.0, 1.3, 1.0),
  ]);

  // Estádio / Arena aberta oval horizontal (para Esportes & Corrida!)
  lib.comp_stadium_bowl = (() => {
    const outer = new THREE.TorusGeometry(0.42, 0.11, 8, 24);
    outer.rotateX(Math.PI / 2);
    outer.scale(1.0, 2.2, 0.88);
    outer.translate(0, -0.12, 0);

    const canopy = new THREE.TorusGeometry(0.44, 0.065, 6, 24);
    canopy.rotateX(Math.PI / 2);
    canopy.scale(1.0, 0.85, 0.90);
    canopy.translate(0, 0.30, 0);

    const p1 = cyl(0.025, 0.04, 0.88, 6, -0.42, 0.04, -0.34);
    const p2 = cyl(0.025, 0.04, 0.88, 6, 0.42, 0.04, -0.34);
    const p3 = cyl(0.025, 0.04, 0.88, 6, -0.42, 0.04, 0.34);
    const p4 = cyl(0.025, 0.04, 0.88, 6, 0.42, 0.04, 0.34);

    return mergeParts([outer, canopy, p1, p2, p3, p4]);
  })();
}

/**
 * Complexo horizontal médio (2×2, 3×2, 4×2, 3×3):
 * pátios em U arborizados, mercados, vilas comerciais, galpões táticos ou clínicas largas.
 */
export function buildCompoundBuilding(ctx) {
  const { district, rawH, wx, wz, lotW, lotD, rotY, pal, idx, cityMaterials, placePart } = ctx;
  const h = shapeCityHeight(rawH, "compound");
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const metalMat = cityMaterials.metalMat || solidMat;
  const facadeMat = cityMaterials.facadeMaterials[district] || cityMaterials.facadeMaterials.simulacao || solidMat;
  const facadeKey = `facade_${district}`;
  const foliageMat = cityMaterials.foliageMat || solidMat;
  const glowMat = cityMaterials.accentGlowMat;

  const padH = 0.18;
  placeLocal("box", "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW * 1.0, padH, lotD * 1.0, 0, pal.podiumColor, idx);
  const deckY = GROUND_TOP_Y + padH;

  const isTechOrTactical =
    district === "acao" ||
    district === "terror_sobrevivencia" ||
    district === "simulacao" ||
    district === "esportes_corrida";

  if (isTechOrTactical) {
    const hallH = Math.max(1.5, h - padH - 0.35);
    const hallW = lotW * 0.72;
    const hallD = lotD * 0.84;

    placeLocal("comp_hall_clerestory", facadeKey, facadeMat, -lotW * 0.11, deckY + hallH / 2, -lotD * 0.04, hallW, hallH, hallD, 0, pal.bodyColor, idx);

    // Anexo lateral + faixa de acento horizontal
    const annexH = hallH * 0.64;
    placeLocal("box", facadeKey, facadeMat, lotW * 0.33, deckY + annexH / 2, -lotD * 0.08, lotW * 0.24, annexH, lotD * 0.66, 0, pal.podiumColor, idx);

    const stripeCol =
      district === "acao"
        ? pal.redAccentColor
        : district === "terror_sobrevivencia"
          ? pal.biohazardColor || pal.rustColor
          : pal.accentColor;
    placeLocal("acao_stripe_band", "solid", solidMat, -lotW * 0.11, deckY + hallH * 0.62, -lotD * 0.04, hallW * 0.99, 0.16, hallD * 0.95, 0, stripeCol);
    placeLocal("beacon_bar", "glow", glowMat, -lotW * 0.11, deckY + hallH * 0.88, -lotD * 0.08, hallW * 0.72, 0.11, hallD * 0.46, 0, pal.accentColor);

    if (district === "acao") {
      placeLocal("acao_radar_dish", "metal", metalMat, lotW * 0.33, deckY + annexH + 0.42, -lotD * 0.08, 0.68, 0.78, 0.68, 0.3, pal.steelLightColor);
      placeLocal("acao_crates", "solid", solidMat, lotW * 0.30, deckY + 0.22, lotD * 0.34, 0.56, 0.44, 0.56, 0.2, pal.crateColor);
    } else if (district === "terror_sobrevivencia") {
      placeLocal("ter_quarantine_tarp", "solid", solidMat, lotW * 0.28, deckY + 0.42, lotD * 0.30, lotW * 0.32, 0.84, lotD * 0.34, 0, pal.biohazardColor);
      placeLocal("ter_thick_radio_mast", "metal", metalMat, lotW * 0.33, deckY + annexH + 0.72, -lotD * 0.12, 0.54, 1.44, 0.54, 0, pal.rustColor);
    } else {
      placeLocal("solar_array", "metal", metalMat, lotW * 0.33, deckY + annexH + 0.22, -lotD * 0.08, lotW * 0.22, 0.42, lotD * 0.58, 0, pal.steelLightColor);
    }
    return padH + hallH + 0.4;
  }

  // Pátio em U arborizado (RPG, Indie, Aventura, Estratégia)
  const roofH = clamp(h * 0.28, 0.55, 1.15);
  const wingH = Math.max(1.4, h - padH - roofH);
  const roofCol = pal.roofPalette?.[1] || pal.crownColor;

  placeLocal("comp_u_wing", facadeKey, facadeMat, 0, deckY + wingH / 2, 0, lotW * 0.94, wingH, lotD * 0.92, 0, pal.bodyColor, idx);
  placeLocal("comp_u_roof", "solid", solidMat, 0, deckY + wingH + roofH / 2, 0, lotW * 0.96, roofH, lotD * 0.94, 0, roofCol, idx);

  // Pórtico central no fundo do pátio + árvore/jardim aberto voltado para a rua (+Z)
  placeLocal("comp_colonnade_portico", "solid", solidMat, 0, deckY + wingH * 0.38, -lotD * 0.02, lotW * 0.34, wingH * 0.76, lotD * 0.20, 0, pal.podiumColor);
  const treeCol = district === "rpg" ? pal.foliageGoldColor : pal.foliageColor;
  placeLocal("res_garden_hedge", "foliage", foliageMat, 0, deckY + 0.34, lotD * 0.24, Math.min(lotW * 0.32, 0.95), 0.62, Math.min(lotD * 0.28, 0.85), 0.3, treeCol);
  placeLocal("box", "glow", glowMat, -lotW * 0.14, deckY + wingH * 0.46, lotD * 0.08, 0.12, 0.16, 0.12, 0, pal.accentColor);
  placeLocal("box", "glow", glowMat, lotW * 0.14, deckY + wingH * 0.46, lotD * 0.08, 0.12, 0.16, 0.12, 0, pal.accentColor);

  return padH + wingH + roofH;
}

/**
 * Grande Palácio / Castelo Horizontal / Base / Arena (3×3, 4×3, 5×3, 5×4):
 * monumental pela largura, pátios simétricos e detalhes arquitetônicos — sem virar arranha-céu!
 */
export function buildPalaceBuilding(ctx) {
  const { district, rawH, wx, wz, lotW, lotD, rotY, pal, idx, cityMaterials, placePart } = ctx;
  if (district === "esportes_corrida") {
    return buildEsportesLandmarkStadium(ctx);
  }
  const h = shapeCityHeight(rawH, "palace");
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const metalMat = cityMaterials.metalMat || solidMat;
  const facadeMat = cityMaterials.facadeMaterials[district] || cityMaterials.facadeMaterials.simulacao || solidMat;
  const facadeKey = `facade_${district}`;
  const foliageMat = cityMaterials.foliageMat || solidMat;
  const glowMat = cityMaterials.accentGlowMat;

  const padH = 0.26;
  placeLocal("box", "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW * 1.0, padH, lotD * 1.0, 0, pal.podiumColor, idx);
  const deckY = GROUND_TOP_Y + padH;

  // 2. Ação -> Quartel-General Horizontal & Deck de Extração
  if (district === "acao") {
    const baseH = clamp(h * 0.68, 2.2, 3.8);
    const wingH = baseH * 0.68;

    // Bloco principal largo atrás (-Z) + duas alas laterais blindadas
    placeLocal("brutalist_ribbed", facadeKey, facadeMat, 0, deckY + baseH / 2, -lotD * 0.20, lotW * 0.64, baseH, lotD * 0.48, 0, pal.bodyColor, idx);
    placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + baseH * 0.82, -lotD * 0.20, lotW * 0.63, 0.22, lotD * 0.47, 0, pal.redAccentColor);
    placeLocal("beacon_bar", "glow", glowMat, 0, deckY + baseH * 0.92, -lotD * 0.20, lotW * 0.65, 0.14, lotD * 0.49, 0, pal.accentColor);

    for (const sxSign of [-1, 1]) {
      placeLocal("box", facadeKey, facadeMat, sxSign * lotW * 0.37, deckY + wingH / 2, -lotD * 0.04, lotW * 0.22, wingH, lotD * 0.72, 0, pal.podiumColor, idx);
      placeLocal("acao_stripe_band", "solid", solidMat, sxSign * lotW * 0.37, deckY + wingH * 0.80, -lotD * 0.04, lotW * 0.225, 0.18, lotD * 0.725, 0, pal.redAccentColor);
    }

    // Pátio frontal de heliponto (+Z) com helicóptero estacionado + radar no teto
    const heliW = Math.min(lotW * 0.42, lotD * 0.48);
    placeLocal("cornice_slab", "solid", solidMat, 0, deckY + 0.14, lotD * 0.24, heliW * 1.15, 0.28, heliW * 1.05, 0, pal.crownColor);
    placeLocal("acao_helipad_mark", "metal", metalMat, 0, deckY + 0.31, lotD * 0.24, heliW * 0.86, 0.06, heliW * 0.86, 0, pal.steelLightColor);
    placeLocal("acao_heli_mini", "solid", solidMat, 0, deckY + 0.62, lotD * 0.24, heliW * 0.62, 0.58, heliW * 0.62, 0.45, pal.podiumColor);
    placeLocal("acao_radar_dish", "metal", metalMat, -lotW * 0.20, deckY + baseH + 0.56, -lotD * 0.20, 1.0, 1.1, 1.0, 0.3, pal.steelLightColor);
    placeLocal("acao_comms_mast", "metal", metalMat, lotW * 0.20, deckY + baseH + 0.90, -lotD * 0.22, 0.70, 1.8, 0.70, 0, pal.steelLightColor);
    return padH + baseH + 1.2;
  }

  // 3. Terror & Sobrevivência -> Grande Hospital / Sanatório Horizontal em Quarentena
  if (district === "terror_sobrevivencia") {
    const mainH = clamp(h * 0.68, 2.4, 4.0);
    const manH = clamp(h * 0.24, 0.85, 1.35);
    placeLocal("ter_perimeter_fence", "metal", metalMat, 0, deckY + 0.42, 0, lotW * 0.96, 0.84, lotD * 0.96, 0, pal.crownColor);

    placeLocal("comp_u_wing", facadeKey, facadeMat, 0, deckY + mainH / 2, -lotD * 0.04, lotW * 0.88, mainH, lotD * 0.80, 0, pal.bodyColor, idx);
    placeLocal("ter_asylum_mansard", "solid", solidMat, 0, deckY + mainH + manH / 2, -lotD * 0.24, lotW * 0.86, manH, lotD * 0.38, 0, pal.crownColor, idx);
    placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + mainH * 0.82, -lotD * 0.24, lotW * 0.87, 0.20, lotD * 0.37, 0, pal.biohazardColor);

    // Tendas de triagem no pátio frontal + mastro de emergência
    placeLocal("ter_quarantine_tarp", "solid", solidMat, 0, deckY + 0.52, lotD * 0.26, lotW * 0.36, 1.04, lotD * 0.28, 0, pal.biohazardColor);
    placeLocal("ter_thick_radio_mast", "metal", metalMat, 0, deckY + mainH + manH + 0.85, -lotD * 0.24, 0.72, 1.7, 0.72, 0, pal.rustColor);
    placeLocal("box", "glow", glowMat, 0, deckY + mainH + manH + 1.76, -lotD * 0.24, 0.18, 0.22, 0.18, 0, pal.redAccentColor);
    placeLocal("beacon_bar", "glow", glowMat, 0, deckY + mainH * 0.74, -lotD * 0.24, lotW * 0.44, 0.14, lotD * 0.36, 0, pal.accentColor);
    return padH + mainH + manH + 1.5;
  }

  // 4. Palácio / Castelo Horizontal Clássico (RPG, Estratégia, Aventura, Indie, Simulação)
  const mainH = clamp(h * 0.62, 2.2, 3.8);
  const wingH = mainH * 0.72;
  const roofH = clamp(h * 0.24, 0.75, 1.35);
  const roofMain = pal.roofPalette?.[0] || pal.crownColor;
  const roofAlt = pal.roofPalette?.[2] || pal.crownColor;

  // Pavilhão central largo ao fundo (-Z) + duas alas simétricas avançando para formar pátio (+Z)
  placeLocal("box", facadeKey, facadeMat, 0, deckY + mainH / 2, -lotD * 0.18, lotW * 0.54, mainH, lotD * 0.48, 0, pal.bodyColor, idx);
  placeLocal("comp_palace_mansard", "solid", solidMat, 0, deckY + mainH + roofH / 2, -lotD * 0.18, lotW * 0.56, roofH, lotD * 0.50, 0, roofMain, idx);

  for (const sxSign of [-1, 1]) {
    const wxWing = sxSign * lotW * 0.36;
    placeLocal("box", facadeKey, facadeMat, wxWing, deckY + wingH / 2, 0.02 * lotD, lotW * 0.22, wingH, lotD * 0.82, 0, pal.bodyColor, idx);
    placeLocal("gable_roof", "solid", solidMat, wxWing, deckY + wingH + roofH * 0.38, 0.02 * lotD, lotW * 0.24, roofH * 0.76, lotD * 0.84, 0, roofMain, idx);
  }

  // Pórtico colunado frontal (+Z) + Cúpula central baixa e elegante
  placeLocal("comp_colonnade_portico", "solid", solidMat, 0, deckY + mainH * 0.42, lotD * 0.10, lotW * 0.38, mainH * 0.84, lotD * 0.18, 0, pal.podiumColor);

  const domeW = Math.min(lotW * 0.30, lotD * 0.42);
  const domeH = domeW * 0.78;
  const domeY = deckY + mainH + roofH * 0.78;
  if (district === "rpg") {
    placeLocal("rpg_ribbed_dome", "solid", solidMat, 0, domeY + domeH / 2, -lotD * 0.18, domeW, domeH, domeW, 0, roofAlt, idx);
    placeLocal("rpg_dome_ribs", "metal", metalMat, 0, domeY + domeH / 2, -lotD * 0.18, domeW * 1.02, domeH, domeW * 1.02, 0, pal.goldColor);
    for (const sxSign of [-1, 1]) {
      placeLocal("rpg_corner_turret", "solid", solidMat, sxSign * lotW * 0.42, deckY + wingH * 0.64, lotD * 0.36, 0.58, wingH * 1.28, 0.58, 0, roofMain);
    }
  } else {
    placeLocal("ribbed_dome", "metal", metalMat, 0, domeY + domeH / 2, -lotD * 0.18, domeW, domeH, domeW, 0, pal.goldColor || pal.crownColor, idx);
  }

  // Pátio nobre frontal com fonte central + jardins laterais + lanternas
  const fSize = clamp(Math.min(lotW, lotD) * 0.24, 0.55, 0.95);
  placeLocal("comp_courtyard_fountain", "solid", solidMat, 0, deckY + fSize * 0.42, lotD * 0.28, fSize, fSize * 0.84, fSize, 0, pal.podiumColor);
  placeLocal("box", "glow", glowMat, 0, deckY + fSize * 0.78, lotD * 0.28, fSize * 0.22, fSize * 0.22, fSize * 0.22, 0, pal.accentColor);

  const foliageCol = district === "rpg" ? pal.foliageGoldColor : pal.foliageColor;
  for (const sxSign of [-1, 1]) {
    placeLocal("res_garden_hedge", "foliage", foliageMat, sxSign * lotW * 0.19, deckY + 0.28, lotD * 0.32, lotW * 0.16, 0.52, lotD * 0.16, sxSign * 0.4, foliageCol);
    placeLocal("box", "glow", glowMat, sxSign * lotW * 0.16, deckY + mainH * 0.50, lotD * 0.19, 0.14, 0.18, 0.14, 0, pal.accentColor);
  }

  return domeY + domeH - GROUND_TOP_Y;
}
