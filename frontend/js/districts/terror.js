import {
  box,
  cyl,
  makePitchedRoof,
  mergeParts,
  placeWallButtresses,
} from "../core/primitives.js";
import { GROUND_TOP_Y, makeLocalPlacer, shapeCityHeight } from "../core/instancing.js";
import { clamp } from "../utils.js";

export const TERROR_VARIANTS = {
  1: [
    { id: "ter_1a", name: "Posto de Quarentena (1×1)" },
    { id: "ter_1b", name: "Motel Decadente (1×1)" },
    { id: "ter_1c", name: "Sobrado Entabuado (1×1)" },
  ],
  2: [
    { id: "ter_2a", name: "Clínica & Necrotério (2×2)" },
    { id: "ter_2b", name: "Cortiço em U c/ Caixa-d'Água (2×2)" },
    { id: "ter_2c", name: "Delegacia Sitiada (2×2)" },
  ],
  3: [
    { id: "ter_3a", name: "Hospital Distrital de Triagem (3×3)" },
    { id: "ter_3b", name: "Usina de Descontaminação (3×3)" },
  ],
  4: [
    { id: "ter_4a", name: "Sanatório Brookhaven em H (4×4)" },
    { id: "ter_4b", name: "Complexo Industrial Abandonado (4×4)" },
  ],
  5: [
    { id: "ter_5a", name: "Grande Hospital em Quarentena (5×5)" },
    { id: "ter_5b", name: "Centro Biohazard & Prefeitura Sitiada (5×5)" },
  ],
};

export const TERROR_CONFIG = {
  label: "Terror e Sobrevivência",
  uiColor: "#64748b",
  facadeStyle: "decayed_slit",
  allowTerraceFoliage: false,
  palette: {
    body: ["#85887b", "#7a7d72", "#826b62"],
    podium: "#434c43",
    crown: "#323b39",
    accent: "#8fe05a",
    biohazard: "#d4b038",
    redAccent: "#dc2626",
    rust: "#7c422c",
    eerie: "#e0862b",
    steelLight: "#8a918e",
    crate: "#7a6348",
    window: "#8fe05a",
    windowAlt: "#e0862b",
    glass: "#14191b",
  },
  materialBias: { rough: 0.90, metal: 0.16 },
  variantsByTier: TERROR_VARIANTS,
  archetypes: [
    ...TERROR_VARIANTS[1].map((v) => ({ ...v, minFp: 1, maxFp: 1 })),
    ...TERROR_VARIANTS[2].map((v) => ({ ...v, minFp: 2, maxFp: 2 })),
    ...TERROR_VARIANTS[3].map((v) => ({ ...v, minFp: 3, maxFp: 3 })),
    ...TERROR_VARIANTS[4].map((v) => ({ ...v, minFp: 4, maxFp: 4 })),
    ...TERROR_VARIANTS[5].map((v) => ({ ...v, minFp: 5, maxFp: 5 })),
  ],
};

export function generateTerrorFacade(palette, bp, rng, aCtx, eCtx, rCtx, size) {
  const det = bp?.dna_deterioracao ?? 0.3;
  const cols = 4;
  const rows = 5;
  const cw = size / cols;
  const rh = size / rows;

  aCtx.fillStyle = "#d4d2c6";
  aCtx.fillRect(0, 0, size, size);

  const courses = 10;
  const ch = size / courses;
  for (let row = 0; row < courses; row++) {
    const y = row * ch;
    const isBrickBand = row % 3 === 1;
    aCtx.fillStyle = isBrickBand ? "rgba(122, 90, 80, 0.24)" : "rgba(182, 180, 166, 0.22)";
    aCtx.fillRect(0, y, size, ch - 2);
    aCtx.fillStyle = "rgba(48, 52, 46, 0.18)";
    aCtx.fillRect(0, y + ch - 2, size, 2);
  }

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;

    aCtx.fillStyle = "rgba(230, 228, 214, 0.45)";
    aCtx.fillRect(0, y0, size, 5);
    aCtx.fillStyle = "rgba(40, 48, 38, 0.35)";
    aCtx.fillRect(0, y0 + 5, size, 4);

    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const padX = cw * 0.24;
      const padTop = rh * 0.20;
      const padBot = rh * 0.16;
      const wx = x0 + padX;
      const wy = y0 + padTop;
      const ww = cw - padX * 2;
      const wh = rh - padTop - padBot;

      for (let s = 0; s < 3; s++) {
        const sx = wx - 4 + rng() * (ww + 6);
        const sh = 14 + rng() * 34;
        aCtx.fillStyle = `rgba(42, 54, 40, ${0.18 + rng() * 0.14})`;
        aCtx.fillRect(sx, wy + wh + 5, 4 + rng() * 5, sh);
      }

      aCtx.fillStyle = "#e2dfd4";
      aCtx.fillRect(wx - 4, wy + wh, ww + 8, 5);
      aCtx.fillStyle = "#14191b";
      aCtx.fillRect(wx, wy, ww, wh);
      rCtx.fillStyle = "rgb(55,55,55)";
      rCtx.fillRect(wx, wy, ww, wh);

      const state = rng();
      if (state < 0.40) {
        aCtx.fillStyle = "#a68352";
        aCtx.strokeStyle = "#2b2218";
        aCtx.lineWidth = 2;
        const drawPlank = (px, py, pw, ph, ang) => {
          aCtx.save();
          aCtx.translate(px, py);
          aCtx.rotate(ang);
          aCtx.fillRect(-pw / 2, -ph / 2, pw, ph);
          aCtx.strokeRect(-pw / 2, -ph / 2, pw, ph);
          aCtx.restore();
        };
        drawPlank(wx + ww * 0.5, wy + wh * 0.34, ww + 10, 9, 0.16);
        drawPlank(wx + ww * 0.5, wy + wh * 0.70, ww + 10, 9, -0.18);
        rCtx.fillStyle = "rgb(235,235,235)";
        rCtx.fillRect(wx, wy, ww, wh);
      } else if (state < 0.80) {
        aCtx.strokeStyle = "rgba(180, 198, 204, 0.36)";
        aCtx.lineWidth = 1.5;
        aCtx.beginPath();
        aCtx.moveTo(wx + 2, wy + 2);
        aCtx.lineTo(wx + ww * 0.55, wy + wh * 0.48);
        aCtx.lineTo(wx + ww - 3, wy + wh * 0.30);
        aCtx.moveTo(wx + ww * 0.55, wy + wh * 0.48);
        aCtx.lineTo(wx + ww * 0.35, wy + wh - 2);
        aCtx.stroke();
      } else {
        const isGreen = rng() < clamp(0.68 - det * 0.1, 0.45, 0.80);
        const glowCol = isGreen ? (palette.window || "#8fe05a") : (palette.windowAlt || "#e0862b");
        aCtx.fillStyle = isGreen ? "#263d28" : "#3b2c1a";
        aCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        eCtx.fillStyle = glowCol;
        eCtx.globalAlpha = 0.78 + rng() * 0.22;
        eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        eCtx.globalAlpha = 1;
        eCtx.fillStyle = "#000000";
        eCtx.fillRect(wx, wy + wh * 0.48 - 1.5, ww, 3);
      }
    }
  }
}

export function buildTerrorGeometries(lib) {
  lib.ter_cracked_pad = mergeParts([
    box(1.0, 0.56, 1.0, 0, -0.22, 0),
    box(0.93, 0.44, 0.93, 0, 0.28, 0),
    box(0.32, 0.30, 0.14, -0.12, -0.35, 0.47),
  ]);

  lib.ter_fire_escape = mergeParts([
    (() => {
      const a = box(0.56, 0.06, 0.24);
      a.rotateZ(-0.08);
      a.translate(0.02, -0.26, 0.54);
      return a;
    })(),
    box(0.18, 0.04, 0.56, 0.52, -0.20, 0.04),
    box(0.18, 0.04, 0.56, 0.52, 0.08, 0.04),
    box(0.18, 0.04, 0.56, 0.52, 0.34, 0.04),
    box(0.03, 0.72, 0.03, 0.59, 0.08, -0.22),
    box(0.03, 0.72, 0.03, 0.59, 0.08, 0.30),
    (() => {
      const l1 = box(0.06, 0.38, 0.04);
      l1.rotateX(0.55);
      l1.translate(0.54, -0.06, 0.04);
      return l1;
    })(),
    (() => {
      const l2 = box(0.06, 0.38, 0.04);
      l2.rotateX(-0.55);
      l2.translate(0.54, 0.21, 0.04);
      return l2;
    })(),
  ]);

  lib.ter_stilted_watertank = mergeParts([
    box(0.05, 0.44, 0.05, -0.18, -0.28, -0.18),
    box(0.05, 0.44, 0.05, 0.18, -0.28, -0.18),
    box(0.05, 0.44, 0.05, -0.18, -0.28, 0.18),
    box(0.05, 0.44, 0.05, 0.18, -0.28, 0.18),
    box(0.42, 0.04, 0.04, 0, -0.26, 0.18),
    box(0.42, 0.04, 0.04, 0, -0.26, -0.18),
    box(0.48, 0.06, 0.48, 0, -0.05, 0),
    cyl(0.26, 0.26, 0.36, 10, 0, 0.15, 0),
    cyl(0.02, 0.30, 0.17, 10, 0, 0.415, 0),
  ]);

  lib.ter_silo_pair = mergeParts([
    cyl(0.23, 0.24, 1.0, 12, -0.24, 0, -0.04),
    cyl(0.22, 0.23, 0.92, 12, 0.24, -0.04, 0.04),
    box(0.26, 0.56, 0.24, 0, -0.22, 0.28),
  ]);

  lib.ter_silo_catwalk = mergeParts([
    cyl(0.255, 0.255, 0.04, 12, -0.24, -0.18, -0.04),
    cyl(0.255, 0.255, 0.04, 12, -0.24, 0.22, -0.04),
    cyl(0.245, 0.245, 0.04, 12, 0.24, -0.14, 0.04),
    cyl(0.245, 0.245, 0.04, 12, 0.24, 0.20, 0.04),
    box(0.58, 0.09, 0.16, 0, 0.36, 0),
    box(0.58, 0.04, 0.20, 0, 0.43, 0),
    cyl(0.04, 0.04, 0.86, 6, -0.24, -0.04, 0.22),
    cyl(0.11, 0.16, 0.14, 10, -0.24, 0.43, -0.04),
    cyl(0.10, 0.15, 0.12, 10, 0.24, 0.39, 0.04),
  ]);

  lib.ter_plant_hall = mergeParts([
    box(0.92, 0.72, 0.88, 0, -0.14, 0),
    (() => {
      const r = makePitchedRoof(0.96, 0.22, 0.90);
      r.translate(0, 0.31, 0);
      return r;
    })(),
    box(0.42, 0.22, 0.72, 0, 0.39, 0),
  ]);

  lib.ter_tall_smokestack = mergeParts([
    box(0.36, 0.16, 0.36, 0, -0.42, 0),
    cyl(0.09, 0.16, 0.80, 10, 0, 0.05, 0),
    cyl(0.135, 0.135, 0.03, 10, 0, -0.05, 0),
    cyl(0.115, 0.115, 0.03, 10, 0, 0.20, 0),
    cyl(0.115, 0.095, 0.08, 10, 0, 0.46, 0),
  ]);

  lib.ter_perimeter_fence = (() => {
    const parts = [
      box(0.96, 0.36, 0.10, 0, -0.32, -0.45),
      box(0.10, 0.36, 0.96, -0.45, -0.32, 0),
      box(0.10, 0.36, 0.96, 0.45, -0.32, 0),
      box(0.30, 0.36, 0.10, -0.33, -0.32, 0.45),
      box(0.30, 0.36, 0.10, 0.33, -0.32, 0.45),
      box(0.14, 0.96, 0.14, -0.17, -0.02, 0.45),
      box(0.14, 0.96, 0.14, 0.17, -0.02, 0.45),
      box(0.44, 0.14, 0.12, 0, 0.43, 0.45),
    ];
    for (const off of [-0.44, -0.22, 0, 0.22, 0.44]) {
      parts.push(box(0.10, 0.88, 0.10, off, -0.06, -0.45));
      parts.push(box(0.10, 0.88, 0.10, -0.45, -0.06, off));
      parts.push(box(0.10, 0.88, 0.10, 0.45, -0.06, off));
    }
    return mergeParts(parts);
  })();

  lib.ter_hazard_barrels = mergeParts([
    cyl(0.13, 0.13, 0.64, 8, -0.22, -0.18, 0.12),
    cyl(0.13, 0.13, 0.64, 8, 0.06, -0.18, 0.18),
    cyl(0.13, 0.13, 0.64, 8, -0.08, -0.18, -0.14),
    box(0.36, 0.44, 0.22, 0.24, -0.28, -0.12),
  ]);

  lib.ter_asylum_mansard = mergeParts([
    box(1.04, 0.12, 1.04, 0, -0.44, 0),
    cyl(0.50, 0.72, 0.56, 4, 0, -0.10, 0, Math.PI / 4),
    box(0.68, 0.10, 0.68, 0, 0.22, 0),
    box(0.20, 0.30, 0.24, 0, -0.14, 0.40),
    box(0.20, 0.30, 0.24, 0, -0.14, -0.40),
    box(0.64, 0.20, 0.04, 0, 0.37, 0.31),
    box(0.64, 0.20, 0.04, 0, 0.37, -0.31),
  ]);

  lib.ter_belfry_spire = mergeParts([
    box(0.76, 0.36, 0.76, 0, -0.32, 0),
    box(0.86, 0.08, 0.86, 0, -0.12, 0),
    cyl(0.015, 0.44, 0.60, 4, 0, 0.20, 0, Math.PI / 4),
  ]);

  lib.ter_quarantine_wall = (() => {
    const parts = [
      box(0.92, 0.84, 0.92, 0, -0.08, 0),
      box(0.98, 0.16, 0.98, 0, 0.42, 0),
      box(0.22, 1.0, 0.22, -0.39, 0, -0.39),
      box(0.22, 1.0, 0.22, 0.39, 0, -0.39),
      box(0.22, 1.0, 0.22, -0.39, 0, 0.39),
      box(0.22, 1.0, 0.22, 0.39, 0, 0.39),
      box(0.32, 0.62, 0.16, 0, -0.19, 0.46),
    ];
    placeWallButtresses(parts, 0.45, [-0.22, 0.22], 0.08, 0.82, 0.10, 0.03, -0.09);
    return mergeParts(parts);
  })();

  lib.ter_lattice_tower = mergeParts([
    box(0.50, 0.14, 0.50, 0, -0.43, 0),
    cyl(0.06, 0.095, 0.82, 4, -0.14, -0.02, -0.14),
    cyl(0.06, 0.095, 0.82, 4, 0.14, -0.02, -0.14),
    cyl(0.06, 0.095, 0.82, 4, -0.14, -0.02, 0.14),
    cyl(0.06, 0.095, 0.82, 4, 0.14, -0.02, 0.14),
    box(0.38, 0.08, 0.38, 0, -0.18, 0),
    box(0.34, 0.08, 0.34, 0, 0.08, 0),
    box(0.30, 0.10, 0.30, 0, 0.34, 0),
    cyl(0.11, 0.06, 0.18, 6, 0, 0.43, 0.13),
    cyl(0.11, 0.06, 0.18, 6, 0, 0.43, -0.13),
  ]);

  lib.ter_quarantine_tarp = mergeParts([
    (() => {
      const wedge = makePitchedRoof(0.84, 0.54, 0.54);
      wedge.translate(0, -0.06, 0.14);
      return wedge;
    })(),
    box(0.14, 0.28, 0.14, -0.34, -0.36, 0.36),
    box(0.14, 0.28, 0.14, 0.34, -0.36, 0.36),
    box(0.36, 0.24, 0.20, -0.24, -0.38, -0.26),
    box(0.36, 0.24, 0.20, 0.24, -0.38, -0.26),
  ]);

  lib.ter_motel_awning = mergeParts([
    box(0.96, 0.14, 0.36, 0, -0.18, 0.32),
    box(0.14, 0.32, 0.14, -0.38, -0.34, 0.40),
    box(0.14, 0.32, 0.14, 0.38, -0.34, 0.40),
    box(0.16, 0.96, 0.16, 0.42, 0, 0.40),
    box(0.34, 0.24, 0.30, -0.22, 0.36, -0.16),
    box(0.30, 0.20, 0.26, 0.20, 0.34, -0.18),
  ]);

  lib.ter_broken_gable = mergeParts([
    makePitchedRoof(1.06, 0.88, 0.56).translate(0, -0.06, -0.22),
    makePitchedRoof(1.06, 0.72, 0.36).translate(0, -0.14, 0.30),
    box(0.96, 0.22, 0.16, 0, -0.39, 0.44),
    box(0.26, 0.62, 0.26, -0.28, 0.16, -0.16),
  ]);

  lib.ter_u_tenement = mergeParts([
    box(0.94, 1.0, 0.38, 0, 0, -0.28),
    box(0.34, 1.0, 0.94, -0.30, 0, 0),
    box(0.34, 1.0, 0.94, 0.30, 0, 0),
    box(0.38, 0.10, 0.16, 0, -0.12, -0.04),
    box(0.38, 0.10, 0.16, 0, 0.26, -0.04),
  ]);

  lib.ter_clinic_portico = mergeParts([
    box(0.76, 0.16, 0.46, 0, 0.04, 0.26),
    box(0.16, 0.52, 0.16, -0.30, -0.24, 0.42),
    box(0.16, 0.52, 0.16, 0.30, -0.24, 0.42),
    box(0.68, 0.26, 0.34, -0.06, 0.37, -0.18),
    cyl(0.15, 0.15, 0.28, 8, 0.26, 0.36, -0.18),
  ]);

  lib.ter_h_sanatorium = mergeParts([
    box(0.32, 1.0, 0.94, -0.31, 0, 0),
    box(0.32, 1.0, 0.94, 0.31, 0, 0),
    box(0.48, 0.88, 0.38, 0, -0.06, -0.04),
  ]);

  lib.ter_hospital_t = mergeParts([
    box(0.94, 0.92, 0.44, 0, -0.04, 0.18),
    box(0.46, 1.0, 0.92, -0.04, 0, -0.04),
    box(0.28, 1.0, 0.28, 0.24, 0, -0.24),
  ]);

  lib.ter_thick_radio_mast = mergeParts([
    box(0.48, 0.18, 0.48, 0, -0.41, 0),
    cyl(0.10, 0.16, 0.84, 6, 0, 0.02, 0),
    box(0.56, 0.10, 0.10, 0, 0.10, 0),
    box(0.44, 0.10, 0.10, 0, 0.28, 0),
    box(0.10, 0.10, 0.44, 0, 0.28, 0),
  ]);

  lib.ter_heavy_bridge = mergeParts([
    box(1.0, 0.56, 0.46, 0, 0.12, 0),
    box(1.04, 0.14, 0.54, 0, 0.43, 0),
    box(1.04, 0.16, 0.54, 0, -0.18, 0),
  ]);
}

export function buildTerrorBuilding(ctx) {
  const { fp, rawH, wx, wz, lotW, rotY, pal, idx, arch, cityMaterials, placePart } = ctx;
  const tier = clamp(Math.round(fp), 1, 5);
  const h = shapeCityHeight(rawH);
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const metalMat = cityMaterials.metalMat || solidMat;
  const facadeMat = cityMaterials.facadeMaterials.terror_sobrevivencia || solidMat;
  const glowMat = cityMaterials.accentGlowMat;

  const variantId = arch?.id || `ter_${tier}a`;
  const bioCol = pal.biohazardColor || pal.crateColor;

  const padH = 0.14 + tier * 0.03;
  placeLocal("ter_cracked_pad", "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW * 1.02, padH, lotW * 1.02, 0, pal.podiumColor, idx);
  const deckY = GROUND_TOP_Y + padH;

  if (tier === 1) {
    const w = lotW * 0.88;

    if (variantId === "ter_1a") {
      const bodyH = Math.max(1.4, h - padH - 0.35);
      placeLocal("box", "facade_terror_sobrevivencia", facadeMat, 0, deckY + bodyH / 2, -0.06 * w, w * 0.86, bodyH, w * 0.78, 0, pal.bodyColor, idx);
      placeLocal("ter_quarantine_tarp", "solid", solidMat, 0, deckY + 0.42, 0.24 * w, w * 0.84, 0.84, w * 0.56, 0, bioCol);
      placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + bodyH * 0.84, -0.06 * w, w * 0.84, 0.14, w * 0.76, 0, bioCol);
      placeLocal("cornice_slab", "solid", solidMat, 0, deckY + bodyH + 0.08, -0.06 * w, w * 0.88, 0.16, w * 0.80, 0, pal.crownColor, idx);
      placeLocal("box", "glow", glowMat, 0.20 * w, deckY + bodyH + 0.24, -0.06 * w, 0.13, 0.16, 0.13, 0, pal.redAccentColor);
      return padH + bodyH + 0.35;
    }

    if (variantId === "ter_1b") {
      const bodyH = Math.max(1.5, h - padH - 0.25);
      placeLocal("box", "facade_terror_sobrevivencia", facadeMat, -0.04 * w, deckY + bodyH / 2, -0.04 * w, w * 0.84, bodyH, w * 0.82, 0, pal.bodyColor, idx);
      placeLocal("ter_motel_awning", "solid", solidMat, -0.02 * w, deckY + bodyH * 0.52, 0.02 * w, w * 0.88, bodyH * 0.92, w * 0.88, 0, pal.rustColor);
      placeLocal("ter_fire_escape", "metal", metalMat, -0.04 * w, deckY + bodyH / 2, -0.04 * w, w * 0.84, bodyH, w * 0.82, 0, pal.steelLightColor);
      placeLocal("box", "glow", glowMat, 0.38 * w, deckY + bodyH * 0.56, 0.42 * w, 0.14, bodyH * 0.55, 0.16, 0.08, pal.eerieColor);
      return padH + bodyH + 0.25;
    }

    const roofH = clamp(h * 0.25, 0.72, 1.30);
    const bodyH = Math.max(1.5, h - padH - roofH);
    placeLocal("box", "facade_terror_sobrevivencia", facadeMat, 0, deckY + bodyH / 2, 0, w * 0.88, bodyH, w * 0.86, 0, pal.bodyColor, idx);
    placeLocal("ter_broken_gable", "solid", solidMat, 0, deckY + bodyH + roofH / 2, 0, w * 0.92, roofH, w * 0.90, 0, pal.crownColor, idx);
    placeLocal("box", "glow", glowMat, 0, deckY + 0.44, 0.46 * w, 0.14, 0.16, 0.12, 0, pal.accentColor);
    return padH + bodyH + roofH;
  }

  if (tier === 2) {
    const w = lotW * 0.93;

    if (variantId === "ter_2a") {
      const bodyH = Math.max(4.4, h - padH - 0.65);
      placeLocal("box", "facade_terror_sobrevivencia", facadeMat, 0, deckY + bodyH / 2, -0.06 * w, w * 0.92, bodyH, w * 0.82, 0, pal.bodyColor, idx);
      placeLocal("ter_clinic_portico", "solid", solidMat, 0, deckY + bodyH * 0.52, 0.06 * w, w * 0.94, bodyH * 0.96, w * 0.90, 0, pal.podiumColor);
      placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + bodyH * 0.86, -0.06 * w, w * 0.90, 0.20, w * 0.80, 0, bioCol);
      placeLocal("sawtooth_roof", "solid", solidMat, 0, deckY + bodyH + 0.30, -0.06 * w, w * 0.94, 0.60, w * 0.84, 0, pal.crownColor, idx);
      placeLocal("box", "glow", glowMat, 0, deckY + bodyH * 0.58, 0.36 * w, 0.58, 0.20, 0.14, 0, pal.accentColor);
      placeLocal("box", "glow", glowMat, 0.26 * w, deckY + bodyH + 0.68, -0.16 * w, 0.14, 0.18, 0.14, 0, pal.redAccentColor);
      return padH + bodyH + 0.7;
    }

    if (variantId === "ter_2b") {
      const tankH = clamp(w * 0.42, 0.78, 1.15);
      const bodyH = Math.max(4.5, h - padH - tankH);
      placeLocal("ter_u_tenement", "facade_terror_sobrevivencia", facadeMat, 0, deckY + bodyH / 2, 0, w * 0.96, bodyH, w * 0.96, 0, pal.bodyColor, idx);
      placeLocal("ter_fire_escape", "metal", metalMat, 0.04 * w, deckY + bodyH / 2, 0, w * 0.92, bodyH * 0.94, w * 0.88, 0, pal.rustColor);
      placeLocal("cornice_slab", "solid", solidMat, 0, deckY + bodyH + 0.10, 0, w * 0.96, 0.20, w * 0.96, 0, pal.crownColor);

      placeLocal("ter_stilted_watertank", "solid", solidMat, -0.22 * w, deckY + bodyH + 0.20 + tankH / 2, -0.20 * w, w * 0.48, tankH, w * 0.48, 0.25, pal.rustColor);
      placeLocal("box", "glow", glowMat, 0, deckY + 0.52, -0.02 * w, 0.18, 0.20, 0.18, 0, pal.eerieColor);
      return padH + bodyH + tankH + 0.25;
    }

    const blockH = Math.max(4.4, h - padH - 0.55);
    placeLocal("box", "facade_terror_sobrevivencia", facadeMat, 0, deckY + blockH / 2, -0.08 * w, w * 0.94, blockH, w * 0.78, 0, pal.bodyColor, idx);
    placeLocal("ter_quarantine_tarp", "solid", solidMat, 0, deckY + 0.55, 0.26 * w, w * 0.92, 1.10, w * 0.52, 0, bioCol);
    placeLocal("ter_hazard_barrels", "solid", solidMat, -0.28 * w, deckY + 0.24, 0.34 * w, 0.48, 0.44, 0.48, 0.4, pal.rustColor);
    placeLocal("ter_broken_gable", "solid", solidMat, 0, deckY + blockH + 0.42, -0.08 * w, w * 0.96, 0.84, w * 0.80, 0, pal.crownColor, idx);
    placeLocal("beacon_bar", "glow", glowMat, 0, deckY + blockH * 0.90, -0.08 * w, w * 0.92, 0.14, w * 0.76, 0, pal.redAccentColor);
    return padH + blockH + 0.85;
  }

  if (tier === 3) {
    const w = lotW * 0.95;

    if (variantId === "ter_3a") {
      const bodyH = Math.max(7.2, h - padH - 1.85);
      const manH = clamp(h * 0.12, 1.15, 1.85);
      placeLocal("ter_hospital_t", "facade_terror_sobrevivencia", facadeMat, 0, deckY + bodyH / 2, -0.04 * w, w * 0.94, bodyH, w * 0.88, 0, pal.bodyColor, idx);
      placeLocal("ter_asylum_mansard", "solid", solidMat, -0.04 * w, deckY + bodyH + manH / 2, -0.04 * w, w * 0.48, manH, w * 0.90, 0, pal.crownColor, idx);
      placeLocal("ter_quarantine_tarp", "solid", solidMat, 0, deckY + 0.65, 0.36 * w, w * 0.62, 1.30, w * 0.34, 0, bioCol);
      placeLocal("acao_stripe_band", "glow", glowMat, 0, deckY + bodyH * 0.84, -0.04 * w, w * 0.46, 0.16, w * 0.86, 0, pal.accentColor);
      placeLocal("ter_thick_radio_mast", "metal", metalMat, 0.24 * w, deckY + bodyH + 0.95, -0.24 * w, 0.68, 1.95, 0.68, 0, pal.rustColor);
      placeLocal("box", "glow", glowMat, 0.24 * w, deckY + bodyH + 1.98, -0.24 * w, 0.18, 0.22, 0.18, 0, pal.redAccentColor);
      return padH + bodyH + manH + 0.8;
    }

    const fenceH = 0.92;
    placeLocal("ter_perimeter_fence", "metal", metalMat, 0, deckY + fenceH / 2, 0, w * 0.96, fenceH, w * 0.96, 0, pal.podiumColor);

    const hallH = Math.max(4.4, (h - padH) * 0.48);
    placeLocal("ter_plant_hall", "facade_terror_sobrevivencia", facadeMat, -0.10 * w, deckY + hallH / 2, -0.10 * w, w * 0.66, hallH, w * 0.56, 0, pal.bodyColor, idx);
    placeLocal("acao_stripe_band", "solid", solidMat, -0.10 * w, deckY + hallH * 0.72, -0.10 * w, w * 0.65, 0.22, w * 0.55, 0, bioCol);

    const stack1H = Math.max(7.8, h - padH);
    const stack2H = stack1H * 0.78;
    placeLocal("ter_tall_smokestack", "solid", solidMat, 0.28 * w, deckY + stack1H / 2, -0.24 * w, w * 0.34, stack1H, w * 0.34, 0, pal.rustColor, idx);
    placeLocal("ter_tall_smokestack", "solid", solidMat, 0.08 * w, deckY + stack2H / 2, -0.30 * w, w * 0.30, stack2H, w * 0.30, 0, pal.crownColor, idx);
    placeLocal("box", "glow", glowMat, 0.28 * w, deckY + stack1H * 0.94, -0.20 * w, 0.16, 0.18, 0.16, 0, pal.redAccentColor);

    placeLocal("ter_hazard_barrels", "solid", solidMat, -0.20 * w, deckY + 0.28, 0.24 * w, 0.66, 0.54, 0.66, 0.3, bioCol);
    placeLocal("box", "glow", glowMat, 0.17 * w, deckY + fenceH + 0.10, 0.45 * w, 0.14, 0.14, 0.14, 0, pal.accentColor);
    return padH + stack1H;
  }

  if (tier === 4) {
    const w = lotW * 0.96;

    if (variantId === "ter_4a") {
      const fenceH = 0.96;
      placeLocal("ter_perimeter_fence", "metal", metalMat, 0, deckY + fenceH / 2, 0, w * 0.96, fenceH, w * 0.96, 0, pal.crownColor);

      const mainH = Math.max(8.8, (h - padH) * 0.64);
      const manH = clamp(h * 0.10, 1.25, 2.0);
      placeLocal("ter_h_sanatorium", "facade_terror_sobrevivencia", facadeMat, 0, deckY + mainH / 2, 0, w * 0.92, mainH, w * 0.88, 0, pal.bodyColor, idx);

      for (const sxSign of [-1, 1]) {
        placeLocal("ter_asylum_mansard", "solid", solidMat, sxSign * 0.29 * w, deckY + mainH + manH / 2, 0, w * 0.32, manH, w * 0.88, 0, pal.crownColor, idx);
      }

      const belW = w * 0.26;
      const belH = Math.max(3.6, h - padH - mainH * 0.88);
      const belY = deckY + mainH * 0.88;
      placeLocal("ter_belfry_spire", "solid", solidMat, 0, belY + belH / 2, -0.04 * w, belW, belH, belW, 0, pal.crownColor, idx);
      placeLocal("rpg_rose_window", "glow", glowMat, 0, belY + belH * 0.24, -0.04 * w + belW * 0.38, belW * 0.44, belW * 0.44, 0.08, 0, pal.accentColor);
      placeLocal("ter_quarantine_tarp", "solid", solidMat, 0, deckY + 0.65, 0.24 * w, w * 0.40, 1.30, w * 0.30, 0, bioCol);
      return belY + belH - GROUND_TOP_Y;
    }

    const fenceH = 0.96;
    placeLocal("ter_perimeter_fence", "metal", metalMat, 0, deckY + fenceH / 2, 0, w * 0.96, fenceH, w * 0.96, 0, pal.podiumColor);

    const plantH = Math.max(6.2, (h - padH) * 0.48);
    placeLocal("ter_plant_hall", "facade_terror_sobrevivencia", facadeMat, 0.16 * w, deckY + plantH / 2, 0.04 * w, w * 0.56, plantH, w * 0.72, 0, pal.bodyColor, idx);
    placeLocal("acao_stripe_band", "solid", solidMat, 0.16 * w, deckY + plantH * 0.74, 0.04 * w, w * 0.55, 0.24, w * 0.71, 0, bioCol);

    const siloW = w * 0.36;
    const siloH = Math.max(8.4, (h - padH) * 0.66);
    placeLocal("ter_silo_pair", "facade_terror_sobrevivencia", facadeMat, -0.25 * w, deckY + siloH / 2, -0.04 * w, siloW, siloH, siloW, 0, pal.bodyColor, idx);
    placeLocal("ter_silo_catwalk", "metal", metalMat, -0.25 * w, deckY + siloH / 2, -0.04 * w, siloW, siloH, siloW, 0, pal.rustColor);

    const stackH = Math.max(11.0, h - padH);
    placeLocal("ter_tall_smokestack", "solid", solidMat, -0.28 * w, deckY + stackH / 2, -0.32 * w, w * 0.26, stackH, w * 0.26, 0, pal.rustColor, idx);
    placeLocal("ter_tall_smokestack", "solid", solidMat, 0.02 * w, (deckY + stackH * 0.84) / 2, -0.32 * w, w * 0.24, stackH * 0.84, w * 0.24, 0, pal.crownColor, idx);
    placeLocal("box", "glow", glowMat, -0.28 * w, deckY + stackH * 0.95, -0.28 * w, 0.18, 0.22, 0.18, 0, pal.redAccentColor);
    placeLocal("beacon_bar", "glow", glowMat, 0.16 * w, deckY + plantH * 0.62, 0.04 * w, w * 0.56, 0.14, w * 0.72, 0, pal.eerieColor);
    return padH + stackH;
  }

  const w = lotW * 0.97;

  if (variantId === "ter_5a") {
    const wallH = clamp((h - padH) * 0.18, 2.8, 4.4);
    placeLocal("ter_quarantine_wall", "solid", solidMat, 0, deckY + wallH / 2, 0, w, wallH, w, 0, pal.podiumColor, idx);
    placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + wallH * 0.80, 0, w * 0.92, 0.24, w * 0.92, 0, bioCol);
    const fTop = deckY + wallH;

    const mainW = w * 0.46;
    const mainH = Math.max(13.5, h - padH - wallH - 2.2);
    const manH = clamp(h * 0.08, 1.4, 2.2);
    placeLocal("ter_hospital_t", "facade_terror_sobrevivencia", facadeMat, 0, fTop + mainH / 2, -0.12 * w, mainW, mainH, mainW, 0, pal.bodyColor, idx);
    placeLocal("beacon_bar", "glow", glowMat, 0, fTop + mainH * 0.88, -0.12 * w, mainW * 0.98, 0.18, mainW * 0.98, 0, pal.accentColor);
    placeLocal("ter_asylum_mansard", "solid", solidMat, 0, fTop + mainH + manH / 2, -0.12 * w, mainW * 0.98, manH, mainW * 0.98, 0, pal.crownColor, idx);
    placeLocal("ter_thick_radio_mast", "metal", metalMat, 0.12 * w, fTop + mainH + manH + 1.05, -0.16 * w, 0.88, 2.2, 0.88, 0, pal.rustColor);
    placeLocal("box", "glow", glowMat, 0.12 * w, fTop + mainH + manH + 2.20, -0.16 * w, 0.22, 0.26, 0.22, 0, pal.redAccentColor);

    const wingH = mainH * 0.54;
    for (const sxSign of [-1, 1]) {
      placeLocal("box", "facade_terror_sobrevivencia", facadeMat, sxSign * 0.31 * w, fTop + wingH / 2, -0.02 * w, w * 0.26, wingH, w * 0.56, 0, pal.bodyColor, idx);
      placeLocal("sawtooth_roof", "solid", solidMat, sxSign * 0.31 * w, fTop + wingH + 0.42, -0.02 * w, w * 0.27, 0.84, w * 0.57, 0, pal.crownColor);
    }

    placeLocal("cornice_slab", "solid", solidMat, 0, fTop + 0.16, 0.24 * w, w * 0.38, 0.32, w * 0.34, 0, pal.crownColor);
    placeLocal("acao_helipad_mark", "metal", metalMat, 0, fTop + 0.35, 0.24 * w, w * 0.30, 0.06, w * 0.30, 0, pal.steelLightColor);
    placeLocal("beacon_bar", "glow", glowMat, 0, fTop + 0.24, 0.24 * w, w * 0.39, 0.12, w * 0.35, 0, bioCol);
    placeLocal("ter_quarantine_tarp", "solid", solidMat, -0.28 * w, fTop + 0.55, 0.28 * w, w * 0.28, 1.10, w * 0.26, 0, bioCol);
    return fTop + mainH + manH + 2.0 - GROUND_TOP_Y;
  }

  const wallH = clamp((h - padH) * 0.19, 2.8, 4.6);
  placeLocal("ter_quarantine_wall", "solid", solidMat, 0, deckY + wallH / 2, 0, w, wallH, w, 0, pal.podiumColor, idx);
  placeLocal("acao_stripe_band", "solid", solidMat, 0, deckY + wallH * 0.80, 0, w * 0.92, 0.26, w * 0.92, 0, bioCol);
  placeLocal("acao_stripe_band", "glow", glowMat, 0, deckY + wallH * 0.68, 0, w * 0.905, 0.12, w * 0.905, 0, pal.redAccentColor);

  const fortTop = deckY + wallH;
  const twW = w * 0.34;
  const twH = Math.max(12.5, h - padH - wallH - 2.0);
  const manH = 1.45;
  for (const sxSign of [-1, 1]) {
    const tx = sxSign * 0.26 * w;
    placeLocal("gothic_buttress", "facade_terror_sobrevivencia", facadeMat, tx, fortTop + twH / 2, -0.06 * w, twW, twH, twW, 0, pal.bodyColor, idx);
    placeLocal("ter_asylum_mansard", "solid", solidMat, tx, fortTop + twH + manH / 2, -0.06 * w, twW * 1.03, manH, twW * 1.03, 0, pal.crownColor, idx);
    placeLocal("beacon_bar", "glow", glowMat, tx, fortTop + twH * 0.84, -0.06 * w, twW * 0.98, 0.18, twW * 0.98, 0, pal.accentColor);
    placeLocal("box", "glow", glowMat, tx, fortTop + twH + manH + 0.22, -0.06 * w, 0.22, 0.28, 0.22, 0, pal.redAccentColor);
  }

  placeLocal("ter_heavy_bridge", "solid", solidMat, 0, fortTop + twH * 0.62, -0.06 * w, w * 0.36, twH * 0.18, w * 0.28, 0, pal.rustColor);
  placeLocal("ter_tall_smokestack", "solid", solidMat, -0.14 * w, fortTop + twH * 0.44, -0.32 * w, w * 0.24, twH * 0.88, w * 0.24, 0, pal.rustColor, idx);
  placeLocal("ter_lattice_tower", "metal", metalMat, 0.16 * w, fortTop + twH * 0.32, -0.30 * w, w * 0.24, twH * 0.64, w * 0.24, 0, pal.steelLightColor);

  placeLocal("ter_stilted_watertank", "solid", solidMat, -0.22 * w, fortTop + 0.62, 0.26 * w, w * 0.22, 1.24, w * 0.22, 0.3, pal.rustColor);
  placeLocal("ter_hazard_barrels", "solid", solidMat, 0.18 * w, fortTop + 0.28, 0.28 * w, 0.72, 0.54, 0.72, -0.4, bioCol);

  return fortTop + twH + manH + 0.4 - GROUND_TOP_Y;
}

export const TERROR_MODULE = {
  key: "terror_sobrevivencia",
  config: TERROR_CONFIG,
  generateFacade: generateTerrorFacade,
  buildGeometries: buildTerrorGeometries,
  buildBuilding: buildTerrorBuilding,
};
