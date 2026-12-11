import * as THREE from "three";
import { buildCottageHouse, buildCottageRowhouse } from "./cottageKit.js";
import { box, cyl, ico, makePitchedRoof, makeSlantedBlock, mergeParts } from "../core/primitives.js";
import { GROUND_TOP_Y, makeLocalPlacer, shapeCityHeight } from "../core/instancing.js";
import { getDistrictModule } from "../districts/registry.js";
import { clamp } from "../utils.js";

export function buildResidentialGeometries(lib) {
  // Telhado duas águas com cumeeira ao longo de X (beiral frontal em +Z)
  lib.res_gable_roof = (() => {
    const r = makePitchedRoof(1.06, 0.92, 1.08);
    r.rotateY(Math.PI / 2);
    r.translate(0, -0.04, 0);
    return mergeParts([r, box(1.10, 0.08, 0.09, 0, 0.44, 0)]);
  })();

  // Telhado duas águas com empena voltada para a rua (+Z) + lucarna + chaminé
  lib.res_dormer_gable = mergeParts([
    makePitchedRoof(1.08, 0.96, 1.06),
    box(0.10, 0.08, 1.08, 0, 0.45, 0),
    box(0.22, 0.56, 0.22, -0.26, 0.18, -0.16),
  ]);

  // Telhado piramidal de 4 águas com beiral
  lib.res_hip_roof = mergeParts([
    box(1.06, 0.14, 1.06, 0, -0.43, 0),
    cyl(0.14, 0.72, 0.86, 4, 0, 0.07, 0, Math.PI / 4),
  ]);

  // Cobertura contemporânea com platibanda e claraboia / climatização
  lib.res_flat_parapet = mergeParts([
    box(1.04, 0.28, 1.04, 0, -0.36, 0),
    box(1.04, 0.22, 0.10, 0, -0.14, 0.47),
    box(1.04, 0.22, 0.10, 0, -0.14, -0.47),
    box(0.10, 0.22, 1.04, -0.47, -0.14, 0),
    box(0.10, 0.22, 1.04, 0.47, -0.14, 0),
    box(0.42, 0.24, 0.34, -0.14, -0.14, -0.12),
    makeSlantedBlock(0.32, 0.26, 0.30, 0.25).translate(0.20, -0.12, 0.10),
  ]);

  // Varanda frontal acolhedora (+Z) com 2 pilares e degrau
  lib.res_porch = mergeParts([
    box(0.84, 0.16, 0.92, 0, -0.42, 0),
    box(0.11, 0.72, 0.11, -0.34, 0.0, 0.36),
    box(0.11, 0.72, 0.11, 0.34, 0.0, 0.36),
    makeSlantedBlock(0.92, 0.22, 0.98, 0.35).rotateY(-Math.PI / 2).translate(0, 0.39, 0),
  ]);

  // Mureta / cerca baixa de quintal aberta para entrada frontal (+Z)
  lib.res_yard_fence = mergeParts([
    box(0.98, 0.44, 0.10, 0, -0.28, -0.45),
    box(0.10, 0.44, 0.96, -0.45, -0.28, 0),
    box(0.10, 0.44, 0.96, 0.45, -0.28, 0),
    box(0.28, 0.44, 0.10, -0.35, -0.28, 0.45),
    box(0.28, 0.44, 0.10, 0.35, -0.28, 0.45),
  ]);

  // Sebes / arbustos ornamentais de jardim
  lib.res_garden_hedge = mergeParts([
    ico(0.26, -0.24, -0.06, 0, 1.15, 0.88, 1.1),
    ico(0.28, 0.0, 0.02, 0.04, 1.2, 0.92, 1.12),
    ico(0.25, 0.24, -0.06, -0.02, 1.12, 0.86, 1.1),
  ]);

  lib.res_chimney = mergeParts([
    box(0.42, 0.84, 0.42, 0, -0.08, 0),
    box(0.54, 0.16, 0.54, 0, 0.40, 0),
  ]);
}

function getResidentialStyle(district, pal, rng) {
  const roofList = pal.roofPalette || [pal.crownColor];
  const pickRoof = (idx) => roofList[idx % roofList.length] || pal.crownColor;

  if (district === "rpg") {
    return {
      roofGeo: rng() < 0.55 ? "res_gable_roof" : "res_dormer_gable",
      roofColor: pickRoof(Math.floor(rng() * roofList.length)),
      trimColor: pal.timberColor || pal.podiumColor,
      glowColor: pal.accentColor,
      hasYardTree: true,
      treeColor: rng() < 0.45 ? pal.foliageGoldColor : pal.cypressColor,
      modern: false,
    };
  }
  if (district === "acao") {
    return {
      roofGeo: "res_flat_parapet",
      roofColor: pal.crownColor,
      trimColor: pal.podiumColor,
      glowColor: rng() < 0.5 ? pal.redAccentColor : pal.accentColor,
      hasYardTree: false,
      treeColor: pal.foliageColor,
      modern: true,
      accentStripe: pal.redAccentColor,
    };
  }
  if (district === "terror_sobrevivencia") {
    return {
      roofGeo: "ter_broken_gable",
      roofColor: pal.crownColor,
      trimColor: pal.rustColor || pal.podiumColor,
      glowColor: rng() < 0.65 ? pal.accentColor : pal.eerieColor,
      hasYardTree: false,
      treeColor: pal.podiumColor,
      modern: false,
    };
  }
  if (district === "simulacao" || district === "esportes_corrida") {
    return {
      roofGeo: "res_flat_parapet",
      roofColor: pal.crownColor,
      trimColor: pal.podiumColor,
      glowColor: pal.accentColor,
      hasYardTree: district === "esportes_corrida",
      treeColor: pal.foliageColor,
      modern: true,
      accentStripe: pal.accentColor,
    };
  }
  if (district === "estrategia") {
    return {
      roofGeo: "res_hip_roof",
      roofColor: pal.crownColor,
      trimColor: pal.goldColor || pal.podiumColor,
      glowColor: pal.accentColor,
      hasYardTree: true,
      treeColor: pal.foliageColor,
      modern: false,
    };
  }
  // indie_casual e aventura: vilas aconchegantes com telhados inclinados e jardim
  return {
    roofGeo: rng() < 0.5 ? "res_gable_roof" : "res_dormer_gable",
    roofColor: pal.crownColor,
    trimColor: pal.podiumColor,
    glowColor: pal.accentColor,
    hasYardTree: true,
    treeColor: pal.foliageColor,
    modern: false,
  };
}

function tintColor(baseColor, shiftL = 0, shiftS = 0) {
  const c = baseColor ? baseColor.clone() : new THREE.Color("#d8d0c4");
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, clamp(hsl.s + shiftS, 0.04, 0.95), clamp(hsl.l + shiftL, 0.14, 0.90));
  return c;
}

/**
 * Casa isolada térrea ou sobrado com quintal/varanda (lote 1×1 ou 2×1).
 */
export function buildHouseBuilding(ctx) {
  const districtMod = getDistrictModule(ctx.district);
  if (districtMod?.houseStyle) {
    return buildCottageHouse(ctx, districtMod.houseStyle);
  }
  const { district, rawH, wx, wz, lotW, lotD, rotY, pal, idx, rng, cityMaterials, placePart } = ctx;
  const h = shapeCityHeight(rawH, "house");
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const roofMat = cityMaterials.roofTileMat || solidMat;
  const facadeMat = cityMaterials.facadeMaterials[district] || cityMaterials.facadeMaterials.simulacao || solidMat;
  const facadeKey = `facade_${district}`;
  const foliageMat = cityMaterials.foliageMat || solidMat;
  const glowMat = cityMaterials.accentGlowMat;

  const style = getResidentialStyle(district, pal, rng);
  const padH = 0.12;
  placeLocal("box", "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW * 1.0, padH, lotD * 1.0, 0, pal.podiumColor, idx);
  const deckY = GROUND_TOP_Y + padH;

  // Mureta de quintal discreta na base
  placeLocal("res_yard_fence", "solid", solidMat, 0, deckY + 0.16, 0, lotW * 0.96, 0.32, lotD * 0.96, 0, style.trimColor);

  const roofH = style.modern ? clamp(h * 0.22, 0.24, 0.42) : clamp(h * 0.38, 0.46, 0.85);
  const bodyH = Math.max(0.68, h - padH - roofH);
  const bw = lotW * 0.78;
  const bd = lotD * 0.68;
  const bz = -lotD * 0.08;

  placeLocal("box", facadeKey, facadeMat, 0, deckY + bodyH / 2, bz, bw, bodyH, bd, 0, pal.bodyColor, idx);
  const useTiles = !style.modern && style.roofGeo !== "ter_broken_gable";
  placeLocal(style.roofGeo, useTiles ? "roof_tile" : "solid", useTiles ? roofMat : solidMat, 0, deckY + bodyH + roofH / 2, bz, bw * 1.06, roofH, bd * 1.06, 0, style.roofColor, idx);

  if (style.accentStripe) {
    placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + bodyH * 0.84, bz, bw * 1.01, 0.11, bd * 1.01, 0, style.accentStripe);
  }

  // Varanda frontal em +Z + lanterna acolhedora na porta
  const porchH = Math.min(bodyH * 0.78, 0.66);
  const porchD = lotD * 0.24;
  placeLocal("res_porch", "solid", solidMat, 0, deckY + porchH / 2, bz + bd * 0.5 + porchD * 0.42, bw * 0.62, porchH, porchD, 0, style.trimColor);
  placeLocal("box", "glow", glowMat, 0.16 * bw, deckY + porchH * 0.72, bz + bd * 0.5 + 0.06, 0.09, 0.11, 0.08, 0, style.glowColor);

  // Chaminé ou arbusto no jardim frontal
  if (!style.modern && rng() < 0.72) {
    placeLocal("res_chimney", "solid", solidMat, -bw * 0.28, deckY + bodyH + roofH * 0.55, bz - bd * 0.16, 0.22, roofH * 0.75, 0.22, 0, pal.podiumColor);
  }
  if (style.hasYardTree) {
    placeLocal("res_garden_hedge", "foliage", foliageMat, -lotW * 0.28, deckY + 0.18, lotD * 0.34, lotW * 0.32, 0.32, 0.22, 0, style.treeColor);
  }

  return padH + bodyH + roofH;
}

/**
 * Conjunto de Casas Geminadas (2×1, 3×1, 4×1): várias casinhas conectadas lado a lado
 * voltadas para a rua (+Z), somando horizontalmente o volume do jogo!
 */
export function buildRowhouseBuilding(ctx) {
  const districtMod = getDistrictModule(ctx.district);
  if (districtMod?.houseStyle) {
    return buildCottageRowhouse(ctx, districtMod.houseStyle);
  }
  const { district, rawH, wx, wz, lotW, lotD, frontCells, rotY, pal, idx, rng, cityMaterials, placePart } = ctx;
  const baseH = shapeCityHeight(rawH, "rowhouse");
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const roofMat = cityMaterials.roofTileMat || solidMat;
  const facadeMat = cityMaterials.facadeMaterials[district] || cityMaterials.facadeMaterials.simulacao || solidMat;
  const facadeKey = `facade_${district}`;
  const foliageMat = cityMaterials.foliageMat || solidMat;
  const glowMat = cityMaterials.accentGlowMat;

  const units = clamp(Math.round(frontCells || 2), 2, 4);
  const padH = 0.14;
  placeLocal("box", "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW * 1.0, padH, lotD * 1.0, 0, pal.podiumColor, idx);
  const deckY = GROUND_TOP_Y + padH;

  const usableW = lotW * 0.96;
  const unitW = usableW / units;
  const startX = -usableW / 2 + unitW / 2;
  const roofList = pal.roofPalette || [pal.crownColor];
  let maxTop = padH + baseH;

  for (let u = 0; u < units; u++) {
    const ux = startX + u * unitW;
    const style = getResidentialStyle(district, pal, rng);
    const hJitter = 0.88 + rng() * 0.24;
    const unitH = Math.max(1.25, baseH * hJitter);
    const roofH = style.modern ? clamp(unitH * 0.18, 0.24, 0.44) : clamp(unitH * 0.34, 0.48, 0.92);
    const bodyH = Math.max(0.82, unitH - padH - roofH);

    const depthRatio = 0.68 + (u % 2) * 0.08;
    const ud = lotD * depthRatio;
    const uz = -lotD * 0.08 + ((u % 2) - 0.5) * 0.04 * lotD;

    const unitBodyCol = tintColor(pal.bodyColor, ((u % 3) - 1) * 0.045, 0);
    const unitRoofCol =
      roofList.length > 1
        ? roofList[u % roofList.length]
        : tintColor(style.roofColor, ((u % 2) - 0.5) * 0.06, 0);

    // Corpo colado lateralmente (overlap mínimo de 1% para parecerem geminadas sem fresta)
    placeLocal("box", facadeKey, facadeMat, ux, deckY + bodyH / 2, uz, unitW * 1.01, bodyH, ud, 0, unitBodyCol, idx);

    // Telhado individual de cada casa da fileira
    const roofGeo = style.modern
      ? "res_flat_parapet"
      : district === "terror_sobrevivencia"
        ? "ter_broken_gable"
        : u % 2 === 0
          ? "res_dormer_gable"
          : "res_gable_roof";
    const useTiles = !style.modern && roofGeo !== "ter_broken_gable";
    placeLocal(roofGeo, useTiles ? "roof_tile" : "solid", useTiles ? roofMat : solidMat, ux, deckY + bodyH + roofH / 2, uz, unitW * 1.03, roofH, ud * 1.06, 0, unitRoofCol, idx);

    if (style.accentStripe) {
      placeLocal("acao_stripe_band", "solid", solidMat, ux, deckY + bodyH * 0.82, uz, unitW * 1.02, 0.12, ud * 1.01, 0, style.accentStripe);
    }

    // Varanda frontal individual + luz da porta em +Z
    const porchH = Math.min(bodyH * 0.66, 0.64);
    const porchD = Math.min(lotD * 0.22, 0.26);
    placeLocal("res_porch", "solid", solidMat, ux, deckY + porchH / 2, uz + ud * 0.5 + porchD * 0.42, unitW * 0.64, porchH, porchD, 0, style.trimColor);
    placeLocal("box", "glow", glowMat, ux + unitW * 0.18, deckY + porchH * 0.72, uz + ud * 0.5 + 0.06, 0.08, 0.11, 0.08, 0, style.glowColor);

    if (!style.modern && u % 2 === 0) {
      placeLocal("res_chimney", "solid", solidMat, ux - unitW * 0.26, deckY + bodyH + roofH * 0.62, uz - ud * 0.18, 0.20, roofH * 0.72, 0.20, 0, pal.podiumColor);
    }

    if (style.hasYardTree && (u === 0 || u === units - 1)) {
      placeLocal("res_garden_hedge", "foliage", foliageMat, ux, deckY + 0.16, lotD * 0.40, unitW * 0.58, 0.28, 0.18, 0, style.treeColor);
    }

    maxTop = Math.max(maxTop, padH + bodyH + roofH);
  }

  return maxTop;
}
