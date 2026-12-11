import * as THREE from "three";
import {
  box,
  cyl,
  ico,
  makeSlantedBlock,
  mergeParts,
} from "../core/primitives.js";
import { GROUND_TOP_Y, makeLocalPlacer, shapeCityHeight } from "../core/instancing.js";
import { clamp, lerp } from "../utils.js";

// Cores constantes pré-alocadas fora do loop de construção (zero alocação por prédio)
const WATER_CYAN_COLOR = new THREE.Color("#36c5b8");
const COPPER_POLISHED_COLOR = new THREE.Color("#5ca392");

export const AVENTURA_VARIANTS = {
  1: [
    { id: "av_1a", name: "Pavilhão de Arenito (1×1)" },
    { id: "av_1b", name: "Casa da Pérgola (1×1)" },
    { id: "av_1c", name: "Posto do Cartógrafo (1×1)" },
  ],
  2: [
    { id: "av_2a", name: "Solar de Terraços (2×2)" },
    { id: "av_2b", name: "Galeria da Arcada (2×2)" },
    { id: "av_2c", name: "Mirante do Explorador (2×2)" },
  ],
  3: [
    { id: "av_3a", name: "Museu de Expedição (3×3)" },
    { id: "av_3b", name: "Torre dos Jardins (3×3)" },
    { id: "av_3c", name: "Rotunda do Navegador (3×3)" },
  ],
  4: [
    { id: "av_4a", name: "Palácio Escalonado (4×4)" },
    { id: "av_4b", name: "Farol da Fronteira (4×4)" },
  ],
  5: [
    { id: "av_5a", name: "Jardins Suspensos Escalonados (5×5)" },
    { id: "av_5b", name: "Grande Observatório do Explorador (5×5)" },
  ],
};

export const AVENTURA_CONFIG = {
  label: "Aventura",
  uiColor: "#10b981",
  facadeStyle: "terrace_warm",
  allowTerraceFoliage: true,
  palette: {
    body: ["#d6be9b", "#c2a57e", "#b49a78"],
    podium: "#a68b67",
    crown: "#3d7a6c",
    roofs: ["#3d7a6c", "#4f8f7e", "#6e4f35"],
    steelLight: "#e6dccb",
    timber: "#6e4f35",
    gold: "#d49b3d",
    accent: "#f59e0b",
    arcane: "#34d399",
    window: "#fde68a",
    windowAlt: "#fcd34d",
    glass: "#263532",
  },
  materialBias: { rough: 0.78, metal: 0.16 },
  variantsByTier: AVENTURA_VARIANTS,
  archetypes: [
    ...AVENTURA_VARIANTS[1].map((v) => ({ ...v, minFp: 1, maxFp: 1 })),
    ...AVENTURA_VARIANTS[2].map((v) => ({ ...v, minFp: 2, maxFp: 2 })),
    ...AVENTURA_VARIANTS[3].map((v) => ({ ...v, minFp: 3, maxFp: 3 })),
    ...AVENTURA_VARIANTS[4].map((v) => ({ ...v, minFp: 4, maxFp: 4 })),
    ...AVENTURA_VARIANTS[5].map((v) => ({ ...v, minFp: 5, maxFp: 5 })),
  ],
};

/**
 * Fachada procedural Orgânico-Monumental em arenito quente:
 * - Blocos de arenito com juntas horizontais suaves (sem ruído xadrez).
 * - Janelas em arco suave ou recuadas com guarda-corpos de terraço.
 * - Emissão quente moderada e agrupada por andar, modulada por `dna_deterioracao`.
 */
export function generateAventuraFacade(palette, bp, rng, aCtx, eCtx, rCtx, size, wallRough) {
  const det = bp?.dna_deterioracao ?? 0.2;
  const orn = bp?.dna_ornamentacao ?? 0.5;
  const mod = bp?.dna_modernidade ?? 0.5;

  const cols = 4;
  const rows = 4;
  const cw = size / cols;
  const rh = size / rows;

  // Base em arenito quente
  aCtx.fillStyle = "#d6be9b";
  aCtx.fillRect(0, 0, size, size);

  // Fiadas horizontais suaves de blocos de arenito (baixo contraste para leitura limpa)
  const courses = 8;
  const ch = size / courses;
  const blocksPerCourse = 4;
  const bw = size / blocksPerCourse;

  for (let row = 0; row < courses; row++) {
    const y = row * ch;
    const xOff = (row % 2) * (bw * 0.5);
    const courseShift = (rng() - 0.5) * 10;

    for (let col = -1; col <= blocksPerCourse; col++) {
      const x = col * bw + xOff;
      const delta = courseShift + (rng() - 0.5) * 8;
      const r = clamp(Math.round(212 + delta), 184, 232);
      const g = clamp(Math.round(188 + delta * 0.92), 160, 210);
      const b = clamp(Math.round(154 + delta * 0.82), 126, 178);
      aCtx.fillStyle = `rgb(${r},${g},${b})`;
      aCtx.fillRect(x + 1, y + 1, bw - 2, ch - 2);
    }

    // Junta horizontal suave
    aCtx.fillStyle = "rgba(102, 82, 58, 0.16)";
    aCtx.fillRect(0, y, size, 1.8);
    aCtx.fillStyle = "rgba(246, 238, 224, 0.14)";
    aCtx.fillRect(0, y + 1.8, size, 1.2);
  }

  // Juntas verticais discretas
  aCtx.strokeStyle = "rgba(102, 82, 58, 0.11)";
  aCtx.lineWidth = 1.2;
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

  const drawSoftArch = (ctx, x, y, w, h) => {
    const archR = Math.min(w * 0.5, h * 0.34);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + archR);
    ctx.quadraticCurveTo(x, y, x + w * 0.5, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + archR);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  };

  const useArched = orn >= mod * 0.85;
  const litFloorProb = clamp(0.42 * (1 - det * 0.45), 0.14, 0.54);

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;

    // Friso horizontal de pedra clara + sombra de beiral/terraço
    aCtx.fillStyle = "#e6dccb";
    aCtx.fillRect(0, y0, size, 7);
    aCtx.fillStyle = "rgba(74, 58, 42, 0.24)";
    aCtx.fillRect(0, y0 + 7, size, 4);
    rCtx.fillStyle = `rgb(${clamp(wallRough - 10, 120, 230)},${clamp(wallRough - 10, 120, 230)},${clamp(wallRough - 10, 120, 230)})`;
    rCtx.fillRect(0, y0, size, 7);

    // Emissão coerente por andar (faixa contínua para evitar ruído xadrez)
    const floorLit = rng() < litFloorProb;
    const spanStart = Math.floor(rng() * cols);
    const spanLen = 1 + Math.floor(rng() * 2);
    const warmAlt = rng() < 0.32;

    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const padX = cw * 0.21;
      const padTop = rh * 0.22;
      const padBot = rh * 0.18;
      const wx = x0 + padX;
      const wy = y0 + padTop;
      const ww = cw - padX * 2;
      const wh = rh - padTop - padBot;

      // Moldura de pedra clara / recuo
      if (useArched) {
        drawSoftArch(aCtx, wx - 4, wy - 4, ww + 8, wh + 6);
        aCtx.fillStyle = "#e6dccb";
        aCtx.fill();
        aCtx.strokeStyle = "rgba(86, 68, 48, 0.28)";
        aCtx.lineWidth = 1.6;
        aCtx.stroke();
      } else {
        aCtx.fillStyle = "#e2d6c2";
        aCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 6);
        aCtx.fillStyle = "rgba(68, 52, 38, 0.28)";
        aCtx.fillRect(wx - 2, wy - 2, ww + 4, 4);
      }

      // Vão envidraçado recuado
      const drawPane = (ctx, px, py, pw, ph) => {
        if (useArched) {
          drawSoftArch(ctx, px, py, pw, ph);
          ctx.fill();
        } else {
          ctx.fillRect(px, py, pw, ph);
        }
      };

      const grad = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, "#1d2a28");
      grad.addColorStop(0.55, palette.glass || "#263532");
      grad.addColorStop(1, "#3b352c");
      aCtx.fillStyle = grad;
      drawPane(aCtx, wx, wy, ww, wh);

      // Roughness baixo no vidro
      rCtx.fillStyle = "rgb(46,46,46)";
      drawPane(rCtx, wx, wy, ww, wh);

      // Caixilho central fino em madeira escura
      aCtx.fillStyle = "#5c432e";
      aCtx.fillRect(wx + ww * 0.5 - 1.5, wy + 2, 3, wh - 2);
      aCtx.fillRect(wx + 2, wy + wh * 0.56, ww - 4, 2.5);

      // Guarda-corpo de terraço na base da janela (peitoril + corrimão + balaústres)
      const railY = wy + wh * 0.74;
      const railH = wh * 0.26;
      aCtx.fillStyle = "#e6dccb";
      aCtx.fillRect(wx - 5, wy + wh, ww + 10, 5);
      aCtx.fillStyle = "rgba(66, 52, 38, 0.30)";
      aCtx.fillRect(wx - 4, wy + wh + 5, ww + 8, 3);

      // Corrimão horizontal e barras finas em madeira/bronze
      aCtx.fillStyle = "#6e4f35";
      aCtx.fillRect(wx - 2, railY, ww + 4, 3);
      for (let b = 0; b < 3; b++) {
        const bx = wx + ((b + 1) / 4) * ww - 1;
        aCtx.fillRect(bx, railY + 3, 2, railH - 3);
      }

      rCtx.fillStyle = `rgb(${wallRough},${wallRough},${wallRough})`;
      rCtx.fillRect(wx - 5, wy + wh, ww + 10, 6);

      // Emissão quente moderada apenas acima do guarda-corpo
      const inSpan = ((c - spanStart + cols) % cols) < spanLen;
      if (floorLit && inSpan && rng() < 0.78) {
        eCtx.save();
        if (useArched) {
          drawSoftArch(eCtx, wx + 2, wy + 2, ww - 4, wh - 4);
          eCtx.clip();
        }
        eCtx.fillStyle = warmAlt ? (palette.windowAlt || "#fcd34d") : (palette.window || "#fde68a");
        eCtx.globalAlpha = 0.52 + rng() * 0.26;
        eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh * 0.72);
        eCtx.globalAlpha = 1;
        // Máscara do caixilho
        eCtx.fillStyle = "#000000";
        eCtx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
        eCtx.fillRect(wx, wy + wh * 0.56, ww, 2.5);
        eCtx.restore();
      }
    }
  }
}

/**
 * Kit de 14 geometrias cacheadas normalizadas em y ∈ [-0.5, +0.5] via mergeParts.
 */
export function buildAventuraGeometries(lib) {
  // === 3 BASES (nunca esticar com height) ===

  // 1. Escadaria monumental de pedra
  lib.av_base_steps = mergeParts([
    box(1.0, 0.34, 1.0, 0, -0.33, 0),
    box(0.92, 0.34, 0.90, 0, 0.01, -0.04),
    box(0.86, 0.32, 0.82, 0, 0.34, -0.08),
    // Degraus frontais (+Z)
    box(0.52, 0.22, 0.16, 0, -0.39, 0.48),
    box(0.48, 0.44, 0.14, 0, -0.28, 0.40),
    box(0.44, 0.66, 0.14, 0, -0.17, 0.32),
    // Muretas laterais da escadaria
    box(0.08, 0.72, 0.26, -0.28, -0.14, 0.42),
    box(0.08, 0.72, 0.26, 0.28, -0.14, 0.42),
  ]);

  // 2. Arcada de arenito com pórtico
  lib.av_base_arcade = (() => {
    const parts = [
      // Base inferior e entablamento superior
      box(1.0, 0.16, 1.0, 0, -0.42, 0),
      box(1.02, 0.20, 1.02, 0, 0.40, 0),
      // Núcleo recuado (cria profundidade nas arcadas)
      box(0.76, 0.68, 0.76, 0, -0.02, 0),
    ];
    // Pilares perimetrais formando pórtico rítmico
    const coords = [-0.42, -0.14, 0.14, 0.42];
    for (const cx of coords) {
      parts.push(box(0.10, 0.68, 0.11, cx, -0.02, 0.43));
      parts.push(box(0.10, 0.68, 0.11, cx, -0.02, -0.43));
    }
    for (const cz of [-0.14, 0.14]) {
      parts.push(box(0.11, 0.68, 0.10, -0.43, -0.02, cz));
      parts.push(box(0.11, 0.68, 0.10, 0.43, -0.02, cz));
    }
    // Verga frontal saliente sobre o pórtico
    parts.push(box(0.46, 0.12, 0.14, 0, 0.28, 0.46));
    return mergeParts(parts);
  })();

  // 3. Embasamento escalonado com floreiras
  lib.av_base_terrace = mergeParts([
    box(1.0, 0.46, 1.0, 0, -0.27, 0),
    box(0.84, 0.54, 0.84, 0, 0.23, -0.02),
    // Floreiras frontais e laterais com borda de pedra
    box(0.32, 0.28, 0.18, -0.32, 0.08, 0.40),
    box(0.32, 0.28, 0.18, 0.32, 0.08, 0.40),
    box(0.18, 0.28, 0.34, -0.40, 0.08, 0.0),
    box(0.18, 0.28, 0.34, 0.40, 0.08, 0.0),
    // Acesso frontal
    box(0.26, 0.36, 0.16, 0, -0.08, 0.44),
  ]);

  // === 4 CORPOS / RECUOS ===

  // 4. Bloco com varandas/beirais salientes
  lib.av_terrace_slab = mergeParts([
    box(0.86, 1.0, 0.86, 0, 0, 0),
    // Lajes de varanda e beiral saliente
    box(1.02, 0.09, 1.02, 0, -0.455, 0),
    box(1.02, 0.08, 1.02, 0, 0.0, 0),
    box(1.04, 0.10, 1.04, 0, 0.45, 0),
    // Pilastras de canto para ritmo estrutural
    box(0.10, 0.96, 0.10, -0.43, 0, -0.43),
    box(0.10, 0.96, 0.10, 0.43, 0, -0.43),
    box(0.10, 0.96, 0.10, -0.43, 0, 0.43),
    box(0.10, 0.96, 0.10, 0.43, 0, 0.43),
  ]);

  // 5. Corpo chanfrado de pedra
  lib.av_chamfer_body = mergeParts([
    cyl(0.56, 0.58, 1.0, 8, 0, 0, 0, Math.PI / 8),
    // Friso central e cornija superior
    cyl(0.61, 0.61, 0.08, 8, 0, 0.02, 0, Math.PI / 8),
    cyl(0.62, 0.60, 0.10, 8, 0, 0.45, 0, Math.PI / 8),
    cyl(0.61, 0.62, 0.10, 8, 0, -0.45, 0, Math.PI / 8),
  ]);

  // 6. Corpo em "L" (abre terraço ensolarado em +X, +Z)
  lib.av_l_body = mergeParts([
    box(0.96, 1.0, 0.48, 0, 0, -0.24),
    box(0.48, 1.0, 0.96, -0.24, 0, 0),
    // Lajes/beirais acompanhando o "L"
    box(1.02, 0.09, 0.54, 0, 0.455, -0.24),
    box(0.54, 0.09, 1.02, -0.24, 0.455, 0),
    box(1.00, 0.08, 0.52, 0, -0.02, -0.24),
    box(0.52, 0.08, 1.00, -0.24, -0.02, 0),
  ]);

  // 7. Tambor octogonal de mirante
  lib.av_mirante_drum = (() => {
    const parts = [
      cyl(0.44, 0.46, 0.92, 8, 0, -0.02, 0, Math.PI / 8),
      cyl(0.54, 0.54, 0.10, 8, 0, -0.45, 0, Math.PI / 8),
      cyl(0.56, 0.54, 0.12, 8, 0, 0.44, 0, Math.PI / 8),
    ];
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 + Math.PI / 8;
      parts.push(cyl(0.042, 0.048, 0.84, 6, Math.cos(ang) * 0.48, -0.01, Math.sin(ang) * 0.48));
    }
    return mergeParts(parts);
  })();

  // === 4 COROAS (silhueta inconfundível em escala de cinza) ===

  // 8. Pérgola de madeira aberta
  lib.av_crown_pergola = (() => {
    const parts = [
      // 4 pilares de canto + 4 intermediários
      box(0.09, 0.82, 0.09, -0.42, -0.09, -0.42),
      box(0.09, 0.82, 0.09, 0.42, -0.09, -0.42),
      box(0.09, 0.82, 0.09, -0.42, -0.09, 0.42),
      box(0.09, 0.82, 0.09, 0.42, -0.09, 0.42),
      // Vigas perimetrais superiores
      box(0.98, 0.12, 0.10, 0, 0.36, -0.42),
      box(0.98, 0.12, 0.10, 0, 0.36, 0.42),
      box(0.10, 0.12, 0.98, -0.42, 0.36, 0),
      box(0.10, 0.12, 0.98, 0.42, 0.36, 0),
    ];
    // Ripas abertas no topo
    for (let i = -3; i <= 3; i++) {
      parts.push(box(1.04, 0.07, 0.06, 0, 0.465, i * 0.135));
    }
    return mergeParts(parts);
  })();

  // 9. Cúpula de cobre oxidado com lanternim
  lib.av_crown_copper_dome = (() => {
    const dome = new THREE.SphereGeometry(0.47, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1.0, 1.18, 1.0);
    dome.translate(0, -0.34, 0);

    const ring = new THREE.TorusGeometry(0.475, 0.032, 6, 16);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, -0.34, 0);

    return mergeParts([
      cyl(0.50, 0.52, 0.16, 10, 0, -0.42, 0),
      dome,
      ring,
      // Lanternim no topo
      cyl(0.14, 0.16, 0.18, 8, 0, 0.27, 0),
      cyl(0.02, 0.19, 0.16, 8, 0, 0.42, 0),
    ]);
  })();

  // 10. Claraboia inclinada de museu/expedição
  lib.av_crown_skylight = (() => {
    const slope = makeSlantedBlock(0.96, 0.82, 0.92, 0.24);
    slope.translate(0, 0.04, 0);

    const parts = [
      box(1.0, 0.16, 0.98, 0, -0.42, 0),
      slope,
      // Costelas estruturais inclinadas acompanhando a claraboia
      ...[-0.36, 0.0, 0.36].map((zOff) => {
        const rib = makeSlantedBlock(0.98, 0.86, 0.07, 0.26);
        rib.translate(0, 0.05, zOff);
        return rib;
      }),
      // Platibanda traseira no lado alto (+X)
      box(0.12, 0.94, 0.98, 0.44, 0.03, 0),
    ];
    return mergeParts(parts);
  })();

  // 11. Mirante/farol com globo metálico
  lib.av_crown_lighthouse = (() => {
    const ringA = new THREE.TorusGeometry(0.24, 0.032, 6, 16);
    ringA.translate(0, 0.16, 0);

    const ringB = new THREE.TorusGeometry(0.24, 0.032, 6, 16);
    ringB.rotateY(Math.PI / 2);
    ringB.translate(0, 0.16, 0);

    const ringEq = new THREE.TorusGeometry(0.25, 0.028, 6, 16);
    ringEq.rotateX(Math.PI / 2);
    ringEq.translate(0, 0.16, 0);

    return mergeParts([
      // Galeria inferior do farol
      cyl(0.46, 0.50, 0.18, 8, 0, -0.41, 0, Math.PI / 8),
      cyl(0.32, 0.36, 0.28, 8, 0, -0.18, 0, Math.PI / 8),
      // 4 montantes abertos da lanterna
      box(0.06, 0.30, 0.06, -0.22, -0.16, -0.22),
      box(0.06, 0.30, 0.06, 0.22, -0.16, -0.22),
      box(0.06, 0.30, 0.06, -0.22, -0.16, 0.22),
      box(0.06, 0.30, 0.06, 0.22, -0.16, 0.22),
      // Globo metálico de expedição + agulha
      ringA,
      ringB,
      ringEq,
      cyl(0.015, 0.045, 0.18, 6, 0, 0.41, 0),
    ]);
  })();

  // === VEGETAÇÃO E DETALHES ===

  // 12. Copa orgânica / jardim de terraço (sempre renderizada com verdes oliva/musgo)
  lib.av_terrace_garden = mergeParts([
    ico(0.30, 0.0, -0.12, 0.0, 1.38, 0.78, 1.38),
    ico(0.24, -0.24, -0.16, 0.16, 1.24, 0.74, 1.18),
    ico(0.25, 0.24, -0.14, -0.14, 1.22, 0.76, 1.20),
    ico(0.21, -0.16, 0.12, -0.16, 1.15, 0.84, 1.15),
    ico(0.22, 0.16, 0.16, 0.12, 1.12, 0.86, 1.12),
    ico(0.18, 0.0, 0.30, 0.0, 1.05, 0.82, 1.05),
  ]);

  // 13. Espelho d'água / cascata para marcos
  lib.av_water_basin = mergeParts([
    // Borda de pedra do espelho d'água
    box(1.0, 0.24, 0.12, 0, -0.38, 0.44),
    box(1.0, 0.24, 0.12, 0, -0.38, -0.44),
    box(0.12, 0.24, 0.88, -0.44, -0.38, 0),
    box(0.12, 0.24, 0.88, 0.44, -0.38, 0),
    // Fundo escalonado de cascata
    box(0.84, 0.14, 0.84, 0, -0.43, 0),
    box(0.64, 0.34, 0.36, 0, -0.19, -0.22),
    box(0.56, 0.36, 0.22, 0, 0.16, -0.34),
  ]);

  // 14. Grande cúpula de cobre oxidado fendida/nervurada (obra-prima av_5b)
  lib.av_observatory_dome = (() => {
    const parts = [
      cyl(0.51, 0.53, 0.16, 16, 0, -0.42, 0),
    ];

    // Dois hemisférios ligeiramente afastados formando a fenda do telescópio
    const leftShell = new THREE.SphereGeometry(0.47, 12, 8, Math.PI * 0.56, Math.PI * 0.88, 0, Math.PI / 2);
    leftShell.scale(1.0, 1.24, 1.0);
    leftShell.translate(-0.025, -0.34, 0);
    parts.push(leftShell);

    const rightShell = new THREE.SphereGeometry(0.47, 12, 8, -Math.PI * 0.44, Math.PI * 0.88, 0, Math.PI / 2);
    rightShell.scale(1.0, 1.24, 1.0);
    rightShell.translate(0.025, -0.34, 0);
    parts.push(rightShell);

    // Nervuras meridionais + molduras da fenda
    for (const rot of [-0.14, 0.14, Math.PI * 0.32, -Math.PI * 0.32, Math.PI * 0.65, -Math.PI * 0.65]) {
      const rib = new THREE.TorusGeometry(0.48, 0.026, 6, 18, Math.PI);
      rib.scale(1.0, 1.24, 1.0);
      rib.rotateY(rot);
      rib.translate(0, -0.34, 0);
      parts.push(rib);
    }

    const baseRing = new THREE.TorusGeometry(0.49, 0.036, 6, 20);
    baseRing.rotateX(Math.PI / 2);
    baseRing.translate(0, -0.34, 0);
    parts.push(baseRing);

    // Anel superior do mirante
    parts.push(cyl(0.18, 0.22, 0.16, 12, 0, 0.32, 0));
    parts.push(cyl(0.14, 0.16, 0.10, 12, 0, 0.45, 0));

    return mergeParts(parts);
  })();
}

function pickWeighted(rng, entries) {
  let total = 0;
  for (let i = 0; i < entries.length; i++) total += entries[i].w;
  let roll = rng() * total;
  for (let i = 0; i < entries.length; i++) {
    roll -= entries[i].w;
    if (roll <= 0) return entries[i].key;
  }
  return entries[entries.length - 1].key;
}

/**
 * Obra-Prima Tier 5A: Jardins Suspensos Escalonados
 * Pirâmide de 3–4 terraços em arenito, jardins densos em cada nível,
 * escadaria frontal e espelho d'água/cascata ciano descendo no eixo central.
 */
function buildHangingGardensWonder(placeLocal, w, d, h, deckY, padH, pal, idx, mats) {
  const { solidMat, facadeMat, foliageMat, glowMat } = mats;
  const copperMain = pal.roofPalette?.[0] || pal.crownColor;
  const timberCol = pal.timberColor;
  const lightStone = pal.steelLightColor;
  const oliveA = pal.foliageColor;
  const oliveB = pal.cypressColor;

  const minSpan = Math.min(w, d);
  const crownH = clamp(minSpan * 0.24, 1.15, 2.25);
  const availH = Math.max(8.5, h - padH - crownH);

  // Base monumental com escadaria frontal (+Z)
  const baseH = clamp(minSpan * 0.34, 1.25, 2.55);
  placeLocal("av_base_steps", "solid", solidMat, 0, deckY + baseH / 2, 0, w, baseH, d, 0, pal.podiumColor, idx);

  // 4 terraços escalonados em pirâmide
  const levels = [
    { fracW: 0.90, fracD: 0.88, fracH: 0.31, zOff: -0.04, geo: "av_terrace_slab" },
    { fracW: 0.72, fracD: 0.70, fracH: 0.28, zOff: -0.09, geo: "av_terrace_slab" },
    { fracW: 0.54, fracD: 0.52, fracH: 0.24, zOff: -0.14, geo: "av_chamfer_body" },
    { fracW: 0.36, fracD: 0.36, fracH: 0.17, zOff: -0.18, geo: "av_mirante_drum" },
  ];

  const stackAvail = Math.max(6.2, availH - baseH);
  let curY = deckY + baseH;

  for (let i = 0; i < levels.length; i++) {
    const lv = levels[i];
    const lw = w * lv.fracW;
    const ld = d * lv.fracD;
    const lh = stackAvail * lv.fracH;
    const lz = d * lv.zOff;

    placeLocal(lv.geo, "facade_aventura", facadeMat, 0, curY + lh / 2, lz, lw, lh, ld, 0, i % 2 === 0 ? pal.bodyColor : lightStone, idx);

    // Cornija clara de arremate do terraço
    const trimH = 0.18;
    placeLocal("cornice_slab", "solid", solidMat, 0, curY + lh + trimH / 2, lz, lw * 1.02, trimH, ld * 1.02, 0, lightStone);

    const topY = curY + lh + trimH;

    // Jardins suspensos densos em cada terraço (verdes oliva/musgo naturais)
    const bushScale = clamp(minSpan * (0.14 - i * 0.018), 0.36, 0.95);
    const edgeX = lw * 0.42;
    const edgeZ = ld * 0.40;
    const gardenSpots = [
      [-edgeX, lz + edgeZ, 0.0],
      [edgeX, lz + edgeZ, 0.6],
      [-edgeX, lz - edgeZ * 0.85, 1.2],
      [edgeX, lz - edgeZ * 0.85, 1.8],
    ];
    for (let g = 0; g < gardenSpots.length; g++) {
      const [gx, gz, rot] = gardenSpots[g];
      const fCol = (i + g) % 2 === 0 ? oliveA : oliveB;
      placeLocal("av_terrace_garden", "foliage", foliageMat, gx, topY + bushScale * 0.38, gz, bushScale * 1.25, bushScale * 0.86, bushScale * 1.15, rot, fCol);
    }

    // Degrau de cascata ciano descendo no eixo central (+Z)
    if (i < 3) {
      const basinW = clamp(lw * 0.24, 0.62, 1.45);
      const basinD = clamp(ld * 0.22, 0.55, 1.25);
      const basinZ = lz + ld * 0.50 + basinD * 0.20;
      placeLocal("av_water_basin", "solid", solidMat, 0, curY + lh * 0.52, basinZ, basinW, lh * 0.96, basinD, 0, lightStone);
      // Lâmina d'água ciano suave
      placeLocal("box", "glow", glowMat, 0, curY + lh * 0.54, basinZ + basinD * 0.14, basinW * 0.52, lh * 0.94, 0.08, 0, WATER_CYAN_COLOR);
      placeLocal("box", "glow", glowMat, 0, curY + 0.12, basinZ + basinD * 0.06, basinW * 0.72, 0.08, basinD * 0.68, 0, WATER_CYAN_COLOR);
    }

    curY = topY;
  }

  // Espelho d'água frontal no embasamento (+Z)
  const poolW = w * 0.34;
  const poolD = d * 0.22;
  placeLocal("av_water_basin", "solid", solidMat, 0, deckY + baseH + 0.16, d * 0.36, poolW, 0.32, poolD, 0, lightStone);
  placeLocal("box", "glow", glowMat, 0, deckY + baseH + 0.18, d * 0.37, poolW * 0.78, 0.08, poolD * 0.72, 0, WATER_CYAN_COLOR);

  // Santuário superior: pérgola de madeira + lanterna de topo
  const topW = w * 0.36;
  const topD = d * 0.36;
  const topZ = d * -0.18;
  placeLocal("av_crown_pergola", "solid", solidMat, 0, curY + crownH * 0.50, topZ, topW * 1.06, crownH, topD * 1.06, 0, timberCol, idx);
  placeLocal("av_crown_copper_dome", "solid", solidMat, 0, curY + crownH + crownH * 0.32, topZ, topW * 0.64, crownH * 0.64, topD * 0.64, 0, copperMain);
  placeLocal("box", "glow", glowMat, 0, curY + crownH * 0.62, topZ, topW * 0.18, crownH * 0.24, topD * 0.18, 0, pal.accentColor);

  return curY + crownH * 1.64 - GROUND_TOP_Y;
}

/**
 * Obra-Prima Tier 5B: Grande Observatório do Explorador
 * Pódio em escadaria + rotunda escalonada de pedra clara + grande cúpula
 * de cobre oxidado fendida/nervurada com mirante luminoso e jardins laterais.
 */
function buildExplorerObservatoryWonder(placeLocal, w, d, h, deckY, padH, pal, idx, mats) {
  const { solidMat, metalMat, facadeMat, foliageMat, glowMat } = mats;
  const copperMain = pal.roofPalette?.[0] || pal.crownColor;
  const copperLight = pal.roofPalette?.[1] || pal.crownColor;
  const timberCol = pal.timberColor;
  const lightStone = pal.steelLightColor;
  const oliveA = pal.foliageColor;
  const oliveB = pal.cypressColor;

  const minSpan = Math.min(w, d);
  const domeW = minSpan * 0.62;
  const domeH = clamp(domeW * 0.72, 2.2, 4.2);
  const beaconH = clamp(domeW * 0.28, 0.85, 1.55);
  const baseH = clamp(minSpan * 0.32, 1.2, 2.4);

  const rotAvail = Math.max(6.8, h - padH - baseH - domeH - beaconH);

  // Pódio monumental em escadaria + arcada perimetral
  placeLocal("av_base_steps", "solid", solidMat, 0, deckY + baseH * 0.50, 0, w, baseH, d, 0, pal.podiumColor, idx);
  const plinthTop = deckY + baseH;

  // Alas laterais baixas com pérgolas e jardins naturais
  const wingH = clamp(rotAvail * 0.32, 1.8, 3.6);
  const wingW = w * 0.24;
  const wingD = d * 0.64;
  for (const side of [-1, 1]) {
    const wxOff = side * w * 0.36;
    placeLocal("av_base_arcade", "solid", solidMat, wxOff, plinthTop + wingH / 2, 0, wingW, wingH, wingD, 0, pal.bodyColor, idx);
    placeLocal("av_crown_pergola", "solid", solidMat, wxOff, plinthTop + wingH + 0.42, -wingD * 0.16, wingW * 0.94, 0.84, wingD * 0.52, 0, timberCol);
    // Jardins laterais em verde oliva/musgo
    const gScale = clamp(minSpan * 0.14, 0.44, 0.92);
    placeLocal("av_terrace_garden", "foliage", foliageMat, wxOff, plinthTop + wingH + gScale * 0.34, wingD * 0.28, gScale * 1.15, gScale * 0.82, gScale * 1.10, side * 0.5, side < 0 ? oliveA : oliveB);
    placeLocal("av_terrace_garden", "foliage", foliageMat, side * w * 0.38, plinthTop + gScale * 0.38, d * 0.36, gScale * 1.10, gScale * 0.80, gScale * 1.10, side * 1.2, side < 0 ? oliveB : oliveA);
  }

  // Rotunda escalonada de pedra clara (2 estágios)
  const lowerRotW = minSpan * 0.74;
  const lowerRotH = rotAvail * 0.56;
  placeLocal("av_chamfer_body", "facade_aventura", facadeMat, 0, plinthTop + lowerRotH / 2, 0, lowerRotW, lowerRotH, lowerRotW, 0, lightStone, idx);

  const midY = plinthTop + lowerRotH;
  placeLocal("cornice_slab", "solid", solidMat, 0, midY + 0.14, 0, lowerRotW * 1.04, 0.28, lowerRotW * 1.04, 0, pal.bodyColor);

  const upperRotW = domeW * 0.96;
  const upperRotH = rotAvail * 0.44;
  placeLocal("av_mirante_drum", "facade_aventura", facadeMat, 0, midY + 0.28 + upperRotH / 2, 0, upperRotW, upperRotH, upperRotW, 0, lightStone, idx);

  const domeBaseY = midY + 0.28 + upperRotH;

  // Grande cúpula de cobre oxidado fendida/nervurada
  placeLocal("av_observatory_dome", "solid", solidMat, 0, domeBaseY + domeH / 2, 0, domeW, domeH, domeW, 0, copperMain, idx);
  // Realce metálico sutil na base da cúpula
  placeLocal("cornice_slab", "metal", metalMat, 0, domeBaseY + 0.12, 0, domeW * 1.03, 0.22, domeW * 1.03, 0, copperLight);

  // Mirante luminoso no topo
  const beaconBaseY = domeBaseY + domeH * 0.86;
  placeLocal("av_crown_lighthouse", "metal", metalMat, 0, beaconBaseY + beaconH / 2, 0, domeW * 0.42, beaconH, domeW * 0.42, 0, pal.goldColor);
  placeLocal("box", "glow", glowMat, 0, beaconBaseY + beaconH * 0.36, 0, domeW * 0.15, beaconH * 0.24, domeW * 0.15, 0, pal.accentColor);

  // Lanterna de entrada frontal
  placeLocal("box", "glow", glowMat, 0, plinthTop + 0.45, lowerRotW * 0.48, 0.22, 0.28, 0.12, 0, pal.accentColor);

  return beaconBaseY + beaconH - GROUND_TOP_Y;
}

/**
 * Montagem S-tier do distrito Aventura:
 * - Tiers 1 a 4: Camadas Combinatórias (Base × Corpo em 1–3 estágios × Coroa × Acento) guiadas pelo DNA.
 * - Tier 5 / Marcos (`fp >= 5` ou `isLandmark && fp >= 4`): 2 Obras-Primas Autorais (`av_5a`, `av_5b`).
 */
export function buildAventuraBuilding(ctx) {
  const {
    fp,
    rawH,
    wx,
    wz,
    lotW,
    lotD,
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

  const tier = clamp(Math.round(fp), 1, 5);
  const h = shapeCityHeight(rawH);
  const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);

  const solidMat = cityMaterials.solidMat;
  const metalMat = cityMaterials.metalMat || solidMat;
  const facadeMat = cityMaterials.facadeMaterials.aventura || solidMat;
  const foliageMat = cityMaterials.foliageMat || solidMat;
  const glowMat = cityMaterials.accentGlowMat;
  const mats = { solidMat, metalMat, facadeMat, foliageMat, glowMat };

  const nat = bp?.dna_naturalidade ?? 0.5;
  const orn = bp?.dna_ornamentacao ?? 0.5;
  const mod = bp?.dna_modernidade ?? 0.5;

  const dLot = lotD || lotW;
  const w = lotW * (tier >= 4 ? 0.96 : tier >= 2 ? 0.93 : 0.90);
  const d = dLot * (tier >= 4 ? 0.96 : tier >= 2 ? 0.93 : 0.90);
  const minSpan = Math.min(w, d);

  // Soco de assentamento no terreno
  const padH = 0.14 + tier * 0.03;
  placeLocal("box", "solid", solidMat, 0, GROUND_TOP_Y + padH / 2, 0, lotW * 1.01, padH, dLot * 1.01, 0, pal.podiumColor, idx);
  const deckY = GROUND_TOP_Y + padH;

  // === TIER 5 / MARCOS (2 Obras-Primas Autorais) ===
  if (tier >= 5 || (isLandmark && tier >= 4)) {
    const wonderId =
      arch?.id === "av_5a" || arch?.id === "av_5b"
        ? arch.id
        : rng() < 0.5
          ? "av_5a"
          : "av_5b";

    if (wonderId === "av_5a") {
      return buildHangingGardensWonder(placeLocal, w, d, h, deckY, padH, pal, idx, mats);
    }
    return buildExplorerObservatoryWonder(placeLocal, w, d, h, deckY, padH, pal, idx, mats);
  }

  // === TIERS 1 A 4 — CAMADAS COMBINATÓRIAS GUIADAS PELO DNA ===
  const copperMain = pal.roofPalette?.[0] || pal.crownColor;
  const copperLight = pal.roofPalette?.[1] || COPPER_POLISHED_COLOR;
  const timberCol = pal.timberColor;
  const lightStone = pal.steelLightColor;
  const oliveA = pal.foliageColor;
  const oliveB = pal.cypressColor;

  // 1) Base (altura física proporcional a minSpan, nunca esticada com h)
  const baseKey = pickWeighted(rng, [
    { key: "av_base_terrace", w: 0.9 + nat * 1.6 },
    { key: "av_base_arcade", w: 0.8 + orn * 1.5 },
    { key: "av_base_steps", w: 0.7 + (tier >= 3 ? 0.9 : 0.2) + mod * 0.5 },
  ]);
  const baseH = clamp(minSpan * lerp(0.32, 0.44, rng()), 0.48, tier >= 3 ? 1.85 : 1.15);
  placeLocal(baseKey, "solid", solidMat, 0, deckY + baseH / 2, 0, w, baseH, d, 0, pal.podiumColor, idx);

  // Vegetação na base se for embasamento com floreiras e naturalidade permitir
  if (useFoliage && baseKey === "av_base_terrace" && rng() < 0.45 + nat * 0.5) {
    const gSc = clamp(minSpan * 0.16, 0.24, 0.56);
    for (const sx of [-1, 1]) {
      placeLocal("av_terrace_garden", "foliage", foliageMat, sx * w * 0.34, deckY + baseH * 0.76 + gSc * 0.25, d * 0.40, gSc * 1.1, gSc * 0.78, gSc * 0.9, sx, sx < 0 ? oliveA : oliveB);
    }
  }

  // 2) Coroa escolhida deterministicamente pelo DNA (altura proporcional ao topo)
  const crownKey = pickWeighted(rng, [
    { key: "av_crown_pergola", w: 0.7 + nat * 1.9 },
    { key: "av_crown_copper_dome", w: 0.6 + orn * 1.8 },
    { key: "av_crown_skylight", w: 0.6 + mod * 1.9 },
    { key: "av_crown_lighthouse", w: (tier >= 2 ? 0.75 : 0.25) + orn * 0.5 + mod * 0.5 },
  ]);

  // 3) Divisão do corpo em 1–3 estágios escalonados (nunca torre fina tipo chaminé)
  let stageCount = 1;
  if (tier === 1) {
    stageCount = h > 4.2 ? 2 : 1;
  } else if (tier === 2) {
    stageCount = h > 5.4 ? 2 : rng() < 0.55 ? 2 : 1;
  } else {
    stageCount = h > 10.0 ? 3 : 2;
  }

  // Limita proporção vertical máxima em relação ao lote para evitar efeito "chaminé"
  const maxNaturalH = Math.max(h, baseH + 1.4);
  const cappedH = Math.min(maxNaturalH, minSpan * (tier === 1 ? 4.4 : tier === 2 ? 4.8 : 5.2));
  const estTopFactor = stageCount === 3 ? 0.60 : stageCount === 2 ? 0.74 : 0.90;
  const estTopSpan = minSpan * estTopFactor;

  const crownFactor =
    crownKey === "av_crown_copper_dome"
      ? 0.58
      : crownKey === "av_crown_lighthouse"
        ? 0.64
        : crownKey === "av_crown_skylight"
          ? 0.42
          : 0.36;
  const crownH = clamp(estTopSpan * crownFactor, 0.42, tier >= 3 ? 2.15 : 1.35);

  const bodyBudget = Math.max(1.25, cappedH - padH - baseH - crownH);
  const stageHeightFracs =
    stageCount === 3
      ? [0.42, 0.34, 0.24]
      : stageCount === 2
        ? [0.58, 0.42]
        : [1.0];

  const stageScaleFracs =
    stageCount === 3
      ? [0.92, 0.74, 0.56]
      : stageCount === 2
        ? [0.92, 0.72]
        : [0.90];

  let curY = deckY + baseH;
  let lastW = w * 0.90;
  let lastD = d * 0.90;
  let lastOffX = 0;
  let lastOffZ = 0;

  for (let s = 0; s < stageCount; s++) {
    const sh = bodyBudget * stageHeightFracs[s];
    const sw = w * stageScaleFracs[s];
    const sd = d * stageScaleFracs[s];
    const isTopStage = s === stageCount - 1;

    // Escolha do módulo de corpo por estágio
    const bodyKey = pickWeighted(rng, [
      { key: "av_terrace_slab", w: 1.2 + nat * 0.8 },
      { key: "av_chamfer_body", w: 0.9 + orn * 0.9 + mod * 0.4 },
      { key: "av_l_body", w: s === 0 && tier >= 2 ? 0.85 + nat * 0.7 : 0.15 },
      { key: "av_mirante_drum", w: isTopStage && stageCount >= 2 ? 1.1 + orn * 0.8 : 0.25 },
    ]);

    // Pequeno recuo assimétrico no eixo -Z em estágios superiores para abrir terraço frontal
    const offX = bodyKey === "av_l_body" ? 0 : s > 0 ? (rng() - 0.5) * (w - sw) * 0.22 : 0;
    const offZ = s > 0 ? -(d - sd) * 0.18 : 0;

    const stageCol = s % 2 === 1 && rng() < 0.45 ? lightStone : pal.bodyColor;
    placeLocal(bodyKey, "facade_aventura", facadeMat, offX, curY + sh / 2, offZ, sw, sh, sd, 0, stageCol, idx);

    // Friso de pedra clara entre estágios
    const trimH = clamp(sh * 0.06, 0.08, 0.18);
    placeLocal("cornice_slab", "solid", solidMat, offX, curY + sh + trimH / 2, offZ, sw * 1.02, trimH, sd * 1.02, 0, lightStone);

    const stageTopY = curY + sh + trimH;

    // Terraços verdes reais nos recuos entre níveis (e no pátio do corpo em L)
    if (useFoliage && (s < stageCount - 1 || bodyKey === "av_l_body")) {
      const foliageChance = clamp(0.45 + nat * 0.52, 0.35, 0.98);
      const gScale = clamp(Math.min(sw, sd) * 0.22, 0.24, 0.68);

      if (bodyKey === "av_l_body" && rng() < foliageChance) {
        // Jardim no pátio aberto (+X, +Z) do corpo em L
        placeLocal("av_terrace_garden", "foliage", foliageMat, offX + sw * 0.24, curY + gScale * 0.34, offZ + sd * 0.24, gScale * 1.35, gScale * 0.90, gScale * 1.35, s * 0.7, oliveA);
      }

      if (s < stageCount - 1 && rng() < foliageChance) {
        const nextSw = w * stageScaleFracs[s + 1];
        const ledgeX = (sw + nextSw) * 0.25;
        const ledgeZ = sd * 0.38;
        placeLocal("av_terrace_garden", "foliage", foliageMat, offX - ledgeX * 0.72, stageTopY + gScale * 0.32, offZ + ledgeZ, gScale * 1.15, gScale * 0.78, gScale * 1.05, s * 1.1, oliveA);
        if (nat > 0.35 || tier >= 3) {
          placeLocal("av_terrace_garden", "foliage", foliageMat, offX + ledgeX * 0.72, stageTopY + gScale * 0.32, offZ + ledgeZ, gScale * 1.10, gScale * 0.74, gScale * 1.00, s * 1.9, oliveB);
        }
      }
    }

    curY = stageTopY;
    lastW = sw;
    lastD = sd;
    lastOffX = offX;
    lastOffZ = offZ;
  }

  // 4) Coroa com material coerente à direção de arte
  const crownW = lastW * (crownKey === "av_crown_lighthouse" ? 0.84 : 0.98);
  const crownD = lastD * (crownKey === "av_crown_lighthouse" ? 0.84 : 0.98);

  if (crownKey === "av_crown_pergola") {
    placeLocal("av_crown_pergola", "solid", solidMat, lastOffX, curY + crownH / 2, lastOffZ, crownW, crownH, crownD, 0, timberCol, idx);
    // Jardim de cobertura sob a pérgola
    if (useFoliage && rng() < 0.55 + nat * 0.40) {
      const gSc = clamp(Math.min(crownW, crownD) * 0.28, 0.22, 0.58);
      placeLocal("av_terrace_garden", "foliage", foliageMat, lastOffX - crownW * 0.22, curY + gSc * 0.30, lastOffZ + crownD * 0.16, gSc * 1.15, gSc * 0.76, gSc * 1.1, 0.4, oliveA);
      placeLocal("av_terrace_garden", "foliage", foliageMat, lastOffX + crownW * 0.22, curY + gSc * 0.30, lastOffZ - crownD * 0.14, gSc * 1.05, gSc * 0.72, gSc * 1.0, 1.3, oliveB);
    }
  } else if (crownKey === "av_crown_copper_dome") {
    const domeCol = mod > 0.65 ? copperLight : copperMain;
    placeLocal("av_crown_copper_dome", "solid", solidMat, lastOffX, curY + crownH / 2, lastOffZ, crownW, crownH, crownD, 0, domeCol, idx);
    // Pequeno ponto de luz âmbar no lanternim (regra 70/20/10)
    if (tier >= 2) {
      placeLocal("box", "glow", glowMat, lastOffX, curY + crownH * 0.76, lastOffZ, crownW * 0.14, crownH * 0.16, crownD * 0.14, 0, pal.accentColor);
    }
  } else if (crownKey === "av_crown_skylight") {
    const skyMat = mod > 0.55 ? metalMat : solidMat;
    const skyKey = mod > 0.55 ? "metal" : "solid";
    placeLocal("av_crown_skylight", skyKey, skyMat, lastOffX, curY + crownH / 2, lastOffZ, crownW, crownH, crownD, 0, copperLight, idx);
  } else {
    // av_crown_lighthouse
    placeLocal("av_crown_lighthouse", "metal", metalMat, lastOffX, curY + crownH / 2, lastOffZ, crownW, crownH, crownD, 0, mod > 0.6 ? COPPER_POLISHED_COLOR : pal.goldColor, idx);
    placeLocal("box", "glow", glowMat, lastOffX, curY + crownH * 0.36, lastOffZ, crownW * 0.16, crownH * 0.20, crownD * 0.16, 0, pal.accentColor);
  }

  // Acento discreto de entrada (lanterna âmbar única na fachada frontal)
  if (tier >= 2 && rng() < 0.65) {
    placeLocal("box", "glow", glowMat, 0, deckY + baseH * 0.72, d * 0.49, 0.12, 0.16, 0.08, 0, pal.accentColor);
  }

  return curY + crownH - GROUND_TOP_Y;
}

export const AVENTURA_MODULE = {
  key: "aventura",
  config: AVENTURA_CONFIG,
  generateFacade: generateAventuraFacade,
  buildGeometries: buildAventuraGeometries,
  buildBuilding: buildAventuraBuilding,
};
