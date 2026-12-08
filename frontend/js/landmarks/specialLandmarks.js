import * as THREE from "three";
import { box, cyl, ico, mergeParts } from "../core/primitives.js";
import { GROUND_TOP_Y, makeLocalPlacer } from "../core/instancing.js";

/**
 * Geometrias exclusivas para Marcos Especiais (Jogo #1 da Conta, Franquias Lendárias, Maravilhas)
 * Todas as peças seguem o padrão y ∈ [-0.5, +0.5] para placeLocal.
 */
export function buildLandmarkGeometries(lib) {
  // Coroa Soberana Flutuante para o Jogo #1 mais jogado de toda a biblioteca do jogador
  lib.lm_apex_crown = (() => {
    const outerRing = new THREE.TorusGeometry(0.46, 0.036, 8, 28);
    outerRing.rotateX(Math.PI / 2);
    outerRing.translate(0, -0.18, 0);

    const innerRing = new THREE.TorusGeometry(0.30, 0.028, 6, 22);
    innerRing.rotateX(Math.PI / 2);
    innerRing.rotateY(0.4);
    innerRing.translate(0, 0.04, 0);

    const parts = [outerRing, innerRing];
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const fin = cyl(0.015, 0.075, 0.56, 4, Math.cos(ang) * 0.42, 0.06, Math.sin(ang) * 0.42);
      parts.push(fin);
    }
    return mergeParts(parts);
  })();

  lib.lm_apex_beacon = mergeParts([
    ico(0.24, 0, 0, 0, 0.85, 1.45, 0.85),
    cyl(0.035, 0.09, 0.96, 6, 0, 0, 0),
  ]);

  // Plinto honorário dourado na base do Jogo #1 da conta
  lib.lm_honor_plinth = mergeParts([
    box(1.05, 0.30, 1.05, 0, -0.35, 0),
    box(0.14, 0.92, 0.14, -0.48, -0.04, 0.48),
    box(0.14, 0.92, 0.14, 0.48, -0.04, 0.48),
    box(0.14, 0.92, 0.14, -0.48, -0.04, -0.48),
    box(0.14, 0.92, 0.14, 0.48, -0.04, -0.48),
  ]);
}

/**
 * Analisa toda a lista de prédios antes da construção da cidade para:
 * 1) Identificar o Jogo #1 mais jogado da conta (Apex Monument);
 * 2) Garantir unicidade de Maravilhas 5x5 por distrito (evitando 2 planetários colados, etc.);
 * 3) Permitir overrides futuros por `appid` famoso sem poluir os builders de distrito.
 */
export function createLandmarkResolver(buildings) {
  let topIdx = -1;
  let topHours = -1;

  for (let i = 0; i < buildings.length; i++) {
    const hrs = Number(buildings[i].hours || 0);
    if (hrs > topHours) {
      topHours = hrs;
      topIdx = i;
    }
  }

  // Controle de maravilhas 5x5 únicas por distrito (a 1ª ocorrência leva a maravilha A, a 2ª leva B)
  const usedTier5Variants = new Map();

  function pickUniqueWonderVariant(district, arch, pool) {
    if (!pool || pool.length < 2) return arch;
    const seen = usedTier5Variants.get(district) || new Set();
    if (!seen.has(arch.id)) {
      seen.add(arch.id);
      usedTier5Variants.set(district, seen);
      return arch;
    }
    const unused = pool.find((item) => !seen.has(item.id));
    if (unused) {
      seen.add(unused.id);
      usedTier5Variants.set(district, seen);
      return unused;
    }
    return arch;
  }

  /**
   * Decora ou substitui um prédio caso ele seja um Marco Especial.
   * Retorna metadados extras (`specialBadge`, `extraHeight`).
   */
  function decorateLandmarkIfApplicable(ctx) {
    const { idx, fp, renderedH, wx, wz, lotW, rotY, pal, cityMaterials, placePart } = ctx;
    if (idx !== topIdx || topHours <= 0) {
      return null;
    }

    const placeLocal = makeLocalPlacer(placePart, wx, wz, rotY);
    const metalMat = cityMaterials.metalMat || cityMaterials.solidMat;
    const glowMat = cityMaterials.accentGlowMat;
    const gold = new THREE.Color("#f5c451");

    // 1. Plinto de honra nos 4 cantos do lote do Jogo #1 da conta
    const plinthH = 0.42 + fp * 0.08;
    placeLocal(
      "lm_honor_plinth",
      "metal",
      metalMat,
      0,
      GROUND_TOP_Y + plinthH / 2,
      0,
      lotW * 1.03,
      plinthH,
      lotW * 1.03,
      0,
      gold
    );

    // 2. Coroa Soberana & Cristal Apex pairando no topo do prédio #1 da cidade
    const crownSpan = Math.max(1.15, lotW * 0.44);
    const crownH = Math.max(1.1, crownSpan * 0.62);
    const crownCenterY = GROUND_TOP_Y + renderedH + crownH * 0.62;

    placeLocal(
      "lm_apex_crown",
      "metal",
      metalMat,
      0,
      crownCenterY,
      0,
      crownSpan,
      crownH,
      crownSpan,
      0,
      gold
    );
    placeLocal(
      "lm_apex_beacon",
      "glow",
      glowMat,
      0,
      crownCenterY + crownH * 0.16,
      0,
      crownSpan * 0.56,
      crownH * 1.05,
      crownSpan * 0.56,
      0.4,
      pal.accentColor || gold
    );

    return {
      specialBadge: "★ Marco #1 da Conta",
      totalHeight: renderedH + crownH * 1.25,
    };
  }

  return {
    topBuildingIndex: topIdx,
    pickUniqueWonderVariant,
    decorateLandmarkIfApplicable,
  };
}
