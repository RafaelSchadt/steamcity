import * as THREE from "three";
import { box, cyl, makeSlantedBlock, mergeParts, placeWallButtresses } from "../core/primitives.js";
import { GROUND_TOP_Y, makeLocalPlacer, shapeCityHeight } from "../core/instancing.js";
import { clamp } from "../utils.js";

export const ACTION_VARIANTS = {
  1: [
    { id: "acao_1a", name: "Kiosk Tático em Balanço (1×1)" },
    { id: "acao_1b", name: "Torre Relé Chanfrada (1×1)" },
    { id: "acao_1c", name: "Posto Suspenso sobre Pilotis (1×1)" },
  ],
  2: [
    { id: "acao_2a", name: "Estação Cantilever (2×2)" },
    { id: "acao_2b", name: "Bunker Hangar de Extração (2×2)" },
    { id: "acao_2c", name: "Bloco Tático Escalonado (2×2)" },
  ],
  3: [
    { id: "acao_3a", name: "Deck de Pouso em Balanço (3×3)" },
    { id: "acao_3b", name: "Lâminas Geminadas c/ Ponte Aérea (3×3)" },
  ],
  4: [
    { id: "acao_4a", name: "Monólito Fendido de Assalto (4×4)" },
    { id: "acao_4b", name: "Ziggurat de Comando Cinético (4×4)" },
  ],
  5: [
    { id: "acao_5a", name: "Arcologia Neo-Tática (5×5)" },
    { id: "acao_5b", name: "Colossos Gêmeos de Extração (5×5)" },
  ],
};

export const ACTION_CONFIG = {
  label: "Ação",
  uiColor: "#ef4444",
  facadeStyle: "tactical_bands",
  allowTerraceFoliage: false,
  palette: {
    body: ["#8e9298", "#7f848c", "#989ba0"],
    podium: "#1b2028",
    crown: "#252b35",
    accent: "#ff7a00",
    redAccent: "#ff2e1f",
    steelLight: "#cfd6df",
    crate: "#c48c3c",
    window: "#ffbe73",
    windowAlt: "#ff5c28",
    glass: "#141a22",
  },
  materialBias: { rough: 0.62, metal: 0.34 },
  variantsByTier: ACTION_VARIANTS,
  archetypes: [
    ...ACTION_VARIANTS[1].map((v) => ({ ...v, minFp: 1, maxFp: 1 })),
    ...ACTION_VARIANTS[2].map((v) => ({ ...v, minFp: 2, maxFp: 2 })),
    ...ACTION_VARIANTS[3].map((v) => ({ ...v, minFp: 3, maxFp: 3 })),
    ...ACTION_VARIANTS[4].map((v) => ({ ...v, minFp: 4, maxFp: 4 })),
    ...ACTION_VARIANTS[5].map((v) => ({ ...v, minFp: 5, maxFp: 5 })),
  ],
};

export function generateActionFacade(palette, bp, rng, aCtx, eCtx, rCtx, size, wallRough, helpers) {
  const det = bp?.dna_deterioracao ?? 0.2;
  const cols = 4;
  const rows = 6;
  const cw = size / cols;
  const rh = size / rows;

  aCtx.fillStyle = "#c9ccd1";
  aCtx.fillRect(0, 0, size, size);

  for (let c = 0; c < cols; c++) {
    const x0 = c * cw;
    aCtx.fillStyle = "#b5bac2";
    aCtx.fillRect(x0, 0, 12, size);
    aCtx.fillStyle = "rgba(18, 22, 28, 0.44)";
    aCtx.fillRect(x0 + 12, 0, 5, size);
    aCtx.fillStyle = "rgba(255, 255, 255, 0.22)";
    aCtx.fillRect(x0 + 17, 0, 2, size);
  }

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;

    aCtx.fillStyle = "#bcc1c9";
    aCtx.fillRect(0, y0, size, rh * 0.44);
    aCtx.fillStyle = "rgba(255, 255, 255, 0.24)";
    aCtx.fillRect(0, y0, size, 4);
    aCtx.fillStyle = "rgba(18, 22, 28, 0.36)";
    aCtx.fillRect(0, y0 + rh * 0.44 - 3, size, 3);

    if (r % 3 === 2) {
      const bandY = y0 + rh * 0.34;
      const bandH = 8;
      aCtx.fillStyle = "#1d222a";
      aCtx.fillRect(0, bandY, size, bandH);
      aCtx.fillStyle = "#f59e0b";
      for (let cx = -16; cx < size + 16; cx += 24) {
        aCtx.beginPath();
        aCtx.moveTo(cx, bandY + bandH);
        aCtx.lineTo(cx + 10, bandY);
        aCtx.lineTo(cx + 20, bandY);
        aCtx.lineTo(cx + 10, bandY + bandH);
        aCtx.closePath();
        aCtx.fill();
      }
    }

    const slitY = y0 + rh * 0.50;
    const slitH = rh * 0.32;
    const floorLit = rng() < clamp(0.56 * (1 - det * 0.25), 0.24, 0.72);

    for (let c = 0; c < cols; c++) {
      const x0 = c * cw + 20;
      const w = cw - 28;
      helpers.drawGlassPane(aCtx, rCtx, x0, slitY, w, slitH, palette.glass, true);

      aCtx.fillStyle = "rgba(30, 36, 44, 0.38)";
      aCtx.fillRect(x0 - 3, y0 + 10, 3, 3);
      aCtx.fillRect(x0 + w, y0 + 10, 3, 3);

      aCtx.fillStyle = "#3a424e";
      aCtx.fillRect(x0 + w * 0.48, slitY, 4, slitH);
      rCtx.fillStyle = `rgb(${wallRough},${wallRough},${wallRough})`;
      rCtx.fillRect(x0 + w * 0.48, slitY, 4, slitH);

      if ((floorLit && rng() < 0.78) || rng() < 0.14) {
        eCtx.fillStyle = rng() < 0.35 ? (palette.windowAlt || "#ff5c28") : (palette.window || "#ffbe73");
        eCtx.globalAlpha = 0.72 + rng() * 0.28;
        eCtx.fillRect(x0 + 3, slitY + 4, w * 0.45 - 4, slitH - 8);
        eCtx.fillRect(x0 + w * 0.52 + 2, slitY + 4, w * 0.45 - 4, slitH - 8);
        eCtx.globalAlpha = 1;
      }
    }
  }
}

export function buildActionGeometries(lib) {
  lib.acao_base_pad = mergeParts([
    box(1.0, 0.56, 1.0, 0, -0.22, 0),
    box(0.95, 0.44, 0.95, 0, 0.28, 0),
  ]);

  lib.acao_vert_stripe = mergeParts([
    box(0.11, 1.0, 0.24, -0.49, 0, 0.16),
    box(0.11, 1.0, 0.24, 0.49, 0, 0.16),
    box(0.24, 1.0, 0.11, 0, 0, 0.49),
    box(0.24, 1.0, 0.11, 0, 0, -0.49),
  ]);

  lib.acao_t1_body = mergeParts([
    box(0.76, 1.0, 0.76),
    box(0.84, 0.22, 0.84, 0, -0.39, 0),
    box(0.14, 0.96, 0.14, -0.35, -0.02, -0.35),
    box(0.14, 0.96, 0.14, 0.35, -0.02, -0.35),
    box(0.14, 0.96, 0.14, -0.35, -0.02, 0.35),
    box(0.14, 0.96, 0.14, 0.35, -0.02, 0.35),
  ]);
  lib.acao_t1_roof = mergeParts([
    box(0.96, 0.46, 0.96, 0, -0.27, 0),
    box(0.58, 0.36, 0.58, 0, 0.14, 0),
    box(0.24, 0.18, 0.24, 0.18, 0.41, -0.16),
  ]);

  lib.acao_t2_bunker = mergeParts([
    cyl(0.62, 0.65, 1.0, 8, 0, 0, 0, Math.PI / 8),
    box(0.84, 0.96, 0.84, 0, -0.02, 0),
  ]);
  lib.acao_t2_armor = (() => {
    const parts = [
      box(0.32, 0.14, 0.24, 0, -0.43, 0.46),
      box(0.30, 0.26, 0.20, 0, -0.27, 0.43),
      box(0.28, 0.34, 0.16, 0, -0.02, 0.40),
      box(0.34, 0.12, 0.22, 0, 0.24, 0.39),
    ];
    placeWallButtresses(parts, 0.42, [-0.24, 0.24], 0.11, 0.86, 0.11, 0.03, -0.07);
    return mergeParts(parts);
  })();
  lib.acao_t2_roof = mergeParts([
    cyl(0.64, 0.65, 0.44, 8, 0, -0.28, 0, Math.PI / 8),
    box(0.76, 0.22, 0.76, 0, 0.04, 0),
    box(0.26, 0.24, 0.26, -0.22, 0.26, 0.18),
  ]);

  lib.acao_t3_fort_walls = mergeParts([
    box(0.92, 0.66, 0.24, 0, -0.17, -0.34),
    box(0.24, 0.66, 0.88, -0.34, -0.17, 0),
    box(0.24, 0.66, 0.88, 0.34, -0.17, 0),
    box(0.92, 0.56, 0.22, 0, -0.22, 0.35),
    box(0.28, 1.0, 0.28, -0.35, 0, 0.35),
    box(0.28, 1.0, 0.28, 0.35, 0, 0.35),
    box(0.26, 0.86, 0.26, -0.35, -0.07, -0.35),
    box(0.26, 0.86, 0.26, 0.35, -0.07, -0.35),
  ]);
  lib.acao_t3_fort_armor = (() => {
    const parts = [
      box(0.28, 0.46, 0.12, 0, -0.27, 0.44),
      box(0.32, 0.12, 0.32, -0.35, 0.44, 0.35),
      box(0.32, 0.12, 0.32, 0.35, 0.44, 0.35),
    ];
    placeWallButtresses(parts, 0.44, [-0.16, 0.16], 0.08, 0.62, 0.09, 0.025, -0.19);
    return mergeParts(parts);
  })();
  lib.acao_t3_keep = mergeParts([
    box(0.88, 1.0, 0.88),
    box(0.96, 0.16, 0.96, 0, 0.42, 0),
    box(0.14, 0.96, 0.94, -0.38, -0.02, 0),
    box(0.14, 0.96, 0.94, 0.38, -0.02, 0),
  ]);

  lib.acao_t4_podium = mergeParts([
    box(0.94, 0.86, 0.94, 0, -0.07, 0),
    box(0.98, 0.14, 0.98, 0, 0.43, 0),
  ]);
  lib.acao_t4_podium_armor = (() => {
    const parts = [
      box(0.34, 0.56, 0.12, 0.18, -0.22, 0.46),
      box(0.24, 0.48, 0.12, -0.24, -0.26, 0.46),
    ];
    placeWallButtresses(parts, 0.46, [-0.30, 0.0, 0.30], 0.07, 0.82, 0.075, 0.02, -0.09);
    return mergeParts(parts);
  })();
  lib.acao_skybridge = mergeParts([
    box(0.28, 0.54, 1.0, 0, 0, 0),
    box(0.34, 0.16, 1.0, 0, -0.24, 0),
    box(0.34, 0.14, 1.0, 0, 0.24, 0),
  ]);

  lib.acao_t5_fortress = mergeParts([
    box(0.90, 0.88, 0.90, 0, -0.06, 0),
    box(0.96, 0.14, 0.96, 0, 0.43, 0),
  ]);
  lib.acao_t5_buttresses = (() => {
    const parts = [
      box(0.94, 0.16, 0.94, 0, -0.42, 0),
      box(0.26, 0.54, 0.12, 0, -0.23, 0.45),
    ];
    placeWallButtresses(parts, 0.44, [-0.34, -0.17, 0.0, 0.17, 0.34], 0.055, 0.84, 0.09, 0.02, -0.08);
    return mergeParts(parts);
  })();

  lib.acao_radar_dish = (() => {
    const parts = [
      cyl(0.22, 0.26, 0.16, 10, 0, -0.42, 0),
      cyl(0.08, 0.10, 0.24, 8, 0, -0.22, 0),
    ];
    const dishParts = [
      cyl(0.46, 0.12, 0.16, 14, 0, 0, 0),
      cyl(0.022, 0.04, 0.34, 6, 0, 0.17, 0),
      cyl(0.065, 0.065, 0.06, 8, 0, 0.33, 0),
    ];
    dishParts.forEach((p) => {
      p.rotateX(0.58);
      p.translate(0, 0.12, 0.02);
      parts.push(p);
    });
    return mergeParts(parts);
  })();

  lib.acao_comms_mast = mergeParts([
    box(0.36, 0.12, 0.36, 0, -0.44, 0),
    cyl(0.04, 0.08, 0.78, 4, -0.10, -0.05, -0.10),
    cyl(0.04, 0.08, 0.78, 4, 0.10, -0.05, -0.10),
    cyl(0.04, 0.08, 0.78, 4, -0.10, -0.05, 0.10),
    cyl(0.04, 0.08, 0.78, 4, 0.10, -0.05, 0.10),
    box(0.28, 0.05, 0.28, 0, -0.16, 0),
    box(0.24, 0.05, 0.24, 0, 0.10, 0),
    box(0.26, 0.06, 0.26, 0, 0.32, 0),
    cyl(0.02, 0.03, 0.34, 6, 0, 0.34, 0),
    box(0.38, 0.035, 0.04, 0, 0.42, 0),
  ]);

  lib.acao_whip_antennas = mergeParts([
    box(0.26, 0.18, 0.26, 0, -0.41, 0),
    cyl(0.02, 0.035, 0.92, 6, -0.06, 0.04, 0),
    cyl(0.016, 0.028, 0.64, 6, 0.08, -0.10, 0.05),
    box(0.22, 0.03, 0.03, -0.06, 0.32, 0),
  ]);

  lib.acao_heli_mini = mergeParts([
    box(0.05, 0.04, 0.56, -0.15, -0.46, 0.06),
    box(0.05, 0.04, 0.56, 0.15, -0.46, 0.06),
    box(0.04, 0.14, 0.04, -0.14, -0.38, 0.18),
    box(0.04, 0.14, 0.04, 0.14, -0.38, 0.18),
    box(0.04, 0.14, 0.04, -0.14, -0.38, -0.06),
    box(0.04, 0.14, 0.04, 0.14, -0.38, -0.06),
    box(0.30, 0.26, 0.48, 0, -0.22, 0.08),
    box(0.22, 0.16, 0.18, 0, -0.26, 0.36),
    box(0.08, 0.09, 0.44, 0, -0.20, -0.32),
    box(0.04, 0.22, 0.14, 0, -0.12, -0.50),
    cyl(0.03, 0.04, 0.18, 6, 0, -0.02, 0.06),
    box(0.94, 0.03, 0.07, 0, 0.08, 0.06),
    box(0.07, 0.03, 0.94, 0, 0.08, 0.06),
  ]);

  lib.acao_crates = mergeParts([
    box(0.42, 0.44, 0.42, -0.22, -0.28, 0.16),
    box(0.38, 0.36, 0.38, 0.22, -0.32, -0.14),
    box(0.30, 0.32, 0.30, -0.18, 0.10, 0.14),
  ]);

  lib.acao_slant_monolith = mergeParts([
    (() => {
      const b = makeSlantedBlock(0.86, 1.0, 0.86, 0.72);
      b.rotateY(-Math.PI / 2);
      return b;
    })(),
    box(0.14, 0.96, 0.92, -0.42, -0.02, 0),
    box(0.14, 0.96, 0.92, 0.42, -0.02, 0),
    box(0.92, 0.14, 0.16, 0, -0.43, 0.42),
  ]);

  lib.acao_pilotis_frame = mergeParts([
    box(0.94, 0.14, 0.94, 0, 0.43, 0),
    box(0.16, 0.86, 0.16, -0.38, -0.07, -0.38),
    box(0.16, 0.86, 0.16, 0.38, -0.07, -0.38),
    box(0.16, 0.86, 0.16, -0.38, -0.07, 0.38),
    box(0.16, 0.86, 0.16, 0.38, -0.07, 0.38),
    box(0.54, 0.62, 0.56, 0, -0.19, -0.10),
    (() => {
      const s1 = box(0.10, 0.78, 0.10);
      s1.rotateZ(0.55);
      s1.translate(-0.16, -0.08, 0.38);
      return s1;
    })(),
    (() => {
      const s2 = box(0.10, 0.78, 0.10);
      s2.rotateZ(-0.55);
      s2.translate(0.16, -0.08, 0.38);
      return s2;
    })(),
  ]);

  lib.acao_cantilever_slab = mergeParts([
    box(1.0, 0.34, 1.0, 0, 0.33, 0),
    box(1.04, 0.12, 1.04, 0, 0.12, 0),
    (() => {
      const st1 = box(0.16, 0.76, 0.22);
      st1.rotateX(-0.52);
      st1.translate(-0.32, -0.14, 0.14);
      return st1;
    })(),
    (() => {
      const st2 = box(0.16, 0.76, 0.22);
      st2.rotateX(-0.52);
      st2.translate(0.32, -0.14, 0.14);
      return st2;
    })(),
  ]);

  lib.acao_exoskeleton_x = (() => {
    const parts = [
      box(0.14, 1.0, 0.14, -0.45, 0, -0.45),
      box(0.14, 1.0, 0.14, 0.45, 0, -0.45),
      box(0.14, 1.0, 0.14, -0.45, 0, 0.45),
      box(0.14, 1.0, 0.14, 0.45, 0, 0.45),
      box(1.02, 0.10, 1.02, 0, 0.45, 0),
      box(1.02, 0.10, 1.02, 0, -0.45, 0),
    ];
    for (const zSign of [-0.46, 0.46]) {
      const b1 = box(0.10, 1.18, 0.08);
      b1.rotateZ(0.68);
      b1.translate(0, 0, zSign);
      parts.push(b1);
      const b2 = box(0.10, 1.18, 0.08);
      b2.rotateZ(-0.68);
      b2.translate(0, 0, zSign);
      parts.push(b2);
    }
    return mergeParts(parts);
  })();

  lib.acao_shed_hangar = mergeParts([
    box(0.22, 0.96, 0.94, -0.37, -0.02, 0),
    box(0.22, 0.96, 0.94, 0.37, -0.02, 0),
    box(0.96, 0.96, 0.34, 0, -0.02, -0.30),
    (() => {
      const roof = makeSlantedBlock(0.98, 0.34, 0.98, 0.35);
      roof.rotateY(-Math.PI / 2);
      roof.translate(0, 0.33, 0);
      return roof;
    })(),
    box(0.98, 0.14, 0.18, 0, 0.18, 0.42),
  ]);

  lib.acao_glow_slit = box(0.14, 1.0, 0.12, 0, 0, 0.47);

  lib.acao_arcology_buttress = (() => {
    const parts = [box(0.76, 0.92, 0.76, 0, -0.04, 0)];
    placeWallButtresses(parts, 0.36, [-0.22, 0.22], 0.14, 0.94, 0.18, 0.05, -0.03);
    return mergeParts(parts);
  })();
}

export function buildActionBuilding(ctx) {
  const { fp, rawH, wx, wz, lotW, rotY, pal, idx, arch, cityMaterials, placePart } = ctx;
  const tier = clamp(Math.round(fp), 1, 5);
  const h = shapeCityHeight(rawH);
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const metalMat = cityMaterials.metalMat || solidMat;
  const facadeMat = cityMaterials.facadeMaterials.acao || solidMat;
  const glowMat = cityMaterials.accentGlowMat;

  const variantId = arch?.id || `acao_${tier}a`;

  const padH = 0.14 + tier * 0.03;
  placeLocal("acao_base_pad", "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW * 1.02, padH, lotW * 1.02, 0, pal.podiumColor, idx);
  const deckY = GROUND_TOP_Y + padH;

  if (tier === 1) {
    const w = lotW * 0.90;

    if (variantId === "acao_1a") {
      const pilH = clamp(h * 0.36, 0.72, 1.85);
      const topH = Math.max(0.85, h - padH - pilH);
      placeLocal("acao_pilotis_frame", "solid", solidMat, 0, deckY + pilH / 2, -0.04 * w, w * 0.88, pilH, w * 0.88, 0, pal.podiumColor, idx);
      placeLocal("box", "facade_acao", facadeMat, 0, deckY + pilH + topH / 2, 0.06 * w, w * 0.94, topH, w * 0.94, 0, pal.bodyColor, idx);
      placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + pilH + topH * 0.20, 0.06 * w, w * 0.95, 0.15, w * 0.95, 0, pal.redAccentColor);
      placeLocal("acao_glow_slit", "glow", glowMat, 0, deckY + pilH + topH * 0.62, 0.06 * w, w * 0.72, topH * 0.22, w * 0.96, 0, pal.accentColor);
      placeLocal("acao_crates", "solid", solidMat, -0.20 * w, deckY + pilH + topH + 0.18, 0.14 * w, 0.38, 0.36, 0.38, 0.2, pal.crateColor);
      return padH + pilH + topH;
    }

    if (variantId === "acao_1b") {
      const bodyH = Math.max(1.5, h - padH);
      placeLocal("acao_slant_monolith", "facade_acao", facadeMat, 0, deckY + bodyH / 2, 0, w * 0.92, bodyH, w * 0.92, 0, pal.bodyColor, idx);
      placeLocal("acao_glow_slit", "glow", glowMat, 0, deckY + bodyH * 0.52, 0, w * 0.85, bodyH * 0.74, w * 0.94, 0, pal.redAccentColor);
      placeLocal("acao_whip_antennas", "metal", metalMat, -0.22 * w, deckY + bodyH + 0.36, -0.18 * w, 0.38, 0.78, 0.38, 0, pal.steelLightColor);
      return padH + bodyH + 0.5;
    }

    const legsH = clamp(h * 0.42, 0.80, 2.20);
    const blockH = Math.max(0.90, h - padH - legsH);
    placeLocal("acao_pilotis_frame", "solid", solidMat, 0, deckY + legsH / 2, 0, w * 0.84, legsH, w * 0.84, 0, pal.podiumColor, idx);
    placeLocal("acao_t1_body", "facade_acao", facadeMat, 0, deckY + legsH + blockH / 2, 0, w * 0.94, blockH, w * 0.94, 0, pal.bodyColor, idx);
    placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + legsH + blockH * 0.78, 0, w * 0.92, 0.16, w * 0.92, 0, pal.redAccentColor);
    placeLocal("acao_t1_roof", "solid", solidMat, 0, deckY + legsH + blockH + 0.16, 0, w * 0.96, 0.32, w * 0.96, 0, pal.crownColor, idx);
    placeLocal("beacon_bar", "glow", glowMat, 0, deckY + legsH + blockH + 0.34, 0, w * 0.76, 0.10, w * 0.76, 0, pal.accentColor);
    return padH + legsH + blockH + 0.4;
  }

  if (tier === 2) {
    const w = lotW * 0.94;

    if (variantId === "acao_2a") {
      const loH = clamp((h - padH) * 0.44, 2.0, 4.4);
      const canH = clamp((h - padH) * 0.18, 1.0, 1.8);
      const hiH = Math.max(2.2, h - padH - loH - canH);

      placeLocal("brutalist_ribbed", "facade_acao", facadeMat, 0, deckY + loH / 2, -0.08 * w, w * 0.82, loH, w * 0.80, 0, pal.podiumColor, idx);
      placeLocal("acao_cantilever_slab", "solid", solidMat, 0, deckY + loH + canH / 2, 0.08 * w, w * 0.96, canH, w * 0.94, 0, pal.bodyColor, idx);
      placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + loH + canH * 0.72, 0.08 * w, w * 0.94, 0.18, w * 0.92, 0, pal.redAccentColor);

      const hiY = deckY + loH + canH;
      placeLocal("acao_slant_monolith", "facade_acao", facadeMat, -0.10 * w, hiY + hiH / 2, -0.06 * w, w * 0.68, hiH, w * 0.68, 0, pal.bodyColor, idx);
      placeLocal("beacon_bar", "glow", glowMat, 0, deckY + loH + canH * 0.45, 0.08 * w, w * 0.96, 0.10, w * 0.94, 0, pal.accentColor);
      placeLocal("acao_comms_mast", "metal", metalMat, 0.24 * w, hiY + 0.95, 0.14 * w, 0.56, 1.90, 0.56, 0, pal.steelLightColor);
      return padH + loH + canH + hiH;
    }

    if (variantId === "acao_2b") {
      const hangH = clamp((h - padH) * 0.48, 2.6, 5.2);
      const upperH = Math.max(2.2, h - padH - hangH);

      placeLocal("acao_shed_hangar", "solid", solidMat, 0, deckY + hangH / 2, 0, w * 0.96, hangH, w * 0.96, 0, pal.podiumColor, idx);
      placeLocal("acao_stripe_band", "glow", glowMat, 0, deckY + hangH * 0.64, 0.08 * w, w * 0.94, 0.12, w * 0.80, 0, pal.accentColor);
      placeLocal("acao_crates", "solid", solidMat, 0, deckY + 0.26, 0.22 * w, 0.68, 0.52, 0.68, 0.25, pal.crateColor);

      placeLocal("acao_t2_bunker", "facade_acao", facadeMat, -0.12 * w, deckY + hangH + upperH / 2, -0.14 * w, w * 0.66, upperH, w * 0.62, 0, pal.bodyColor, idx);
      placeLocal("acao_stripe_band", "solid", solidMat, -0.12 * w, deckY + hangH + upperH * 0.78, -0.14 * w, w * 0.64, 0.18, w * 0.60, 0, pal.redAccentColor);
      placeLocal("acao_radar_dish", "metal", metalMat, 0.22 * w, deckY + hangH + 0.52, 0.18 * w, 0.76, 0.88, 0.76, 0.3, pal.steelLightColor);
      return padH + hangH + upperH;
    }

    const avail = Math.max(4.8, h - padH);
    const h1 = avail * 0.38;
    const h2 = avail * 0.34;
    const h3 = avail * 0.28;
    placeLocal("brutalist_ribbed", "facade_acao", facadeMat, 0, deckY + h1 / 2, 0, w * 0.96, h1, w * 0.96, 0, pal.podiumColor, idx);
    placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + h1 * 0.88, 0, w * 0.95, 0.16, w * 0.95, 0, pal.redAccentColor);

    const y2 = deckY + h1;
    placeLocal("acao_t1_body", "facade_acao", facadeMat, 0, y2 + h2 / 2, -0.06 * w, w * 0.76, h2, w * 0.76, 0, pal.bodyColor, idx);
    placeLocal("beacon_bar", "glow", glowMat, 0, y2 + h2 * 0.84, -0.06 * w, w * 0.78, 0.12, w * 0.78, 0, pal.accentColor);

    const y3 = y2 + h2;
    placeLocal("acao_slant_monolith", "facade_acao", facadeMat, 0, y3 + h3 / 2, -0.10 * w, w * 0.56, h3, w * 0.56, 0, pal.bodyColor, idx);
    placeLocal("acao_radar_dish", "metal", metalMat, 0, y3 + h3 + 0.42, -0.10 * w, 0.82, 0.84, 0.82, -0.4, pal.steelLightColor);
    return padH + avail;
  }

  if (tier === 3) {
    const w = lotW * 0.96;

    if (variantId === "acao_3a") {
      const baseH = clamp((h - padH) * 0.34, 2.8, 4.6);
      placeLocal("acao_t4_podium", "solid", solidMat, 0, deckY + baseH / 2, -0.06 * w, w * 0.94, baseH, w * 0.86, 0, pal.podiumColor, idx);
      placeLocal("acao_cantilever_slab", "solid", solidMat, 0, deckY + baseH + 0.55, 0.16 * w, w * 0.66, 1.10, w * 0.66, 0, pal.crownColor, idx);

      const deckTop = deckY + baseH + 1.10;
      placeLocal("beacon_bar", "glow", glowMat, 0, deckTop - 0.06, 0.16 * w, w * 0.68, 0.12, w * 0.68, 0, pal.accentColor);
      placeLocal("acao_helipad_mark", "metal", metalMat, 0, deckTop + 0.04, 0.18 * w, w * 0.52, 0.06, w * 0.52, 0, pal.steelLightColor);
      placeLocal("acao_heli_mini", "solid", solidMat, 0, deckTop + 0.38, 0.18 * w, w * 0.40, 0.62, w * 0.40, 0.4, pal.podiumColor);

      const twW = w * 0.44;
      const twH = Math.max(4.5, h - padH - baseH);
      placeLocal("acao_slant_monolith", "facade_acao", facadeMat, 0, deckY + baseH + twH / 2, -0.22 * w, twW, twH, twW, 0, pal.bodyColor, idx);
      placeLocal("acao_glow_slit", "glow", glowMat, 0, deckY + baseH + twH * 0.54, -0.22 * w, twW * 0.88, twH * 0.72, twW * 0.94, 0, pal.redAccentColor);
      placeLocal("acao_radar_dish", "metal", metalMat, 0, deckY + baseH + twH + 0.44, -0.22 * w, 0.88, 0.92, 0.88, 0.2, pal.steelLightColor);
      return padH + baseH + twH + 0.6;
    }

    const podH = clamp((h - padH) * 0.22, 1.8, 3.0);
    placeLocal("acao_t3_fort_walls", "solid", solidMat, 0, deckY + podH / 2, 0, w, podH, w, 0, pal.podiumColor, idx);

    const bladeW = w * 0.36;
    const bladeD = w * 0.66;
    const bladeH = Math.max(5.5, h - padH - podH);
    for (const sxSign of [-1, 1]) {
      const bx = sxSign * 0.28 * w;
      placeLocal("box", "facade_acao", facadeMat, bx, deckY + podH + bladeH / 2, 0, bladeW, bladeH, bladeD, 0, pal.bodyColor, idx);
      placeLocal("acao_exoskeleton_x", "solid", solidMat, bx, deckY + podH + bladeH / 2, 0, bladeW * 1.04, bladeH, bladeD * 1.02, 0, pal.podiumColor);
      placeLocal("acao_glow_slit", "glow", glowMat, bx, deckY + podH + bladeH * 0.54, 0, bladeW * 0.86, bladeH * 0.78, bladeD * 0.96, 0, pal.redAccentColor);
      placeLocal("acao_stripe_band", "solid", solidMat, bx, deckY + podH + bladeH * 0.88, 0, bladeW * 1.02, 0.20, bladeD * 1.02, 0, pal.accentColor);
    }

    placeLocal("acao_skybridge", "solid", solidMat, 0, deckY + podH + bladeH * 0.64, 0, w * 0.34, bladeH * 0.16, w * 0.42, Math.PI / 2, pal.podiumColor);
    placeLocal("acao_comms_mast", "metal", metalMat, 0.28 * w, deckY + podH + bladeH + 1.05, -0.10 * w, 0.66, 2.1, 0.66, 0, pal.steelLightColor);
    return padH + podH + bladeH + 1.2;
  }

  if (tier === 4) {
    const w = lotW * 0.96;

    if (variantId === "acao_4a") {
      const podH = clamp((h - padH) * 0.22, 2.6, 4.2);
      placeLocal("acao_t4_podium", "solid", solidMat, 0, deckY + podH / 2, 0, w, podH, w, 0, pal.podiumColor, idx);
      placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + podH * 0.86, 0, w * 0.96, 0.22, w * 0.96, 0, pal.redAccentColor);

      const baseTop = deckY + podH;
      const wingW = w * 0.34;
      const wingD = w * 0.72;
      const towerH = Math.max(8.0, h - padH - podH);
      for (const sxSign of [-1, 1]) {
        const wxPos = sxSign * 0.25 * w;
        placeLocal("brutalist_ribbed", "facade_acao", facadeMat, wxPos, baseTop + towerH / 2, -0.06 * w, wingW, towerH, wingD, 0, pal.bodyColor, idx);
        placeLocal("acao_exoskeleton_x", "solid", solidMat, wxPos, baseTop + towerH / 2, -0.06 * w, wingW * 1.04, towerH, wingD * 1.02, 0, pal.podiumColor);
        placeLocal("acao_stripe_band", "glow", glowMat, wxPos, baseTop + towerH * 0.88, -0.06 * w, wingW * 0.98, 0.22, wingD * 0.98, 0, pal.accentColor);
      }

      placeLocal("box", "glow", glowMat, 0, baseTop + towerH * 0.48, -0.06 * w, w * 0.14, towerH * 0.86, wingD * 0.72, 0, pal.redAccentColor);
      placeLocal("acao_cantilever_slab", "solid", solidMat, 0, baseTop + towerH * 0.84, 0.08 * w, w * 0.52, 0.85, w * 0.56, 0, pal.crownColor);
      placeLocal("acao_helipad_mark", "metal", metalMat, 0, baseTop + towerH * 0.84 + 0.46, 0.10 * w, w * 0.36, 0.06, w * 0.36, 0, pal.steelLightColor);
      placeLocal("acao_heli_mini", "solid", solidMat, 0, baseTop + towerH * 0.84 + 0.76, 0.10 * w, w * 0.28, 0.56, w * 0.28, 0.5, pal.podiumColor);
      placeLocal("acao_radar_dish", "metal", metalMat, -0.25 * w, baseTop + towerH + 0.55, -0.10 * w, 0.95, 1.05, 0.95, 0.4, pal.steelLightColor);
      return padH + podH + towerH + 0.8;
    }

    const avail = Math.max(10.0, h - padH);
    const p1 = avail * 0.36;
    const p2 = avail * 0.34;
    const p3 = avail * 0.30;

    placeLocal("acao_arcology_buttress", "facade_acao", facadeMat, 0, deckY + p1 / 2, 0, w * 0.96, p1, w * 0.96, 0, pal.podiumColor, idx);
    placeLocal("acao_shed_hangar", "solid", solidMat, 0, deckY + p1 * 0.48, 0.22 * w, w * 0.62, p1 * 0.82, w * 0.48, 0, pal.redAccentColor);
    placeLocal("beacon_bar", "glow", glowMat, 0, deckY + p1 * 0.94, 0, w * 0.84, 0.14, w * 0.84, 0, pal.accentColor);

    const y2 = deckY + p1;
    placeLocal("acao_slant_monolith", "facade_acao", facadeMat, 0, y2 + p2 / 2, -0.08 * w, w * 0.72, p2, w * 0.72, 0, pal.bodyColor, idx);
    placeLocal("acao_stripe_band", "solid", solidMat, 0, y2 + p2 * 0.82, -0.08 * w, w * 0.74, 0.22, w * 0.74, 0, pal.redAccentColor);

    const y3 = y2 + p2;
    placeLocal("brutalist_ribbed", "facade_acao", facadeMat, 0, y3 + p3 / 2, -0.14 * w, w * 0.44, p3, w * 0.44, 0, pal.bodyColor, idx);
    placeLocal("beacon_bar", "glow", glowMat, 0, y3 + p3 * 0.88, -0.14 * w, w * 0.46, 0.16, w * 0.46, 0, pal.accentColor);
    placeLocal("acao_comms_mast", "metal", metalMat, 0.12 * w, y3 + p3 + 1.15, -0.16 * w, 0.78, 2.35, 0.78, 0, pal.steelLightColor);
    placeLocal("acao_radar_dish", "metal", metalMat, -0.24 * w, y2 + p2 + 0.48, 0.10 * w, 0.84, 0.92, 0.84, -0.5, pal.steelLightColor);
    return padH + avail + 1.2;
  }

  const w = lotW * 0.97;

  if (variantId === "acao_5a") {
    const avail = Math.max(15.0, h - padH);
    const tier1H = avail * 0.34;
    const tier2H = avail * 0.34;
    const tier3H = avail * 0.32;

    placeLocal("acao_arcology_buttress", "facade_acao", facadeMat, 0, deckY + tier1H / 2, 0, w * 0.98, tier1H, w * 0.98, 0, pal.podiumColor, idx);
    placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + tier1H * 0.86, 0, w * 0.84, 0.28, w * 0.84, 0, pal.redAccentColor);
    placeLocal("beacon_bar", "glow", glowMat, 0, deckY + tier1H * 0.76, 0, w * 0.80, 0.14, w * 0.80, 0, pal.accentColor);

    const t1Top = deckY + tier1H;
    placeLocal("acao_cantilever_slab", "solid", solidMat, 0, t1Top + 0.55, 0.24 * w, w * 0.46, 1.10, w * 0.42, 0, pal.crownColor);
    placeLocal("acao_helipad_mark", "metal", metalMat, 0, t1Top + 1.14, 0.25 * w, w * 0.32, 0.06, w * 0.32, 0, pal.steelLightColor);
    placeLocal("acao_heli_mini", "solid", solidMat, 0, t1Top + 1.46, 0.25 * w, w * 0.24, 0.56, w * 0.24, 0.6, pal.podiumColor);
    placeLocal("acao_crates", "solid", solidMat, -0.32 * w, t1Top + 0.28, 0.22 * w, 0.78, 0.56, 0.78, 0.2, pal.crateColor);

    placeLocal("acao_arcology_buttress", "facade_acao", facadeMat, 0, t1Top + tier2H / 2, -0.06 * w, w * 0.68, tier2H, w * 0.68, 0, pal.bodyColor, idx);
    placeLocal("acao_glow_slit", "glow", glowMat, 0, t1Top + tier2H * 0.52, -0.06 * w, w * 0.58, tier2H * 0.76, w * 0.62, 0, pal.redAccentColor);

    const t2Top = t1Top + tier2H;
    placeLocal("brutalist_ribbed", "facade_acao", facadeMat, 0, t2Top + tier3H / 2, -0.10 * w, w * 0.42, tier3H, w * 0.42, 0, pal.bodyColor, idx);
    placeLocal("acao_vert_stripe", "solid", solidMat, 0, t2Top + tier3H * 0.50, -0.10 * w, w * 0.40, tier3H * 0.88, w * 0.40, 0, pal.redAccentColor);
    placeLocal("beacon_bar", "glow", glowMat, 0, t2Top + tier3H * 0.90, -0.10 * w, w * 0.44, 0.18, w * 0.44, 0, pal.accentColor);
    placeLocal("acao_t1_roof", "solid", solidMat, 0, t2Top + tier3H + 0.25, -0.10 * w, w * 0.44, 0.50, w * 0.44, 0, pal.crownColor, idx);
    placeLocal("acao_radar_dish", "metal", metalMat, 0, t2Top + tier3H + 1.15, -0.10 * w, 1.35, 1.45, 1.35, 0.3, pal.steelLightColor);
    return padH + avail + 1.3;
  }

  const fortH = clamp((h - padH) * 0.22, 3.2, 5.2);
  placeLocal("acao_t5_fortress", "solid", solidMat, 0, deckY + fortH / 2, 0, w, fortH, w, 0, pal.podiumColor, idx);
  placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + fortH * 0.86, 0, w * 0.94, 0.26, w * 0.94, 0, pal.redAccentColor);
  placeLocal("acao_stripe_band", "glow", glowMat, 0, deckY + fortH * 0.74, 0, w * 0.92, 0.12, w * 0.92, 0, pal.accentColor);

  const fortTop = deckY + fortH;
  const colW = w * 0.34;
  const colD = w * 0.64;
  const colH = Math.max(11.0, h - padH - fortH);
  for (const sxSign of [-1, 1]) {
    const cx = sxSign * 0.28 * w;
    placeLocal("acao_slant_monolith", "facade_acao", facadeMat, cx, fortTop + colH / 2, -0.06 * w, colW, colH, colD, 0, pal.bodyColor, idx);
    placeLocal("acao_exoskeleton_x", "solid", solidMat, cx, fortTop + colH / 2, -0.06 * w, colW * 1.03, colH, colD * 1.02, 0, pal.podiumColor);
    placeLocal("acao_glow_slit", "glow", glowMat, cx, fortTop + colH * 0.52, -0.06 * w, colW * 0.82, colH * 0.82, colD * 0.94, 0, pal.redAccentColor);
    placeLocal("beacon_bar", "glow", glowMat, cx, fortTop + colH * 0.92, -0.06 * w, colW * 0.98, 0.18, colD * 0.98, 0, pal.accentColor);
  }

  placeLocal("acao_skybridge", "solid", solidMat, 0, fortTop + colH * 0.42, -0.06 * w, w * 0.36, 1.15, w * 0.34, Math.PI / 2, pal.crownColor);
  placeLocal("acao_skybridge", "solid", solidMat, 0, fortTop + colH * 0.76, -0.06 * w, w * 0.36, 1.35, w * 0.44, Math.PI / 2, pal.crownColor);
  placeLocal("acao_helipad_mark", "metal", metalMat, 0, fortTop + colH * 0.76 + 0.72, -0.06 * w, w * 0.30, 0.06, w * 0.30, 0, pal.steelLightColor);
  placeLocal("acao_heli_mini", "solid", solidMat, 0, fortTop + colH * 0.76 + 1.04, -0.06 * w, w * 0.24, 0.58, w * 0.24, 0.4, pal.podiumColor);

  placeLocal("acao_comms_mast", "metal", metalMat, 0.28 * w, fortTop + colH + 1.35, -0.10 * w, 0.85, 2.75, 0.85, 0, pal.steelLightColor);
  placeLocal("acao_radar_dish", "metal", metalMat, -0.28 * w, fortTop + colH + 0.75, -0.10 * w, 1.15, 1.25, 1.15, -0.6, pal.steelLightColor);
  return padH + fortH + colH + 1.4;
}

export const ACTION_MODULE = {
  key: "acao",
  config: ACTION_CONFIG,
  generateFacade: generateActionFacade,
  buildGeometries: buildActionGeometries,
  buildBuilding: buildActionBuilding,
};
