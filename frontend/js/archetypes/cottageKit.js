import * as THREE from "three";
import { box, cyl, ico, makePitchedRoof, makeSlantedBlock, mergeParts } from "../core/primitives.js";
import { GROUND_TOP_Y, makeLocalPlacer, shapeCityHeight } from "../core/instancing.js";
import { adjustColor, clamp } from "../utils.js";

/**
 * Kit-of-Parts modular para Casas & Vilas Aconchegantes (estilo Townscaper).
 * Qualquer distrito que declare `houseStyle` + `generateHouseFacade` no registry
 * ativa automaticamente este kit sem duplicar geometrias nem builders.
 */
export function buildCottageKitGeometries(lib) {
  // 1. Telhados combináveis (todos em y ∈ [-0.5, +0.5], sem rotação local extra)
  lib.cot_roof_side_gable = (() => {
    const r = makePitchedRoof(1.08, 0.94, 1.10);
    r.rotateY(Math.PI / 2);
    r.translate(0, -0.03, 0);
    return mergeParts([r, box(1.12, 0.08, 0.08, 0, 0.45, 0)]);
  })();

  lib.cot_roof_front_gable = mergeParts([
    makePitchedRoof(1.10, 0.94, 1.08).translate(0, -0.03, 0),
    box(0.08, 0.08, 1.10, 0, 0.45, 0),
  ]);

  lib.cot_roof_mansard = mergeParts([
    box(1.08, 0.12, 1.08, 0, -0.44, 0),
    cyl(0.48, 0.75, 0.64, 4, 0, -0.06, 0, Math.PI / 4),
    makePitchedRoof(0.70, 0.34, 0.72).rotateY(Math.PI / 2).translate(0, 0.36, 0),
  ]);

  lib.cot_roof_gambrel = mergeParts([
    box(1.06, 0.36, 0.88, 0, -0.32, 0),
    makePitchedRoof(0.92, 0.66, 1.08).rotateY(Math.PI / 2).translate(0, 0.18, 0),
  ]);

  lib.cot_roof_shed = (() => {
    const s = makeSlantedBlock(1.08, 0.88, 1.08, 0.28);
    s.rotateY(-Math.PI / 2);
    return mergeParts([s, box(1.10, 0.10, 1.10, 0, -0.45, 0)]);
  })();

  // 2. Elementos de fachada e anexos combináveis
  lib.cot_dormer = mergeParts([
    box(0.76, 0.62, 0.78, 0, -0.19, 0.06),
    makePitchedRoof(0.92, 0.46, 0.90).translate(0, 0.27, 0.06),
  ]);

  lib.cot_bay_window = mergeParts([
    cyl(0.46, 0.46, 0.78, 6, 0, -0.06, 0),
    cyl(0.08, 0.52, 0.28, 6, 0, 0.42, 0),
    box(0.84, 0.10, 0.52, 0, -0.45, 0),
  ]);

  lib.cot_awning = (() => {
    const canopy = makeSlantedBlock(0.56, 0.68, 0.96, 0.22);
    canopy.rotateY(-Math.PI / 2);
    canopy.translate(0, 0.12, 0);
    return mergeParts([
      canopy,
      box(0.98, 0.16, 0.14, 0, -0.26, 0.24),
    ]);
  })();

  lib.cot_stoop = mergeParts([
    box(0.96, 0.36, 0.92, 0, -0.32, -0.04),
    box(0.76, 0.22, 0.50, 0, -0.39, 0.36),
    box(0.10, 0.76, 0.10, -0.40, 0.06, 0.22),
    box(0.10, 0.76, 0.10, 0.40, 0.06, 0.22),
    makePitchedRoof(0.98, 0.32, 0.72).translate(0, 0.38, 0.02),
  ]);

  lib.cot_chimney_tall = mergeParts([
    box(0.74, 0.76, 0.74, 0, -0.12, 0),
    box(0.90, 0.12, 0.90, 0, 0.30, 0),
    cyl(0.20, 0.24, 0.22, 6, 0, 0.43, 0),
  ]);

  lib.cot_picket_fence = mergeParts([
    box(0.96, 0.14, 0.08, 0, -0.10, 0.45),
    box(0.96, 0.14, 0.08, 0, 0.24, 0.45),
    box(0.10, 0.94, 0.10, -0.44, 0.0, 0.45),
    box(0.10, 0.94, 0.10, -0.22, 0.0, 0.45),
    box(0.10, 0.94, 0.10, 0.22, 0.0, 0.45),
    box(0.10, 0.94, 0.10, 0.44, 0.0, 0.45),
    box(0.08, 0.80, 0.90, -0.46, -0.06, 0),
    box(0.08, 0.80, 0.90, 0.46, -0.06, 0),
  ]);

  lib.cot_flower_bed = mergeParts([
    box(0.96, 0.32, 0.84, 0, -0.34, 0),
    ico(0.22, -0.26, 0.08, 0.02, 1.15, 0.95, 1.1),
    ico(0.24, 0.0, 0.14, -0.03, 1.2, 1.0, 1.1),
    ico(0.22, 0.26, 0.08, 0.03, 1.15, 0.95, 1.1),
  ]);

  lib.cot_round_tree = mergeParts([
    ico(0.32, 0, 0.06, 0, 1.15, 1.08, 1.15),
    ico(0.24, -0.16, -0.10, 0.12, 1.1, 0.95, 1.1),
    ico(0.24, 0.16, -0.08, -0.10, 1.1, 0.95, 1.1),
  ]);
}

const ROOF_OPTIONS = [
  "cot_roof_side_gable",
  "cot_roof_front_gable",
  "cot_roof_mansard",
  "cot_roof_gambrel",
  "cot_roof_shed",
];

function predictHouseCell(worldX, worldZ) {
  // Espelha exatamente o hash determinístico do patchHouseAtlasShader para alinhar a varanda à porta!
  const s = Math.sin(worldX * 12.9898 + worldZ * 78.233) * 43758.5453;
  const f = s - Math.floor(s);
  return Math.min(3, Math.max(0, Math.floor(f * 4.0)));
}

function pickHexColor(list, rng, lightJitter = 0.05) {
  const hex = list[Math.floor(rng() * list.length)];
  return adjustColor(hex, {
    hueShift: (rng() - 0.5) * 0.025,
    satScale: 0.92 + rng() * 0.18,
    lightBias: (rng() - 0.5) * lightJitter,
  });
}

/**
 * Monta uma casa isolada (1×1 ou 2×1) combinando peças do kit-of-parts:
 * corpo principal + possível anexo/sobrado em balanço + 1 de 5 telhados com telhas +
 * lucarna/bay-window/toldo + alpendre alinhado à porta + jardim florido!
 */
export function buildCottageHouse(ctx, houseStyle) {
  const { district, rawH, wx, wz, lotW, lotD, rotY, pal, idx, rng, cityMaterials, placePart } = ctx;
  const h = shapeCityHeight(rawH, "house");
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const roofMat = cityMaterials.roofTileMat || solidMat;
  const houseMat =
    cityMaterials.houseFacadeMaterials?.[district] ||
    cityMaterials.facadeMaterials[district] ||
    solidMat;
  const houseKey = cityMaterials.houseFacadeMaterials?.[district]
    ? `house_facade_${district}`
    : `facade_${district}`;
  const foliageMat = cityMaterials.foliageMat || solidMat;
  const glowMat = cityMaterials.accentGlowMat;

  const bodyCol = pickHexColor(houseStyle.bodyPalette, rng, 0.06);
  const roofCol = pickHexColor(houseStyle.roofColors, rng, 0.05);
  const accentCol = pickHexColor(houseStyle.accents, rng, 0.04);
  const bloomCol = new THREE.Color(
    houseStyle.bloomColors[Math.floor(rng() * houseStyle.bloomColors.length)]
  );
  const trimCol = new THREE.Color("#f5efe2");

  const padH = 0.12;
  placeLocal("box", "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW, padH, lotD, 0, pal.podiumColor, idx);
  const deckY = GROUND_TOP_Y + padH;

  // 4 composições de massa distintas (compacta, com ala lateral em L, sobrado jetty, ateliê com toldo)
  const layoutRoll = rng();
  const hasSideWing = lotW >= 1.2 || layoutRoll < 0.34;
  const hasUpperJetty = !hasSideWing && layoutRoll < 0.68 && h >= 1.35;

  const roofGeo = ROOF_OPTIONS[Math.floor(rng() * ROOF_OPTIONS.length)];
  const roofH = clamp(h * 0.38, 0.48, 0.88);
  const bodyH = Math.max(0.74, h - padH - roofH * 0.88);

  const mainW = hasSideWing ? lotW * 0.60 : lotW * 0.78;
  const mainD = lotD * 0.66;
  const mainX = hasSideWing ? -lotW * 0.13 : 0;
  const mainZ = -lotD * 0.07;

  // Calcula posição mundial do corpo principal para prever qual porta o shader escolheu
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const bodyWorldX = wx + mainX * cosR + mainZ * sinR;
  const bodyWorldZ = wz - mainX * sinR + mainZ * cosR;
  const cellIdx = predictHouseCell(bodyWorldX, bodyWorldZ);
  const doorDx = houseStyle.doorDx?.[cellIdx] ?? 0;

  if (hasUpperJetty) {
    const gH = bodyH * 0.48;
    const uH = bodyH - gH;
    placeLocal("box", houseKey, houseMat, mainX, deckY + gH / 2, mainZ, mainW * 0.94, gH, mainD * 0.94, 0, bodyCol, idx);
    placeLocal("box", houseKey, houseMat, mainX, deckY + gH + uH / 2, mainZ + 0.03 * lotD, mainW * 1.03, uH, mainD * 1.02, 0, bodyCol, idx);
  } else {
    placeLocal("box", houseKey, houseMat, mainX, deckY + bodyH / 2, mainZ, mainW, bodyH, mainD, 0, bodyCol, idx);
  }

  placeLocal(
    roofGeo,
    "roof_tile",
    roofMat,
    mainX,
    deckY + bodyH + roofH / 2,
    mainZ,
    mainW * 1.08,
    roofH,
    mainD * 1.08,
    0,
    roofCol,
    idx
  );

  // Anexo lateral em L (com cor própria ou contraste suave)
  if (hasSideWing) {
    const wingW = lotW * 0.34;
    const wingD = lotD * 0.52;
    const wingH = bodyH * 0.74;
    const wingRoofH = roofH * 0.72;
    const wingX = mainX + mainW * 0.5 + wingW * 0.44;
    const wingZ = mainZ + 0.05 * lotD;
    const wingCol = rng() < 0.45 ? pickHexColor(houseStyle.bodyPalette, rng, 0.04) : bodyCol;

    placeLocal("box", houseKey, houseMat, wingX, deckY + wingH / 2, wingZ, wingW, wingH, wingD, 0, wingCol, idx);
    placeLocal(
      "cot_roof_shed",
      "roof_tile",
      roofMat,
      wingX,
      deckY + wingH + wingRoofH / 2,
      wingZ,
      wingW * 1.06,
      wingRoofH,
      wingD * 1.06,
      0,
      roofCol,
      idx
    );
  }

  // Alpendre / toldo alinhado com a porta da célula do atlas!
  const doorX = mainX + doorDx * mainW;
  const frontZ = mainZ + mainD * 0.5;
  if (cellIdx === 3) {
    // Célula 3 é ateliê/café com vitrine -> toldo colorido sobre a vitrine!
    placeLocal("cot_awning", "solid", solidMat, mainX - mainW * 0.14, deckY + bodyH * 0.48, frontZ + 0.09, mainW * 0.56, 0.24, 0.22, 0, accentCol);
  } else {
    const stoopH = Math.min(bodyH * 0.64, 0.58);
    placeLocal("cot_stoop", "solid", solidMat, doorX, deckY + stoopH / 2, frontZ + 0.10, Math.min(mainW * 0.46, 0.38), stoopH, 0.24, 0, trimCol);
  }
  placeLocal("box", "glow", glowMat, doorX + 0.10, deckY + Math.min(bodyH * 0.50, 0.48), frontZ + 0.05, 0.07, 0.09, 0.07, 0, new THREE.Color("#ffd27a"));

  // Bay window ou lucarna no telhado para quebrar o "cubo"
  const featRoll = rng();
  if (featRoll < 0.42 && roofGeo !== "cot_roof_front_gable") {
    placeLocal("cot_dormer", "solid", solidMat, mainX - doorDx * mainW * 0.5, deckY + bodyH + roofH * 0.36, mainZ + mainD * 0.26, mainW * 0.36, roofH * 0.56, mainD * 0.38, 0, bodyCol);
  } else if (featRoll < 0.72 && cellIdx !== 3) {
    const bayX = mainX - Math.sign(doorDx || 1) * mainW * 0.24;
    placeLocal("cot_bay_window", "solid", solidMat, bayX, deckY + bodyH * 0.38, frontZ + 0.07, mainW * 0.34, bodyH * 0.62, 0.20, 0, trimCol);
  }

  // Chaminé + cerca branca baixa + canteiro florido / árvore redonda
  if (rng() < 0.78) {
    const chH = roofH * 0.85;
    placeLocal("cot_chimney_tall", "solid", solidMat, mainX - mainW * 0.30, deckY + bodyH + roofH * 0.55, mainZ - mainD * 0.18, 0.20, chH, 0.20, 0, accentCol);
  }

  placeLocal("cot_picket_fence", "solid", solidMat, 0, deckY + 0.14, 0, lotW * 0.95, 0.28, lotD * 0.95, 0, trimCol);
  placeLocal("cot_flower_bed", "foliage", foliageMat, -Math.sign(doorDx || -1) * lotW * 0.24, deckY + 0.13, lotD * 0.34, lotW * 0.34, 0.24, 0.18, 0, pal.foliageColor);
  placeLocal("cot_flower_bed", "solid", solidMat, -Math.sign(doorDx || -1) * lotW * 0.24, deckY + 0.16, lotD * 0.34, lotW * 0.26, 0.18, 0.14, 0, bloomCol);

  if (rng() < 0.62) {
    const tx = hasSideWing ? -lotW * 0.34 : lotW * 0.32;
    const tz = lotD * 0.26;
    placeLocal("cyl_tower", "solid", solidMat, tx, deckY + 0.18, tz, 0.09, 0.36, 0.09, 0, new THREE.Color("#6b4c35"));
    placeLocal("cot_round_tree", "foliage", foliageMat, tx, deckY + 0.48, tz, 0.42, 0.44, 0.42, rng() * 3, pal.foliageColor);
  }

  return padH + bodyH + roofH;
}

/**
 * Fileira de Casas Geminadas Townscaper (2×1, 3×1, 4×1):
 * cada unidade da fileira recebe sua própria cor pastel vibrante, tipo de telhado com telhas,
 * recuo sutil, lucarna/toldo/varanda alinhada à porta e chaminés alternadas!
 */
export function buildCottageRowhouse(ctx, houseStyle) {
  const { district, rawH, wx, wz, lotW, lotD, frontCells, rotY, pal, idx, rng, cityMaterials, placePart } = ctx;
  const baseH = shapeCityHeight(rawH, "rowhouse");
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const roofMat = cityMaterials.roofTileMat || solidMat;
  const houseMat =
    cityMaterials.houseFacadeMaterials?.[district] ||
    cityMaterials.facadeMaterials[district] ||
    solidMat;
  const houseKey = cityMaterials.houseFacadeMaterials?.[district]
    ? `house_facade_${district}`
    : `facade_${district}`;
  const foliageMat = cityMaterials.foliageMat || solidMat;
  const glowMat = cityMaterials.accentGlowMat;

  const units = clamp(Math.round(frontCells || 2), 2, 4);
  const padH = 0.14;
  placeLocal("box", "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW, padH, lotD, 0, pal.podiumColor, idx);
  const deckY = GROUND_TOP_Y + padH;

  const usableW = lotW * 0.96;
  const unitW = usableW / units;
  const startX = -usableW / 2 + unitW / 2;
  const trimCol = new THREE.Color("#f6f0e4");
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);

  // Garante cores vizinhas distintas na mesma fileira!
  const paletteLen = houseStyle.bodyPalette.length;
  let prevColorIdx = -1;
  let maxTop = padH + baseH;

  for (let u = 0; u < units; u++) {
    let colIdx = Math.floor(rng() * paletteLen);
    if (colIdx === prevColorIdx) colIdx = (colIdx + 1 + Math.floor(rng() * (paletteLen - 1))) % paletteLen;
    prevColorIdx = colIdx;

    const unitBodyCol = adjustColor(houseStyle.bodyPalette[colIdx], {
      satScale: 0.94 + rng() * 0.16,
      lightBias: (rng() - 0.5) * 0.05,
    });
    const unitRoofCol = pickHexColor(houseStyle.roofColors, rng, 0.05);
    const accentCol = pickHexColor(houseStyle.accents, rng, 0.04);
    const bloomCol = new THREE.Color(
      houseStyle.bloomColors[(u + Math.floor(rng() * 3)) % houseStyle.bloomColors.length]
    );

    const ux = startX + u * unitW;
    const hJitter = 0.86 + rng() * 0.30;
    const unitH = Math.max(1.30, baseH * hJitter);
    const roofH = clamp(unitH * 0.34, 0.48, 0.90);
    const bodyH = Math.max(0.84, unitH - padH - roofH * 0.88);

    const ud = lotD * (0.66 + (u % 2) * 0.08);
    const uz = -lotD * 0.06 + ((u % 2) - 0.5) * 0.05 * lotD;

    const uWorldX = wx + ux * cosR + uz * sinR;
    const uWorldZ = wz - ux * sinR + uz * cosR;
    const cellIdx = predictHouseCell(uWorldX, uWorldZ);
    const doorDx = houseStyle.doorDx?.[cellIdx] ?? 0;

    placeLocal("box", houseKey, houseMat, ux, deckY + bodyH / 2, uz, unitW * 1.015, bodyH, ud, 0, unitBodyCol, idx);

    const roofGeo = ROOF_OPTIONS[(u + Math.floor(rng() * 3)) % 4];
    placeLocal(
      roofGeo,
      "roof_tile",
      roofMat,
      ux,
      deckY + bodyH + roofH / 2,
      uz,
      unitW * 1.04,
      roofH,
      ud * 1.08,
      0,
      unitRoofCol,
      idx
    );

    const doorX = ux + doorDx * unitW;
    const frontZ = uz + ud * 0.5;
    if (cellIdx === 3) {
      placeLocal("cot_awning", "solid", solidMat, ux - unitW * 0.10, deckY + bodyH * 0.46, frontZ + 0.08, unitW * 0.62, 0.22, 0.20, 0, accentCol);
    } else {
      const stoopH = Math.min(bodyH * 0.58, 0.56);
      placeLocal("cot_stoop", "solid", solidMat, doorX, deckY + stoopH / 2, frontZ + 0.09, Math.min(unitW * 0.48, 0.36), stoopH, 0.22, 0, trimCol);
    }
    placeLocal("box", "glow", glowMat, doorX + 0.08, deckY + Math.min(bodyH * 0.48, 0.46), frontZ + 0.04, 0.07, 0.09, 0.07, 0, new THREE.Color("#ffd27a"));

    if (roofGeo === "cot_roof_side_gable" && rng() < 0.55) {
      placeLocal("cot_dormer", "solid", solidMat, ux, deckY + bodyH + roofH * 0.34, uz + ud * 0.24, unitW * 0.42, roofH * 0.54, ud * 0.36, 0, unitBodyCol);
    }

    if (u % 2 === 0 || rng() < 0.35) {
      placeLocal("cot_chimney_tall", "solid", solidMat, ux - unitW * 0.28, deckY + bodyH + roofH * 0.56, uz - ud * 0.18, 0.18, roofH * 0.78, 0.18, 0, accentCol);
    }

    placeLocal("cot_flower_bed", "foliage", foliageMat, ux - Math.sign(doorDx || 1) * unitW * 0.22, deckY + 0.12, lotD * 0.38, unitW * 0.46, 0.22, 0.16, 0, pal.foliageColor);
    placeLocal("cot_flower_bed", "solid", solidMat, ux - Math.sign(doorDx || 1) * unitW * 0.22, deckY + 0.15, lotD * 0.38, unitW * 0.34, 0.16, 0.12, 0, bloomCol);

    maxTop = Math.max(maxTop, padH + bodyH + roofH);
  }

  return maxTop;
}
