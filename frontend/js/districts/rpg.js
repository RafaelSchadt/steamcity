import * as THREE from "three";
import {
  box,
  cyl,
  ico,
  makeButtress,
  makePitchedRoof,
  mergeParts,
  placeWallButtresses,
} from "../core/primitives.js";
import { GROUND_TOP_Y, makeLocalPlacer, shapeCityHeight } from "../core/instancing.js";
import { clamp } from "../utils.js";

export const RPG_VARIANTS = {
  1: [
    { id: "rpg_1a", name: "Sobrado em Balanço (1×1)", roofPref: 1 },
    { id: "rpg_1b", name: "Torreão de Esquina (1×1)", roofPref: 0 },
    { id: "rpg_1c", name: "Capela do Cipreste (1×1)", roofPref: 2 },
  ],
  2: [
    { id: "rpg_2a", name: "Taverna do Pátio em L (2×2)", roofPref: 1 },
    { id: "rpg_2b", name: "Salão da Guilda Mercantil (2×2)", roofPref: 0 },
    { id: "rpg_2c", name: "Mansão do Alquimista (2×2)", roofPref: 2 },
  ],
  3: [
    { id: "rpg_3a", name: "Abadia Claustral (3×3)", roofPref: 0 },
    { id: "rpg_3b", name: "Bastião da Ponte Aérea (3×3)", roofPref: 0 },
    { id: "rpg_3c", name: "Rotunda Cívica de Cobre (3×3)", roofPref: 2 },
  ],
  4: [
    { id: "rpg_4a", name: "Palácio dos Terraços Dourados (4×4)", roofPref: 0 },
    { id: "rpg_4b", name: "Catedral das Duas Torres (4×4)", roofPref: 0 },
  ],
  5: [
    { id: "rpg_5a", name: "Cidadela Solar de Solária (5×5)", roofPref: 0 },
    { id: "rpg_5b", name: "Grande Planetário Arcano (5×5)", roofPref: 2 },
  ],
};

export const RPG_CONFIG = {
  label: "RPG",
  uiColor: "#a855f7",
  facadeStyle: "gothic_lancet",
  allowTerraceFoliage: true,
  palette: {
    body: ["#e6dfd1", "#dcd1bd", "#d2cabd"],
    podium: "#565e6d",
    crown: "#274469",
    roofs: ["#274469", "#6e2e46", "#2f756a"],
    accent: "#ffb347",
    arcane: "#c084fc",
    gold: "#d8ae48",
    timber: "#543b2a",
    steelLight: "#e8dfc8",
    window: "#ffbd59",
    windowAlt: "#ffe49e",
    glass: "#253447",
  },
  materialBias: { rough: 0.78, metal: 0.16 },
  variantsByTier: RPG_VARIANTS,
  archetypes: [
    ...RPG_VARIANTS[1].map((v) => ({ ...v, minFp: 1, maxFp: 1 })),
    ...RPG_VARIANTS[2].map((v) => ({ ...v, minFp: 2, maxFp: 2 })),
    ...RPG_VARIANTS[3].map((v) => ({ ...v, minFp: 3, maxFp: 3 })),
    ...RPG_VARIANTS[4].map((v) => ({ ...v, minFp: 4, maxFp: 4 })),
    ...RPG_VARIANTS[5].map((v) => ({ ...v, minFp: 5, maxFp: 5 })),
  ],
};

export function generateRpgFacade(palette, bp, rng, aCtx, eCtx, rCtx, size, wallRough) {
  const det = bp?.dna_deterioracao ?? 0.2;
  const cols = 4;
  const rows = 4;
  const cw = size / cols;
  const rh = size / rows;

  aCtx.fillStyle = "#e6e0d4";
  aCtx.fillRect(0, 0, size, size);

  const courses = 8;
  const ch = size / courses;
  const blocksPerCourse = 8;
  const bw = size / blocksPerCourse;
  for (let row = 0; row < courses; row++) {
    const y = row * ch;
    const xOff = (row % 2) * (bw * 0.5);
    for (let col = -1; col <= blocksPerCourse; col++) {
      const x = col * bw + xOff;
      const delta = (rng() - 0.5) * 16;
      const baseR = clamp(Math.round(230 + delta), 205, 248);
      const baseG = clamp(Math.round(224 + delta * 0.95), 198, 243);
      const baseB = clamp(Math.round(212 + delta * 0.85), 186, 232);
      aCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      aCtx.fillRect(x + 1, y + 1, bw - 2, ch - 2);
    }
    aCtx.fillStyle = "rgba(90, 82, 72, 0.16)";
    aCtx.fillRect(0, y, size, 1.5);
  }
  aCtx.strokeStyle = "rgba(90, 82, 72, 0.14)";
  aCtx.lineWidth = 1.5;
  for (let row = 0; row < courses; row++) {
    const y = row * ch;
    const xOff = (row % 2) * (bw * 0.5);
    for (let col = 0; col <= blocksPerCourse; col++) {
      const x = (col * bw + xOff) % size;
      aCtx.beginPath();
      aCtx.moveTo(x, y);
      aCtx.lineTo(x, y + ch);
      aCtx.stroke();
    }
  }

  const drawArchPath = (ctx, x, y, w, h) => {
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + h * 0.36);
    ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.08, x + w, y + h * 0.36);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  };

  const litProb = clamp(0.48 * (1 - det * 0.3), 0.18, 0.65);

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;

    aCtx.fillStyle = "rgba(255, 252, 244, 0.58)";
    aCtx.fillRect(0, y0, size, 6);
    aCtx.fillStyle = "rgba(75, 68, 58, 0.28)";
    aCtx.fillRect(0, y0 + 6, size, 4);
    aCtx.fillStyle = "#b89348";
    aCtx.fillRect(0, y0 + 10, size, 3);
    rCtx.fillStyle = "rgb(110,110,110)";
    rCtx.fillRect(0, y0 + 10, size, 3);

    const floorLit = rng() < litProb;

    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const padX = cw * 0.24;
      const padTop = rh * 0.24;
      const padBot = rh * 0.16;
      const wx = x0 + padX;
      const wy = y0 + padTop;
      const ww = cw - padX * 2;
      const wh = rh - padTop - padBot;

      drawArchPath(aCtx, wx - 4, wy - 4, ww + 8, wh + 6);
      aCtx.fillStyle = "#f2ede2";
      aCtx.fill();
      aCtx.strokeStyle = "rgba(78, 70, 60, 0.32)";
      aCtx.lineWidth = 2;
      aCtx.stroke();

      drawArchPath(aCtx, wx, wy, ww, wh);
      const grad = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, palette.glass || "#253447");
      grad.addColorStop(0.58, "#2b3644");
      grad.addColorStop(1, "#3d332a");
      aCtx.fillStyle = grad;
      aCtx.fill();

      drawArchPath(rCtx, wx, wy, ww, wh);
      rCtx.fillStyle = "rgb(42,42,42)";
      rCtx.fill();

      aCtx.strokeStyle = "#c8bfa8";
      aCtx.lineWidth = 2.5;
      aCtx.beginPath();
      aCtx.moveTo(wx + ww * 0.5, wy + 2);
      aCtx.lineTo(wx + ww * 0.5, wy + wh);
      aCtx.moveTo(wx + 2, wy + wh * 0.52);
      aCtx.lineTo(wx + ww - 2, wy + wh * 0.52);
      aCtx.stroke();

      aCtx.fillStyle = "#efe9dc";
      aCtx.fillRect(wx - 5, wy + wh, ww + 10, 5);
      aCtx.fillStyle = "rgba(58, 52, 44, 0.34)";
      aCtx.fillRect(wx - 4, wy + wh + 5, ww + 8, 4);

      rCtx.fillStyle = `rgb(${wallRough},${wallRough},${wallRough})`;
      rCtx.fillRect(wx - 5, wy + wh, ww + 10, 6);

      if ((floorLit && rng() < 0.78) || rng() < 0.16) {
        eCtx.save();
        drawArchPath(eCtx, wx + 2, wy + 2, ww - 4, wh - 4);
        eCtx.clip();
        eCtx.fillStyle = rng() < 0.28 ? (palette.windowAlt || "#ffe49e") : (palette.window || "#ffbd59");
        eCtx.globalAlpha = 0.68 + rng() * 0.32;
        eCtx.fillRect(wx, wy, ww, wh);
        eCtx.globalAlpha = 1;
        eCtx.fillStyle = "#000000";
        eCtx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
        eCtx.fillRect(wx, wy + wh * 0.52 - 1.5, ww, 3);
        eCtx.restore();
      }
    }
  }
}

export function buildRpgGeometries(lib) {
  lib.rpg_stone_pad = mergeParts([
    box(1.0, 0.54, 1.0, 0, -0.23, 0),
    box(0.93, 0.46, 0.93, 0, 0.27, 0),
    box(0.42, 0.36, 0.14, 0, -0.32, 0.48),
  ]);

  lib.rpg_jetty_corbels = mergeParts([
    box(1.02, 0.14, 1.02, 0, 0.43, 0),
    box(0.10, 0.88, 0.10, -0.45, -0.06, -0.45),
    box(0.10, 0.88, 0.10, 0.45, -0.06, -0.45),
    box(0.10, 0.88, 0.10, -0.45, -0.06, 0.45),
    box(0.10, 0.88, 0.10, 0.45, -0.06, 0.45),
    (() => {
      const c1 = box(0.10, 0.42, 0.18);
      c1.rotateX(0.48);
      c1.translate(-0.28, 0.20, 0.44);
      return c1;
    })(),
    (() => {
      const c2 = box(0.10, 0.42, 0.18);
      c2.rotateX(0.48);
      c2.translate(0.28, 0.20, 0.44);
      return c2;
    })(),
    box(0.44, 0.08, 0.18, 0, -0.10, 0.48),
  ]);

  lib.rpg_gable_dormer_roof = mergeParts([
    makePitchedRoof(1.08, 1.0, 1.08),
    (() => {
      const dormer = makePitchedRoof(0.48, 0.56, 0.48);
      dormer.rotateY(Math.PI / 2);
      dormer.translate(0, -0.14, 0.34);
      return dormer;
    })(),
    box(0.10, 0.09, 1.12, 0, 0.46, 0),
  ]);

  lib.rpg_hip_belfry_roof = mergeParts([
    cyl(0.08, 0.74, 0.68, 4, 0, -0.16, 0, Math.PI / 4),
    box(0.28, 0.10, 0.24, 0, 0.16, 0),
    box(0.07, 0.24, 0.16, -0.09, 0.32, 0),
    box(0.07, 0.24, 0.16, 0.09, 0.32, 0),
    makePitchedRoof(0.32, 0.14, 0.22).translate(0, 0.44, 0),
  ]);

  lib.rpg_stone_chimney = mergeParts([
    box(0.28, 0.74, 0.28, 0, -0.13, 0),
    box(0.35, 0.12, 0.35, 0, 0.28, 0),
    cyl(0.09, 0.11, 0.18, 6, 0, 0.41, 0),
  ]);

  lib.rpg_hanging_lantern = (() => {
    const o = new THREE.OctahedronGeometry(0.46, 0);
    o.scale(0.8, 1.1, 0.8);
    return o;
  })();

  lib.rpg_cypress_tree = mergeParts([
    cyl(0.46, 0.48, 0.16, 8, 0, -0.42, 0),
    cyl(0.24, 0.36, 0.30, 8, 0, -0.19, 0),
    cyl(0.14, 0.27, 0.28, 8, 0, 0.08, 0),
    cyl(0.02, 0.17, 0.30, 8, 0, 0.35, 0),
  ]);

  lib.rpg_cypress_canopy = mergeParts([
    cyl(0.28, 0.38, 0.36, 8, 0, -0.32, 0),
    cyl(0.18, 0.31, 0.34, 8, 0, 0.01, 0),
    cyl(0.02, 0.21, 0.34, 8, 0, 0.33, 0),
  ]);

  lib.rpg_golden_canopy = mergeParts([
    ico(0.28, 0, -0.05, 0, 1.25, 0.85, 1.25),
    ico(0.23, -0.20, -0.10, 0.12, 1.15, 0.82, 1.15),
    ico(0.23, 0.20, -0.08, -0.12, 1.15, 0.82, 1.15),
    ico(0.24, 0.02, 0.20, 0.02, 1.10, 0.88, 1.10),
  ]);

  lib.rpg_corner_turret = mergeParts([
    cyl(0.42, 0.44, 0.56, 8, 0, -0.22, 0, Math.PI / 8),
    cyl(0.48, 0.43, 0.10, 8, 0, 0.10, 0, Math.PI / 8),
    cyl(0.03, 0.49, 0.36, 8, 0, 0.32, 0, Math.PI / 8),
  ]);

  lib.rpg_garden_wall = mergeParts([
    box(0.94, 0.62, 0.16, 0, -0.19, -0.40),
    box(0.16, 0.62, 0.90, -0.40, -0.19, 0),
    box(0.16, 0.62, 0.90, 0.40, -0.19, 0),
    box(0.32, 0.62, 0.16, -0.32, -0.19, 0.40),
    box(0.32, 0.62, 0.16, 0.32, -0.19, 0.40),
    box(0.44, 0.28, 0.18, 0, 0.20, 0.40),
    box(0.14, 0.84, 0.18, -0.16, -0.08, 0.40),
    box(0.14, 0.84, 0.18, 0.16, -0.08, 0.40),
  ]);

  lib.rpg_ribbed_dome = mergeParts([
    cyl(0.50, 0.52, 0.14, 12, 0, -0.43, 0),
    (() => {
      const s = new THREE.SphereGeometry(0.48, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      s.scale(1.0, 1.46, 1.0);
      s.translate(0, -0.36, 0);
      return s;
    })(),
    cyl(0.11, 0.14, 0.18, 8, 0, 0.41, 0),
  ]);

  lib.rpg_dome_ribs = (() => {
    const ring = new THREE.TorusGeometry(0.49, 0.036, 6, 20);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, -0.36, 0);

    const arch1 = new THREE.TorusGeometry(0.485, 0.028, 6, 18, Math.PI);
    arch1.scale(1.0, 1.46, 1.0);
    arch1.translate(0, -0.36, 0);

    const arch2 = new THREE.TorusGeometry(0.485, 0.028, 6, 18, Math.PI);
    arch2.scale(1.0, 1.46, 1.0);
    arch2.rotateY(Math.PI / 2);
    arch2.translate(0, -0.36, 0);

    const arch3 = new THREE.TorusGeometry(0.485, 0.024, 6, 18, Math.PI);
    arch3.scale(1.0, 1.46, 1.0);
    arch3.rotateY(Math.PI / 4);
    arch3.translate(0, -0.36, 0);

    const arch4 = new THREE.TorusGeometry(0.485, 0.024, 6, 18, Math.PI);
    arch4.scale(1.0, 1.46, 1.0);
    arch4.rotateY(-Math.PI / 4);
    arch4.translate(0, -0.36, 0);

    const finial = cyl(0.015, 0.055, 0.20, 6, 0, 0.40, 0);
    return mergeParts([ring, arch1, arch2, arch3, arch4, finial]);
  })();

  lib.rpg_2a_l_body = mergeParts([
    box(0.94, 1.0, 0.48, 0, 0, -0.23),
    box(0.48, 1.0, 0.94, -0.23, 0, 0),
    box(0.42, 0.14, 0.16, 0.22, -0.05, 0.08),
  ]);

  lib.rpg_2a_l_roof = mergeParts([
    (() => {
      const rBack = makePitchedRoof(0.54, 1.0, 1.02);
      rBack.rotateY(Math.PI / 2);
      rBack.translate(0, 0, -0.23);
      return rBack;
    })(),
    makePitchedRoof(0.54, 0.94, 1.00).translate(-0.23, -0.03, 0),
  ]);

  lib.rpg_2b_stepped_gable = mergeParts([
    box(0.92, 0.48, 0.88, 0, -0.26, -0.02),
    box(0.14, 0.46, 0.14, -0.36, -0.27, 0.42),
    box(0.14, 0.46, 0.14, -0.12, -0.27, 0.42),
    box(0.14, 0.46, 0.14, 0.12, -0.27, 0.42),
    box(0.14, 0.46, 0.14, 0.36, -0.27, 0.42),
    box(0.94, 0.26, 0.94, 0, 0.08, 0),
    box(0.92, 0.12, 0.14, 0, 0.26, 0.41),
    box(0.66, 0.12, 0.14, 0, 0.36, 0.41),
    box(0.38, 0.12, 0.14, 0, 0.44, 0.41),
  ]);

  lib.rpg_3a_abbey_cloister = (() => {
    const parts = [
      box(0.94, 0.86, 0.22, 0, -0.07, -0.35),
      box(0.22, 0.86, 0.86, -0.36, -0.07, 0),
      box(0.22, 0.86, 0.86, 0.36, -0.07, 0),
      box(0.30, 0.56, 0.18, -0.32, -0.22, 0.40),
      box(0.30, 0.56, 0.18, 0.32, -0.22, 0.40),
      makePitchedRoof(0.26, 0.26, 0.88).translate(-0.36, 0.37, 0),
      makePitchedRoof(0.26, 0.26, 0.88).translate(0.36, 0.37, 0),
    ];
    placeWallButtresses(parts, 0.46, [-0.22, 0.12], 0.09, 0.72, 0.09, 0.03, -0.14);
    return mergeParts(parts);
  })();

  lib.rpg_3b_skybridge = mergeParts([
    box(1.0, 0.34, 0.56, 0, 0.12, 0),
    box(0.24, 0.34, 0.52, -0.36, -0.22, 0),
    box(0.24, 0.34, 0.52, 0.36, -0.22, 0),
    box(1.0, 0.10, 0.64, 0, -0.05, 0),
    (() => {
      const r = makePitchedRoof(0.66, 0.24, 1.02);
      r.rotateY(Math.PI / 2);
      r.translate(0, 0.38, 0);
      return r;
    })(),
  ]);

  lib.rpg_3c_colonnade = (() => {
    const parts = [
      cyl(0.42, 0.44, 0.84, 8, 0, -0.08, 0, Math.PI / 8),
      cyl(0.52, 0.52, 0.14, 8, 0, 0.38, 0, Math.PI / 8),
      cyl(0.52, 0.54, 0.14, 8, 0, -0.43, 0, Math.PI / 8),
    ];
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      parts.push(cyl(0.045, 0.052, 0.80, 6, Math.cos(ang) * 0.45, -0.04, Math.sin(ang) * 0.45));
    }
    return mergeParts(parts);
  })();

  lib.rpg_4a_terrace_steps = mergeParts([
    box(0.98, 0.32, 0.98, 0, -0.34, 0),
    box(0.94, 0.34, 0.72, 0, -0.01, -0.12),
    box(0.88, 0.34, 0.48, 0, 0.33, -0.24),
    box(0.28, 0.22, 0.32, 0, -0.14, 0.36),
    box(0.24, 0.22, 0.26, 0, 0.20, 0.14),
    box(0.12, 0.66, 0.14, -0.42, 0.02, 0.20),
    box(0.12, 0.66, 0.14, 0.42, 0.02, 0.20),
  ]);

  lib.rpg_4b_cathedral_body = (() => {
    const parts = [
      box(0.46, 1.0, 0.94, 0, 0, 0),
      box(0.92, 0.94, 0.40, 0, -0.03, -0.06),
      box(0.44, 0.68, 0.12, 0, -0.16, 0.46),
    ];
    for (const zOff of [-0.36, -0.22, 0.16, 0.32]) {
      const bR = makeButtress(0.12, 0.88, 0.16, 0.05);
      bR.translate(0.22, -0.06, zOff);
      parts.push(bR);

      const bL = makeButtress(0.12, 0.88, 0.16, 0.05);
      bL.rotateY(Math.PI);
      bL.translate(-0.22, -0.06, zOff);
      parts.push(bL);
    }
    return mergeParts(parts);
  })();

  lib.rpg_4b_cathedral_roof = mergeParts([
    makePitchedRoof(0.50, 0.86, 0.96).translate(0, 0.07, 0),
    (() => {
      const tr = makePitchedRoof(0.44, 0.80, 0.94);
      tr.rotateY(Math.PI / 2);
      tr.translate(0, 0.02, -0.06);
      return tr;
    })(),
  ]);

  lib.rpg_square_belfry_crown = mergeParts([
    box(0.96, 0.26, 0.96, 0, -0.37, 0),
    cyl(0.06, 0.46, 0.68, 4, 0, 0.10, 0, Math.PI / 4),
    cyl(0.015, 0.12, 0.42, 4, -0.38, -0.08, -0.38, Math.PI / 4),
    cyl(0.015, 0.12, 0.42, 4, 0.38, -0.08, -0.38, Math.PI / 4),
    cyl(0.015, 0.12, 0.42, 4, -0.38, -0.08, 0.38, Math.PI / 4),
    cyl(0.015, 0.12, 0.42, 4, 0.38, -0.08, 0.38, Math.PI / 4),
  ]);

  lib.rpg_5a_citadel_base = mergeParts([
    cyl(0.52, 0.56, 0.88, 8, 0, -0.06, 0, Math.PI / 8),
    cyl(0.55, 0.53, 0.14, 8, 0, 0.43, 0, Math.PI / 8),
    box(0.24, 0.98, 0.24, -0.36, -0.01, -0.36),
    box(0.24, 0.98, 0.24, 0.36, -0.01, -0.36),
    box(0.24, 0.98, 0.24, -0.36, -0.01, 0.36),
    box(0.24, 0.98, 0.24, 0.36, -0.01, 0.36),
    box(0.32, 0.94, 0.20, 0, -0.03, 0.44),
  ]);

  lib.rpg_5b_planetarium_wings = mergeParts([
    box(0.96, 0.72, 0.30, 0, -0.14, 0),
    box(0.30, 0.72, 0.96, 0, -0.14, 0),
    makePitchedRoof(0.34, 0.28, 0.98).translate(0, 0.36, 0),
    (() => {
      const rX = makePitchedRoof(0.34, 0.28, 0.98);
      rX.rotateY(Math.PI / 2);
      rX.translate(0, 0.36, 0);
      return rX;
    })(),
  ]);

  lib.rpg_5b_armillary = (() => {
    const r1 = new THREE.TorusGeometry(0.45, 0.052, 8, 24);
    r1.rotateX(Math.PI / 2);

    const r2 = new THREE.TorusGeometry(0.43, 0.048, 8, 24);
    r2.rotateY(0.45);
    r2.rotateZ(0.42);

    const r3 = new THREE.TorusGeometry(0.41, 0.048, 8, 24);
    r3.rotateY(-0.55);
    r3.rotateX(0.48);

    const axis = cyl(0.035, 0.035, 1.0, 8);
    axis.rotateZ(0.36);

    const pedestal = cyl(0.20, 0.28, 0.14, 8, 0, -0.43, 0);
    return mergeParts([r1, r2, r3, axis, pedestal]);
  })();

  lib.rpg_5b_astral_core = mergeParts([
    new THREE.IcosahedronGeometry(0.34, 0),
    (() => {
      const o = new THREE.OctahedronGeometry(0.42, 0);
      o.scale(0.65, 1.15, 0.65);
      return o;
    })(),
  ]);
}

export function buildRpgBuilding(ctx) {
  const { fp, rawH, wx, wz, lotW, rotY, pal, idx, arch, cityMaterials, placePart } = ctx;
  const tier = clamp(Math.round(fp), 1, 5);
  const h = shapeCityHeight(rawH);
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const metalMat = cityMaterials.metalMat || solidMat;
  const facadeMat = cityMaterials.facadeMaterials.rpg || solidMat;
  const foliageMat = cityMaterials.foliageMat || solidMat;
  const glowMat = cityMaterials.accentGlowMat;

  const roofList = pal.roofPalette || [pal.crownColor, pal.crownColor, pal.crownColor];
  const variantId = arch?.id || `rpg_${tier}a`;
  const roofPref = arch?.roofPref ?? 0;
  const mainRoofCol = roofList[roofPref] || pal.crownColor;
  const altRoofCol = roofList[(roofPref + 1) % roofList.length] || pal.crownColor;
  const verdigrisCol = roofList[2] || pal.crownColor;
  const sapphireCol = roofList[0] || pal.crownColor;

  const padH = 0.14 + tier * 0.03;
  placeLocal("rpg_stone_pad", "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW * 1.02, padH, lotW * 1.02, 0, pal.podiumColor, idx);
  const deckY = GROUND_TOP_Y + padH;

  if (tier === 1) {
    const w = lotW * 0.90;

    if (variantId === "rpg_1a") {
      const roofH = clamp(h * 0.24, 0.72, 1.25);
      const avail = Math.max(1.6, h - padH - roofH);
      const groundH = avail * 0.42;
      const upperH = avail * 0.58;

      placeLocal("box", "facade_rpg", facadeMat, 0, deckY + groundH / 2, -0.04 * w, w * 0.78, groundH, w * 0.78, 0, pal.podiumColor, idx);
      placeLocal("rpg_jetty_corbels", "solid", solidMat, 0, deckY + groundH / 2, -0.02 * w, w * 0.80, groundH, w * 0.80, 0, pal.timberColor);
      placeLocal("box", "facade_rpg", facadeMat, 0, deckY + groundH + upperH / 2, 0.04 * w, w * 0.92, upperH, w * 0.92, 0, pal.bodyColor, idx);
      placeLocal("rpg_gable_dormer_roof", "solid", solidMat, 0, deckY + avail + roofH / 2, 0.04 * w, w * 0.96, roofH, w * 0.96, 0, mainRoofCol, idx);

      const chimH = upperH * 0.35 + roofH * 0.85;
      placeLocal("rpg_stone_chimney", "solid", solidMat, -w * 0.34, deckY + groundH + upperH * 0.60 + chimH / 2, -w * 0.16, w * 0.48, chimH, w * 0.48, 0, pal.podiumColor);
      placeLocal("rpg_hanging_lantern", "glow", glowMat, 0.24 * w, deckY + groundH * 0.82, 0.48 * w, 0.12, 0.16, 0.12, 0, pal.accentColor);
      return padH + avail + roofH;
    }

    if (variantId === "rpg_1b") {
      const roofH = clamp(h * 0.22, 0.70, 1.20);
      const bodyH = Math.max(1.8, h - padH - roofH);

      placeLocal("box", "facade_rpg", facadeMat, -0.04 * w, deckY + bodyH / 2, -0.04 * w, w * 0.84, bodyH, w * 0.84, 0, pal.bodyColor, idx);
      placeLocal("rpg_gable_dormer_roof", "solid", solidMat, -0.04 * w, deckY + bodyH + roofH / 2, -0.04 * w, w * 0.88, roofH, w * 0.88, 0, mainRoofCol, idx);

      const turH = bodyH * 1.08 + 0.55;
      placeLocal("rpg_corner_turret", "solid", solidMat, 0.30 * w, deckY + turH / 2, 0.26 * w, w * 0.44, turH, w * 0.44, 0, mainRoofCol, idx);
      placeLocal("box", "facade_rpg", facadeMat, 0.30 * w, deckY + bodyH * 0.46, 0.26 * w, w * 0.36, bodyH * 0.92, w * 0.36, 0, pal.bodyColor, idx);
      placeLocal("rpg_hanging_lantern", "glow", glowMat, 0.30 * w, deckY + bodyH * 0.46, 0.46 * w, 0.11, 0.15, 0.11, 0, pal.accentColor);
      return padH + Math.max(bodyH + roofH, turH);
    }

    const chapRoofH = clamp(h * 0.24, 0.78, 1.30);
    const chapH = Math.max(1.7, h - padH - chapRoofH);
    const wallH = clamp(chapH * 0.28, 0.56, 0.95);

    placeLocal("rpg_garden_wall", "solid", solidMat, 0, deckY + wallH / 2, 0, w * 0.96, wallH, w * 0.96, 0, pal.podiumColor, idx);
    placeLocal("box", "facade_rpg", facadeMat, 0, deckY + chapH / 2, -0.14 * w, w * 0.78, chapH, w * 0.64, 0, pal.bodyColor, idx);
    placeLocal("rpg_hip_belfry_roof", "solid", solidMat, 0, deckY + chapH + chapRoofH / 2, -0.14 * w, w * 0.84, chapRoofH, w * 0.70, 0, mainRoofCol, idx);
    placeLocal("rpg_hanging_lantern", "glow", glowMat, 0, deckY + chapH + chapRoofH * 0.78, -0.14 * w, 0.11, 0.14, 0.11, 0, pal.goldColor);

    placeLocal("rpg_cypress_canopy", "foliage", foliageMat, -0.22 * w, deckY + 0.55, 0.22 * w, 0.32, 0.92, 0.32, 0, pal.cypressColor);
    placeLocal("rpg_hanging_lantern", "glow", glowMat, 0.18 * w, deckY + wallH + 0.12, 0.36 * w, 0.10, 0.14, 0.10, 0, pal.accentColor);
    return padH + chapH + chapRoofH;
  }

  if (tier === 2) {
    const w = lotW * 0.92;

    if (variantId === "rpg_2a") {
      const roofH = clamp(h * 0.18, 1.15, 1.85);
      const bodyH = Math.max(3.8, h - padH - roofH);

      placeLocal("rpg_2a_l_body", "facade_rpg", facadeMat, 0, deckY + bodyH / 2, 0, w * 0.96, bodyH, w * 0.96, 0, pal.bodyColor, idx);
      placeLocal("rpg_2a_l_roof", "solid", solidMat, 0, deckY + bodyH + roofH / 2, 0, w * 0.98, roofH, w * 0.98, 0, mainRoofCol, idx);

      const chimH = bodyH * 0.22 + roofH * 0.85;
      placeLocal("rpg_stone_chimney", "solid", solidMat, -0.28 * w, deckY + bodyH + roofH * 0.45, -0.24 * w, 0.36, chimH, 0.36, 0, pal.podiumColor);

      placeLocal("rpg_cypress_tree", "solid", solidMat, 0.24 * w, deckY + 0.30, 0.24 * w, 0.38, 0.60, 0.38, 0, pal.podiumColor);
      placeLocal("rpg_golden_canopy", "foliage", foliageMat, 0.24 * w, deckY + 0.88, 0.24 * w, 0.66, 0.72, 0.66, 0.4, pal.foliageGoldColor);
      placeLocal("rpg_hanging_lantern", "glow", glowMat, 0.18 * w, deckY + bodyH * 0.28, -0.02 * w, 0.14, 0.18, 0.14, 0, pal.accentColor);
      placeLocal("rpg_hanging_lantern", "glow", glowMat, 0.02 * w, deckY + bodyH * 0.28, 0.26 * w, 0.14, 0.18, 0.14, 0, pal.accentColor);
      return padH + bodyH + roofH;
    }

    if (variantId === "rpg_2b") {
      const gabH = Math.max(4.4, (h - padH) * 0.78);
      const roofH = clamp(h * 0.22, 1.2, 2.2);
      const upperW = w * 0.92;

      placeLocal("rpg_2b_stepped_gable", "facade_rpg", facadeMat, 0, deckY + gabH / 2, 0, upperW, gabH, upperW, 0, pal.bodyColor, idx);
      placeLocal("rpg_gable_dormer_roof", "solid", solidMat, 0, deckY + gabH * 0.68 + roofH / 2, -0.04 * w, upperW * 0.90, roofH, upperW * 0.84, 0, mainRoofCol, idx);

      placeLocal("rpg_rose_window", "metal", metalMat, 0, deckY + gabH * 0.72, upperW * 0.46, 0.40, 0.40, 0.06, 0, pal.goldColor);
      placeLocal("rpg_rose_window", "glow", glowMat, 0, deckY + gabH * 0.72, upperW * 0.47, 0.28, 0.28, 0.07, 0, pal.accentColor);
      placeLocal("rpg_hanging_lantern", "glow", glowMat, -0.24 * w, deckY + gabH * 0.24, upperW * 0.44, 0.13, 0.17, 0.13, 0, pal.accentColor);
      placeLocal("rpg_hanging_lantern", "glow", glowMat, 0.24 * w, deckY + gabH * 0.24, upperW * 0.44, 0.13, 0.17, 0.13, 0, pal.accentColor);
      return padH + Math.max(gabH, gabH * 0.68 + roofH);
    }

    const wingH = Math.max(4.0, (h - padH) * 0.68);
    const wingRoofH = clamp(h * 0.16, 1.0, 1.7);
    placeLocal("box", "facade_rpg", facadeMat, -0.18 * w, deckY + wingH / 2, -0.08 * w, w * 0.56, wingH, w * 0.76, 0, pal.bodyColor, idx);
    placeLocal("rpg_gable_dormer_roof", "solid", solidMat, -0.18 * w, deckY + wingH + wingRoofH / 2, -0.08 * w, w * 0.60, wingRoofH, w * 0.80, 0, altRoofCol, idx);

    const rotW = w * 0.60;
    const domeH = rotW * 0.78;
    const rotH = Math.max(4.5, h - padH - domeH - 0.2);
    placeLocal("octa_tower", "facade_rpg", facadeMat, 0.18 * w, deckY + rotH / 2, 0.08 * w, rotW, rotH, rotW, 0, pal.bodyColor, idx);
    placeLocal("rpg_ribbed_dome", "solid", solidMat, 0.18 * w, deckY + rotH + domeH / 2, 0.08 * w, rotW * 1.04, domeH, rotW * 1.04, 0, verdigrisCol, idx);
    placeLocal("rpg_dome_ribs", "metal", metalMat, 0.18 * w, deckY + rotH + domeH / 2, 0.08 * w, rotW * 1.05, domeH, rotW * 1.05, 0, pal.goldColor);
    placeLocal("rpg_hanging_lantern", "glow", glowMat, 0.18 * w, deckY + rotH + domeH + 0.12, 0.08 * w, 0.14, 0.18, 0.14, 0, pal.accentColor);

    placeLocal("rpg_cypress_canopy", "foliage", foliageMat, -0.32 * w, deckY + 0.65, 0.34 * w, 0.36, 1.25, 0.36, 0, pal.cypressColor);
    return padH + rotH + domeH + 0.25;
  }

  if (tier === 3) {
    const w = lotW * 0.95;

    if (variantId === "rpg_3a") {
      const clH = clamp(h * 0.30, 2.6, 5.2);
      placeLocal("rpg_3a_abbey_cloister", "solid", solidMat, 0, deckY + clH / 2, 0, w, clH, w, 0, pal.podiumColor, idx);

      const naveW = w * 0.54;
      const naveRoofH = clamp(h * 0.14, 1.3, 2.2);
      const naveH = Math.max(6.2, h - padH - naveRoofH - 1.2);
      placeLocal("box", "facade_rpg", facadeMat, 0, deckY + naveH / 2, -0.14 * w, naveW, naveH, w * 0.56, 0, pal.bodyColor, idx);
      placeLocal("rpg_gable_dormer_roof", "solid", solidMat, 0, deckY + naveH + naveRoofH / 2, -0.14 * w, naveW * 1.04, naveRoofH, w * 0.60, 0, sapphireCol, idx);

      const cupW = naveW * 0.58;
      const cupH = cupW * 1.05;
      placeLocal("rpg_ribbed_dome", "solid", solidMat, 0, deckY + naveH + naveRoofH * 0.55 + cupH / 2, -0.14 * w, cupW, cupH, cupW, 0, verdigrisCol, idx);
      placeLocal("rpg_dome_ribs", "metal", metalMat, 0, deckY + naveH + naveRoofH * 0.55 + cupH / 2, -0.14 * w, cupW * 1.02, cupH, cupW * 1.02, 0, pal.goldColor);

      placeLocal("rpg_rose_window", "metal", metalMat, 0, deckY + naveH * 0.68, 0.142 * w, naveW * 0.42, naveW * 0.42, 0.06, 0, pal.goldColor);
      placeLocal("rpg_rose_window", "glow", glowMat, 0, deckY + naveH * 0.68, 0.150 * w, naveW * 0.30, naveW * 0.30, 0.07, 0, pal.arcaneColor);

      placeLocal("rpg_cypress_canopy", "foliage", foliageMat, -0.16 * w, deckY + 0.72, 0.24 * w, 0.38, 1.35, 0.38, 0, pal.cypressColor);
      placeLocal("rpg_cypress_canopy", "foliage", foliageMat, 0.16 * w, deckY + 0.72, 0.24 * w, 0.38, 1.35, 0.38, 0.5, pal.cypressColor);
      placeLocal("rpg_hanging_lantern", "glow", glowMat, 0, deckY + 0.36, 0.28 * w, 0.18, 0.24, 0.18, 0, pal.goldColor);
      return padH + naveH + naveRoofH * 0.55 + cupH;
    }

    if (variantId === "rpg_3b") {
      const twW = w * 0.38;
      const crownH = clamp(h * 0.15, 1.4, 2.4);
      const twH = Math.max(7.2, h - padH - crownH);

      for (const sxSign of [-1, 1]) {
        const tx = sxSign * 0.29 * w;
        placeLocal("box", "facade_rpg", facadeMat, tx, deckY + twH / 2, 0, twW, twH, twW * 1.24, 0, pal.bodyColor, idx);
        placeLocal("rpg_square_belfry_crown", "solid", solidMat, tx, deckY + twH + crownH / 2, 0, twW * 1.06, crownH, twW * 1.28, 0, sapphireCol, idx);
        placeLocal("rpg_hanging_lantern", "glow", glowMat, tx, deckY + twH * 0.32, twW * 0.66, 0.16, 0.22, 0.16, 0, pal.accentColor);
      }

      const brW = w * 0.38;
      const brH = clamp(twH * 0.32, 2.2, 4.4);
      placeLocal("rpg_3b_skybridge", "solid", solidMat, 0, deckY + twH * 0.64, 0, brW, brH, w * 0.52, 0, mainRoofCol, idx);
      placeLocal("rpg_hanging_lantern", "glow", glowMat, 0, deckY + twH * 0.66, w * 0.16, 0.20, 0.24, 0.20, 0, pal.goldColor);
      return padH + twH + crownH;
    }

    const domeH = clamp(w * 0.48, 1.6, 2.8);
    const bodySpan = Math.max(6.2, h - padH - domeH);
    const colH = bodySpan * 0.44;
    const drumH = bodySpan * 0.56;

    placeLocal("rpg_3c_colonnade", "solid", solidMat, 0, deckY + colH / 2, 0, w * 0.96, colH, w * 0.96, 0, pal.podiumColor, idx);
    const drumY = deckY + colH;
    placeLocal("octa_tower", "facade_rpg", facadeMat, 0, drumY + drumH / 2, 0, w * 0.72, drumH, w * 0.72, 0, pal.bodyColor, idx);

    const domeY = drumY + drumH;
    placeLocal("rpg_ribbed_dome", "solid", solidMat, 0, domeY + domeH / 2, 0, w * 0.76, domeH, w * 0.76, 0, verdigrisCol, idx);
    placeLocal("rpg_dome_ribs", "metal", metalMat, 0, domeY + domeH / 2, 0, w * 0.77, domeH, w * 0.77, 0, pal.goldColor);
    placeLocal("rpg_hanging_lantern", "glow", glowMat, 0, domeY + domeH + 0.18, 0, 0.24, 0.30, 0.24, 0, pal.accentColor);

    for (const [cx, cz] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) {
      placeLocal("rpg_golden_canopy", "foliage", foliageMat, cx * w, deckY + 0.42, cz * w, 0.52, 0.56, 0.52, cx + cz, pal.foliageGoldColor);
    }
    return padH + colH + drumH + domeH + 0.35;
  }

  if (tier === 4) {
    const w = lotW * 0.96;

    if (variantId === "rpg_4a") {
      const terH = (h - padH) * 0.30;
      placeLocal("rpg_4a_terrace_steps", "solid", solidMat, 0, deckY + terH / 2, 0, w * 0.98, terH, w * 0.98, 0, pal.podiumColor, idx);

      for (const [lx, ly, lz, sc] of [
        [-0.36, 0.36, 0.32, 0.76],
        [0.36, 0.36, 0.32, 0.76],
        [-0.32, 0.68, 0.04, 0.70],
        [0.32, 0.68, 0.04, 0.70],
      ]) {
        placeLocal("rpg_golden_canopy", "foliage", foliageMat, lx * w, deckY + terH * ly + 0.26, lz * w, sc, sc * 0.95, sc, lx * 2, pal.foliageGoldColor);
      }

      const hallBaseY = deckY + terH * 0.84;
      const hallW = w * 0.68;
      const hallH = (h - padH) * 0.36;
      const roofH = clamp(h * 0.10, 1.4, 2.4);
      placeLocal("box", "facade_rpg", facadeMat, 0, hallBaseY + hallH / 2, -0.22 * w, hallW, hallH, w * 0.38, 0, pal.bodyColor, idx);
      placeLocal("rpg_gable_dormer_roof", "solid", solidMat, 0, hallBaseY + hallH + roofH / 2, -0.22 * w, hallW * 1.03, roofH, w * 0.41, 0, sapphireCol, idx);

      const t1W = w * 0.30;
      const t1Dome = t1W * 0.84;
      const t1H = Math.max(6.5, h - padH - terH * 0.84 - t1Dome);
      placeLocal("octa_tower", "facade_rpg", facadeMat, -0.27 * w, hallBaseY + t1H / 2, -0.18 * w, t1W, t1H, t1W, 0, pal.bodyColor, idx);
      placeLocal("rpg_ribbed_dome", "solid", solidMat, -0.27 * w, hallBaseY + t1H + t1Dome / 2, -0.18 * w, t1W * 1.05, t1Dome, t1W * 1.05, 0, verdigrisCol, idx);
      placeLocal("rpg_dome_ribs", "metal", metalMat, -0.27 * w, hallBaseY + t1H + t1Dome / 2, -0.18 * w, t1W * 1.06, t1Dome, t1W * 1.06, 0, pal.goldColor);

      const t2W = w * 0.25;
      const t2H = t1H * 0.74;
      const t2Crown = clamp(h * 0.08, 1.1, 1.8);
      placeLocal("box", "facade_rpg", facadeMat, 0.27 * w, hallBaseY + t2H / 2, -0.18 * w, t2W, t2H, t2W, 0, pal.bodyColor, idx);
      placeLocal("rpg_square_belfry_crown", "solid", solidMat, 0.27 * w, hallBaseY + t2H + t2Crown / 2, -0.18 * w, t2W * 1.06, t2Crown, t2W * 1.06, 0, sapphireCol, idx);

      placeLocal("rpg_hanging_lantern", "glow", glowMat, 0, deckY + terH * 0.34 + 0.16, 0.42 * w, 0.18, 0.24, 0.18, 0, pal.accentColor);
      return hallBaseY + t1H + t1Dome - GROUND_TOP_Y;
    }

    const naveH = (h - padH) * 0.56;
    const roofH = clamp(h * 0.11, 1.5, 2.6);
    placeLocal("rpg_4b_cathedral_body", "facade_rpg", facadeMat, 0, deckY + naveH / 2, 0, w * 0.94, naveH, w * 0.92, 0, pal.bodyColor, idx);
    placeLocal("rpg_4b_cathedral_roof", "solid", solidMat, 0, deckY + naveH + roofH / 2, 0, w * 0.96, roofH, w * 0.94, 0, sapphireCol, idx);

    const roseR = w * 0.16;
    placeLocal("rpg_rose_window", "metal", metalMat, 0, deckY + naveH * 0.58, 0.43 * w, roseR * 1.15, roseR * 1.15, 0.08, 0, pal.goldColor);
    placeLocal("rpg_rose_window", "glow", glowMat, 0, deckY + naveH * 0.58, 0.44 * w, roseR * 0.85, roseR * 0.85, 0.09, 0, pal.arcaneColor);

    const twW = w * 0.26;
    const twH = Math.max(naveH * 1.15, (h - padH) * 0.74);
    const crH = clamp(h * 0.12, 1.6, 2.8);
    for (const sxSign of [-1, 1]) {
      placeLocal("box", "facade_rpg", facadeMat, sxSign * 0.28 * w, deckY + twH / 2, 0.28 * w, twW, twH, twW, 0, pal.bodyColor, idx);
      placeLocal("rpg_square_belfry_crown", "solid", solidMat, sxSign * 0.28 * w, deckY + twH + crH / 2, 0.28 * w, twW * 1.04, crH, twW * 1.04, 0, sapphireCol, idx);
    }

    const crossW = w * 0.38;
    const crossBaseY = deckY + naveH + roofH * 0.40;
    const domeH = crossW * 0.85;
    const drumH = Math.max(2.4, h - padH - naveH - roofH * 0.40 - domeH);
    placeLocal("octa_tower", "facade_rpg", facadeMat, 0, crossBaseY + drumH / 2, -0.06 * w, crossW, drumH, crossW, 0, pal.bodyColor, idx);
    placeLocal("rpg_ribbed_dome", "solid", solidMat, 0, crossBaseY + drumH + domeH / 2, -0.06 * w, crossW * 1.04, domeH, crossW * 1.04, 0, verdigrisCol, idx);
    placeLocal("rpg_dome_ribs", "metal", metalMat, 0, crossBaseY + drumH + domeH / 2, -0.06 * w, crossW * 1.05, domeH, crossW * 1.05, 0, pal.goldColor);
    return padH + naveH + roofH * 0.40 + drumH + domeH;
  }

  const w = lotW * 0.97;

  if (variantId === "rpg_5a") {
    const sancW = w * 0.50;
    const domeH = sancW * 0.90;
    const avail = Math.max(16.0, h - padH - domeH - 0.6);

    const ring1H = avail * 0.30;
    placeLocal("rpg_5a_citadel_base", "solid", solidMat, 0, deckY + ring1H / 2, 0, w, ring1H, w, 0, pal.podiumColor, idx);
    const r1Top = deckY + ring1H;

    for (const [lx, lz] of [[-0.36, 0.28], [0.36, 0.28], [-0.36, -0.28], [0.36, -0.28]]) {
      placeLocal("rpg_golden_canopy", "foliage", foliageMat, lx * w, r1Top + 0.48, lz * w, 0.88, 0.92, 0.88, lx * 3, pal.foliageGoldColor);
    }

    const ring2W = w * 0.74;
    const ring2H = avail * 0.36;
    placeLocal("octa_tower", "facade_rpg", facadeMat, 0, r1Top + ring2H / 2, -0.02 * w, ring2W, ring2H, ring2W, 0, pal.bodyColor, idx);
    placeLocal("cornice_slab", "solid", solidMat, 0, r1Top + ring2H + 0.14, -0.02 * w, ring2W * 1.04, 0.28, ring2W * 1.04, 0, sapphireCol);
    const r2Top = r1Top + ring2H + 0.28;

    const sancH = avail * 0.34;
    placeLocal("octa_tower", "facade_rpg", facadeMat, 0, r2Top + sancH / 2, -0.02 * w, sancW, sancH, sancW, 0, pal.bodyColor, idx);
    const r3Top = r2Top + sancH;

    placeLocal("rpg_ribbed_dome", "metal", metalMat, 0, r3Top + domeH / 2, -0.02 * w, sancW * 1.04, domeH, sancW * 1.04, 0, pal.goldColor, idx);
    placeLocal("rpg_dome_ribs", "solid", solidMat, 0, r3Top + domeH / 2, -0.02 * w, sancW * 1.05, domeH, sancW * 1.05, 0, sapphireCol);
    placeLocal("rpg_hanging_lantern", "glow", glowMat, 0, r3Top + domeH + 0.38, -0.02 * w, 0.42, 0.56, 0.42, 0, pal.accentColor);

    const auxTurH = clamp(ring2H * 0.48, 2.4, 4.5);
    for (const [cx, cz] of [[-0.29, 0.22], [0.29, 0.22], [-0.29, -0.26], [0.29, -0.26]]) {
      placeLocal("rpg_corner_turret", "solid", solidMat, cx * w, r1Top + auxTurH / 2, cz * w, w * 0.16, auxTurH, w * 0.16, 0, sapphireCol);
    }

    placeLocal("rpg_hanging_lantern", "glow", glowMat, 0, deckY + ring1H * 0.58, 0.46 * w, 0.28, 0.34, 0.28, 0, pal.accentColor);
    return r3Top + domeH + 0.6 - GROUND_TOP_Y;
  }

  const rotW = w * 0.56;
  const armSize = rotW * 1.06;
  const avail = Math.max(15.0, h - padH - armSize - 0.4);
  const wingH = avail * 0.44;
  placeLocal("rpg_5b_planetarium_wings", "facade_rpg", facadeMat, 0, deckY + wingH / 2, 0, w * 0.96, wingH, w * 0.96, 0, pal.bodyColor, idx);
  placeLocal("rpg_5b_planetarium_wings", "solid", solidMat, 0, deckY + wingH * 0.94, 0, w * 0.98, wingH * 0.34, w * 0.98, 0, verdigrisCol);

  for (const [cx, cz] of [[-0.32, 0.32], [0.32, 0.32], [-0.32, -0.32], [0.32, -0.32]]) {
    placeLocal("rpg_cypress_tree", "solid", solidMat, cx * w, deckY + 0.38, cz * w, 0.52, 0.76, 0.52, 0, pal.podiumColor);
    placeLocal("rpg_cypress_canopy", "foliage", foliageMat, cx * w, deckY + 1.25, cz * w, 0.60, 1.55, 0.60, cx, pal.cypressColor);
  }

  const rotH = avail;
  placeLocal("octa_tower", "facade_rpg", facadeMat, 0, deckY + rotH / 2, 0, rotW, rotH, rotW, 0, pal.bodyColor, idx);
  placeLocal("rpg_rose_window", "metal", metalMat, 0, deckY + rotH * 0.76, rotW * 0.48, rotW * 0.34, rotW * 0.34, 0.08, 0, pal.goldColor);
  placeLocal("rpg_rose_window", "glow", glowMat, 0, deckY + rotH * 0.76, rotW * 0.49, rotW * 0.24, rotW * 0.24, 0.09, 0, pal.arcaneColor);

  const cupBaseY = deckY + rotH;
  placeLocal("cornice_slab", "solid", solidMat, 0, cupBaseY + 0.18, 0, rotW * 1.06, 0.36, rotW * 1.06, 0, pal.podiumColor);

  const armCenterY = cupBaseY + 0.36 + armSize * 0.48;
  placeLocal("rpg_5b_armillary", "metal", metalMat, 0, armCenterY, 0, armSize, armSize, armSize, 0.35, pal.goldColor, idx);
  placeLocal("rpg_5b_astral_core", "glow", glowMat, 0, armCenterY, 0, armSize * 0.42, armSize * 0.42, armSize * 0.42, 0.2, pal.arcaneColor);

  return cupBaseY + 0.36 + armSize - GROUND_TOP_Y;
}

export const RPG_MODULE = {
  key: "rpg",
  config: RPG_CONFIG,
  generateFacade: generateRpgFacade,
  buildGeometries: buildRpgGeometries,
  buildBuilding: buildRpgBuilding,
};
