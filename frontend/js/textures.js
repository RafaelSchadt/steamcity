import * as THREE from "three";
import { DISTRICT_CONFIG, DISTRICT_KEYS, getDistrictModule } from "./districts/registry.js";
import { HOUSE_CELL, HOUSE_CELL_COUNT } from "./districts/indie.js";
import { clamp, lerp, mulberry32 } from "./utils.js";

// Cache persistente de texturas Canvas 2D na GPU para evitar travadas ao alternar toggles (Backlog/Ruído)
const FACADE_TEXTURE_CACHE = new Map();
const HOUSE_TEXTURE_CACHE = new Map();
let ROOF_TILE_CACHE = null;
const MAX_FACADE_CACHE_ENTRIES = 24;

function computeEffectiveEmissive(climateState) {
  const lum = climateState?.lum ?? 0.5;
  const nightFactor = clamp((0.66 - lum) / 0.44, 0, 1);
  return {
    windows: 0.02 + nightFactor * nightFactor * 1.48,
    accents: lerp(0.42, 1.55, nightFactor),
  };
}

export function drawGlassPane(aCtx, rCtx, x, y, w, h, glassHex, isModern) {
  const grad = aCtx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, isModern ? "#3a5470" : "#2e3d4f");
  grad.addColorStop(0.38, glassHex);
  grad.addColorStop(1, "#121a26");
  aCtx.fillStyle = grad;
  aCtx.fillRect(x, y, w, h);

  rCtx.fillStyle = isModern ? "rgb(28,28,28)" : "rgb(52,52,52)";
  rCtx.fillRect(x, y, w, h);
}

function generateFallbackFacade(style, palette, bp, rng, aCtx, eCtx, rCtx, size, wallRough) {
  const det = bp?.dna_deterioracao ?? 0.2;
  const orn = bp?.dna_ornamentacao ?? 0.5;

  const specMap = {
    terrace_warm: { cols: 5, rows: 6, litFloor: 0.48, modern: false },
    tech_grid: { cols: 6, rows: 8, litFloor: 0.52, modern: true },
    cozy_village: { cols: 4, rows: 5, litFloor: 0.55, modern: false },
    artdeco_vertical: { cols: 6, rows: 7, litFloor: 0.46, modern: true },
    aero_ribbons: { cols: 6, rows: 8, litFloor: 0.50, modern: true },
  };
  const spec = specMap[style] || specMap.tech_grid;
  const cw = size / spec.cols;
  const rh = size / spec.rows;
  const litBase = clamp(spec.litFloor * (1 - det * 0.42), 0.08, 0.68);

  for (let r = 0; r < spec.rows; r++) {
    const y0 = r * rh;
    const spandrelH =
      style === "tech_grid" || style === "aero_ribbons" ? rh * 0.30 : rh * 0.34;

    aCtx.fillStyle = "rgba(255, 255, 255, 0.16)";
    aCtx.fillRect(0, y0, size, Math.max(3, spandrelH * 0.25));
    aCtx.fillStyle = "rgba(15, 23, 42, 0.22)";
    aCtx.fillRect(0, y0 + spandrelH - 3, size, 3);

    if (orn > 0.5 && r % 2 === 0) {
      aCtx.fillStyle = "rgba(255, 255, 255, 0.22)";
      aCtx.fillRect(0, y0 + 2, size, 2);
    }

    const floorLit = rng() < litBase;
    const spanStart = Math.floor(rng() * spec.cols);
    const spanLen = 1 + Math.floor(rng() * Math.max(2, Math.floor(spec.cols * 0.65)));
    const floorAlt = rng() < 0.24;

    if (style === "aero_ribbons" || style === "tech_grid") {
      const bandY = y0 + spandrelH * 0.72;
      const bandH = rh - spandrelH * 0.96;

      drawGlassPane(aCtx, rCtx, 0, bandY, size, bandH, palette.glass, true);

      for (let c = 0; c < spec.cols; c++) {
        const x0 = c * cw;
        const mullionW = style === "tech_grid" ? 5 : 4;
        aCtx.fillStyle = "#cfd6e0";
        aCtx.fillRect(x0, y0, mullionW, rh);
        rCtx.fillStyle = `rgb(${wallRough},${wallRough},${wallRough})`;
        rCtx.fillRect(x0, y0, mullionW, rh);

        const inSpan = ((c - spanStart + spec.cols) % spec.cols) < spanLen;
        if (floorLit && inSpan && rng() < 0.85) {
          eCtx.fillStyle = floorAlt ? palette.windowAlt : palette.window;
          eCtx.globalAlpha = 0.55 + rng() * 0.45;
          eCtx.fillRect(x0 + mullionW + 2, bandY + 3, cw - mullionW - 4, bandH - 6);
          eCtx.globalAlpha = 1;
        }
      }
      continue;
    }

    for (let c = 0; c < spec.cols; c++) {
      const x0 = c * cw;
      let padX = cw * 0.22;
      let padTop = spandrelH * 0.78;
      let padBot = rh * 0.14;

      if (style === "artdeco_vertical") {
        padX = cw * 0.28;
        padTop = rh * 0.16;
        padBot = rh * 0.12;
      } else if (style === "cozy_village") {
        padX = cw * 0.20;
        padTop = rh * 0.24;
        padBot = rh * 0.20;
      }

      const wx = x0 + padX;
      const wy = y0 + padTop;
      const ww = cw - padX * 2;
      const wh = rh - padTop - padBot;

      if (style === "artdeco_vertical") {
        aCtx.fillStyle = "rgba(255, 248, 220, 0.26)";
        aCtx.fillRect(x0 + 2, y0, 5, rh);
        aCtx.fillStyle = "rgba(15, 23, 42, 0.18)";
        aCtx.fillRect(x0 + 7, y0, 2, rh);
      }

      drawGlassPane(aCtx, rCtx, wx, wy, ww, wh, palette.glass, spec.modern);
      aCtx.fillStyle = "rgba(255,255,255,0.22)";
      aCtx.fillRect(wx - 2, wy + wh, ww + 4, 3);

      const inSpan = ((c - spanStart + spec.cols) % spec.cols) < spanLen;
      if (floorLit && inSpan && rng() < 0.8) {
        eCtx.fillStyle = floorAlt ? palette.windowAlt : palette.window;
        eCtx.globalAlpha = 0.6 + rng() * 0.4;
        eCtx.fillRect(wx + 2, wy + 2, Math.max(2, ww - 4), Math.max(2, wh - 4));
        eCtx.globalAlpha = 1;
      }
    }
  }
}

function getOrGenerateFacadeTextures(districtKey, bp, maxAnisotropy) {
  const mod = bp?.dna_modernidade ?? 0.5;
  const det = bp?.dna_deterioracao ?? 0.2;
  const orn = bp?.dna_ornamentacao ?? 0.5;

  const cacheSig = `${districtKey}|${Math.round(mod * 20)}|${Math.round(det * 20)}|${Math.round(orn * 20)}`;
  const hit = FACADE_TEXTURE_CACHE.get(cacheSig);
  if (hit) return hit;

  const districtMod = getDistrictModule(districtKey);
  const cfg = districtMod.config;
  const style = cfg.facadeStyle;
  const palette = cfg.palette;

  const size = 512;
  const albedoCanvas = document.createElement("canvas");
  const emissiveCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  albedoCanvas.width = emissiveCanvas.width = roughCanvas.width = size;
  albedoCanvas.height = emissiveCanvas.height = roughCanvas.height = size;

  const aCtx = albedoCanvas.getContext("2d");
  const eCtx = emissiveCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");

  const rng = mulberry32(style.split("").reduce((acc, ch) => acc * 37 + ch.charCodeAt(0), 23));

  const wallRough = Math.round(lerp(228, 128, mod));
  aCtx.fillStyle = "#d8dce3";
  aCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = `rgb(${wallRough},${wallRough},${wallRough})`;
  rCtx.fillRect(0, 0, size, size);

  if (districtMod.generateFacade) {
    districtMod.generateFacade(palette, bp, rng, aCtx, eCtx, rCtx, size, wallRough, { drawGlassPane });
  } else {
    generateFallbackFacade(style, palette, bp, rng, aCtx, eCtx, rCtx, size, wallRough);
  }

  if (det > 0.18) {
    const streaks = Math.floor(det * 65);
    for (let i = 0; i < streaks; i++) {
      const sx = rng() * size;
      const sy = rng() * size;
      const sw = 10 + rng() * 32;
      const sh = 24 + rng() * 90;
      aCtx.fillStyle = `rgba(18, 20, 24, ${0.05 + rng() * 0.11 * det})`;
      aCtx.fillRect(sx, sy, sw, sh);
      rCtx.fillStyle = "rgba(240, 240, 240, 0.35)";
      rCtx.fillRect(sx, sy, sw, sh);
    }
  }

  const configure = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(8, maxAnisotropy || 4);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const entry = {
    map: configure(albedoCanvas, true),
    emissiveMap: configure(emissiveCanvas, true),
    roughnessMap: configure(roughCanvas, false),
  };

  if (FACADE_TEXTURE_CACHE.size >= MAX_FACADE_CACHE_ENTRIES) {
    const oldestKey = FACADE_TEXTURE_CACHE.keys().next().value;
    const oldest = FACADE_TEXTURE_CACHE.get(oldestKey);
    if (oldest) {
      oldest.map.dispose();
      oldest.emissiveMap.dispose();
      oldest.roughnessMap.dispose();
    }
    FACADE_TEXTURE_CACHE.delete(oldestKey);
  }

  FACADE_TEXTURE_CACHE.set(cacheSig, entry);
  return entry;
}

function getOrGenerateHouseFacadeTextures(districtKey, bp, maxAnisotropy) {
  const districtMod = getDistrictModule(districtKey);
  if (!districtMod?.generateHouseFacade) return null;

  const det = bp?.dna_deterioracao ?? 0.2;
  const cacheSig = `house|${districtKey}|${Math.round(det * 20)}`;
  const hit = HOUSE_TEXTURE_CACHE.get(cacheSig);
  if (hit) return hit;

  const w = HOUSE_CELL * HOUSE_CELL_COUNT;
  const h = HOUSE_CELL;

  const albedoCanvas = document.createElement("canvas");
  const emissiveCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  albedoCanvas.width = emissiveCanvas.width = roughCanvas.width = w;
  albedoCanvas.height = emissiveCanvas.height = roughCanvas.height = h;

  const aCtx = albedoCanvas.getContext("2d");
  const eCtx = emissiveCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");

  aCtx.fillStyle = "#f4efe6";
  aCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = "rgb(215,215,215)";
  rCtx.fillRect(0, 0, w, h);

  const rng = mulberry32(
    districtKey.split("").reduce((acc, ch) => acc * 41 + ch.charCodeAt(0), 911)
  );
  districtMod.generateHouseFacade(districtMod.config.palette, bp, rng, aCtx, eCtx, rCtx);

  const configure = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = Math.min(8, maxAnisotropy || 4);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const entry = {
    map: configure(albedoCanvas, true),
    emissiveMap: configure(emissiveCanvas, true),
    roughnessMap: configure(roughCanvas, false),
  };
  HOUSE_TEXTURE_CACHE.set(cacheSig, entry);
  return entry;
}

function getOrGenerateRoofTileTextures(maxAnisotropy) {
  if (ROOF_TILE_CACHE) return ROOF_TILE_CACHE;

  const size = 256;
  const albedoCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  albedoCanvas.width = roughCanvas.width = size;
  albedoCanvas.height = roughCanvas.height = size;

  const aCtx = albedoCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");
  const rng = mulberry32(42077);

  aCtx.fillStyle = "#e8e6e1";
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "rgb(198,198,198)";
  rCtx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 10;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    const xShift = (r % 2) * (cw * 0.5);

    for (let c = -1; c <= cols; c++) {
      const x0 = c * cw + xShift;
      const shade = Math.round(220 + (rng() - 0.5) * 32);
      aCtx.fillStyle = `rgb(${shade},${shade - 2},${shade - 5})`;
      aCtx.fillRect(x0 + 1, y0 + 1, cw - 2, rh - 2);

      // Curvatura suave de telha cerâmica / ardósia
      const grad = aCtx.createLinearGradient(x0, y0, x0 + cw, y0);
      grad.addColorStop(0, "rgba(0,0,0,0.11)");
      grad.addColorStop(0.42, "rgba(255,255,255,0.14)");
      grad.addColorStop(1, "rgba(0,0,0,0.14)");
      aCtx.fillStyle = grad;
      aCtx.fillRect(x0 + 1, y0 + 1, cw - 2, rh - 2);

      const rv = Math.round(175 + (rng() - 0.5) * 40);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x0 + 1, y0 + 1, cw - 2, rh - 2);
    }

    // Sombra de sobreposição horizontal de cada fileira de telha
    aCtx.fillStyle = "rgba(25, 18, 14, 0.28)";
    aCtx.fillRect(0, y0 + rh - 3.5, size, 3.5);
    aCtx.fillStyle = "rgba(255, 255, 255, 0.22)";
    aCtx.fillRect(0, y0, size, 1.8);
  }

  const configure = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(8, maxAnisotropy || 4);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  ROOF_TILE_CACHE = {
    map: configure(albedoCanvas, true),
    roughnessMap: configure(roughCanvas, false),
  };
  return ROOF_TILE_CACHE;
}

function patchWorldSpaceFacadeShader(material) {
  material.customProgramCacheKey = () => "steamcity-facade-ws-v2";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying float vIsRoof;
        varying float vGradY;`
      )
      .replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        {
          float absNx = abs(normal.x);
          float absNy = abs(normal.y);
          float absNz = abs(normal.z);
          vIsRoof = step(0.62, absNy);
          vGradY = clamp(position.y + 0.5, 0.0, 1.0);

          vec2 fScale = vec2(1.0);
          vec2 fOff = vec2(0.0);
          #ifdef USE_INSTANCING
            float isx = length(instanceMatrix[0].xyz);
            float isy = length(instanceMatrix[1].xyz);
            float isz = length(instanceMatrix[2].xyz);
            float flatSpan = mix(isx, isz, step(absNz, absNx));
            float angledSpan = max(isx, isz) * 1.25;
            float horizSpan = mix(flatSpan, angledSpan, step(0.2, absNx * absNz));
            fScale = vIsRoof > 0.5
              ? vec2(1.0, 1.0)
              : vec2(max(1.0, horizSpan * 0.28), max(1.0, isy * 0.145));
            fOff = fract(vec2(
              instanceMatrix[3].x * 0.173 + instanceMatrix[3].z * 0.071,
              instanceMatrix[3].z * 0.131 + instanceMatrix[3].x * 0.053
            ));
          #endif

          #ifdef USE_MAP
            vMapUv = vMapUv * fScale + fOff;
          #endif
          #ifdef USE_EMISSIVEMAP
            vEmissiveMapUv = vEmissiveMapUv * fScale + fOff;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv = vRoughnessMapUv * fScale + fOff;
          #endif
        }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying float vIsRoof;
        varying float vGradY;`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76), vIsRoof);`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float aoGrad = mix(0.76, 1.04, smoothstep(0.0, 0.85, vGradY));
        float topRim = smoothstep(0.955, 1.0, vGradY) * (1.0 - vIsRoof) * 0.12;
        diffuseColor.rgb = diffuseColor.rgb * aoGrad + vec3(topRim);`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.88, vIsRoof);`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance *= (1.0 - vIsRoof);`
      );
  };
}

/**
 * Shader do Atlas de Fachadas de Casas (5 células: 4 frentes com porta + 1 lateral/fundos):
 * - Face frontal (+Z local, normal.z > 0.5) escolhe deterministicamente uma das 4 células [0..3]
 *   com base na posição mundial da instância, alinhando com doorDx.
 * - Faces laterais e traseira usam a célula [4] (janelas sem porta).
 * - Teto/fundo recebem cor neutra sem emissão.
 */
function patchHouseAtlasShader(material) {
  material.customProgramCacheKey = () => "steamcity-house-atlas-v1";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying float vIsRoofH;
        varying float vGradYH;
        varying float vWorldFootAO;`
      )
      .replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        {
          float absNy = abs(normal.y);
          vIsRoofH = step(0.62, absNy);
          vGradYH = clamp(position.y + 0.5, 0.0, 1.0);

          float cellIdx = 4.0;
          vec4 hLocal = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            hLocal = instanceMatrix * hLocal;
            if (normal.z > 0.5) {
              float hSeed = fract(sin(instanceMatrix[3].x * 12.9898 + instanceMatrix[3].z * 78.233) * 43758.5453);
              cellIdx = floor(hSeed * 4.0);
            }
          #else
            if (normal.z > 0.5) cellIdx = 0.0;
          #endif
          vWorldFootAO = clamp((hLocal.y - 0.15) / 1.4, 0.0, 1.0);

          float uLocal = clamp(uv.x, 0.015, 0.985);
          float vLocal = clamp(uv.y, 0.015, 0.985);
          vec2 atlasUv = vec2((cellIdx + uLocal) / 5.0, vLocal);

          #ifdef USE_MAP
            vMapUv = atlasUv;
          #endif
          #ifdef USE_EMISSIVEMAP
            vEmissiveMapUv = atlasUv;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv = atlasUv;
          #endif
        }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying float vIsRoofH;
        varying float vGradYH;
        varying float vWorldFootAO;`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84), vIsRoofH);`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float footAO = mix(0.80, 1.04, smoothstep(0.0, 0.75, vWorldFootAO));
        float localRim = smoothstep(0.92, 1.0, vGradYH) * (1.0 - vIsRoofH) * 0.08;
        diffuseColor.rgb = diffuseColor.rgb * footAO + vec3(localRim);`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance *= (1.0 - vIsRoofH);`
      );
  };
}

/**
 * Profundidade volumétrica em peças sólidas (bases, muros, chaminés, varandas, monumentos):
 * oclusão suave junto ao chão mundial + sombreamento direcional sutil por face + variação por instância.
 */
function patchSolidDepthShader(material, detAmount = 0.2) {
  const detClamped = clamp(detAmount, 0, 1).toFixed(3);
  material.customProgramCacheKey = () => `steamcity-solid-depth-v1-${detClamped}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying float vSolidLocalY;
        varying float vSolidWorldY;
        varying float vSolidInstJitter;
        varying vec3 vSolidLocalNormal;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vSolidLocalY = clamp(position.y + 0.5, 0.0, 1.0);
        vSolidLocalNormal = normal;
        vec4 sInstPos = vec4(position, 1.0);
        vSolidInstJitter = 0.0;
        #ifdef USE_INSTANCING
          sInstPos = instanceMatrix * sInstPos;
          vSolidInstJitter = fract(sin(instanceMatrix[3].x * 19.17 + instanceMatrix[3].z * 47.31 + instanceMatrix[3].y * 7.13) * 43758.5453) - 0.5;
        #endif
        vSolidWorldY = sInstPos.y;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying float vSolidLocalY;
        varying float vSolidWorldY;
        varying float vSolidInstJitter;
        varying vec3 vSolidLocalNormal;`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          float groundAO = mix(0.81, 1.03, smoothstep(0.12, 1.65, vSolidWorldY));
          float partGrad = mix(0.90, 1.05, smoothstep(0.0, 0.9, vSolidLocalY));
          float topCrown = smoothstep(0.90, 1.0, vSolidLocalY) * 0.06;
          float jitter = 1.0 + vSolidInstJitter * (0.07 + ${detClamped} * 0.06);
          float grime = mix(1.0 - ${detClamped} * 0.14, 1.0, smoothstep(0.14, 0.95, vSolidWorldY));
          diffuseColor.rgb = diffuseColor.rgb * groundAO * partGrad * jitter * grime + vec3(topCrown);
        }`
      );
  };
}

/**
 * Shader de Telhas Procedurais em espaço de instância para telhados inclinados:
 * projeta fileiras de telha proporcionalmente ao tamanho real do telhado, com cumeeira iluminada e beiral sombreado.
 */
function patchRoofTileShader(material) {
  material.customProgramCacheKey = () => "steamcity-roof-tiles-v1";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying float vRoofGradY;
        varying float vRoofJitter;`
      )
      .replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        {
          vRoofGradY = clamp(position.y + 0.5, 0.0, 1.0);
          vec2 rScale = vec2(2.2, 2.0);
          vRoofJitter = 0.0;
          #ifdef USE_INSTANCING
            float isx = length(instanceMatrix[0].xyz);
            float isy = length(instanceMatrix[1].xyz);
            float isz = length(instanceMatrix[2].xyz);
            float spanU = abs(normal.x) > abs(normal.z) ? isz : isx;
            float slopeV = length(vec2(min(isx, isz) * 0.55, isy));
            rScale = vec2(max(1.2, spanU * 1.45), max(1.0, slopeV * 1.65));
            vRoofJitter = fract(sin(instanceMatrix[3].x * 23.11 + instanceMatrix[3].z * 61.7) * 43758.5453) - 0.5;
          #endif
          float uCoord = abs(normal.x) > abs(normal.z) ? (position.z + 0.5) : (position.x + 0.5);
          float vCoord = clamp(position.y + 0.5, 0.0, 1.0);
          vec2 tileUv = vec2(uCoord, vCoord) * rScale;
          #ifdef USE_MAP
            vMapUv = tileUv;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv = tileUv;
          #endif
        }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying float vRoofGradY;
        varying float vRoofJitter;`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          float eaveAO = mix(0.78, 1.06, smoothstep(0.0, 0.88, vRoofGradY));
          float ridgeHi = smoothstep(0.88, 1.0, vRoofGradY) * 0.09;
          diffuseColor.rgb = diffuseColor.rgb * eaveAO * (1.0 + vRoofJitter * 0.09) + vec3(ridgeHi);
        }`
      );
  };
}

function patchInstanceEmissiveShader(material) {
  material.customProgramCacheKey = () => "steamcity-inst-emissive-v2";
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      totalEmissiveRadiance *= diffuseColor.rgb;`
    );
  };
}

export function createCityMaterials(bp, climateState, maxAnisotropy, activeDistrictKeys = null) {
  const mod = bp?.dna_modernidade ?? 0.5;
  const det = bp?.dna_deterioracao ?? 0.2;
  const eff = computeEffectiveEmissive(climateState);

  const keysToBuild = activeDistrictKeys && activeDistrictKeys.length ? activeDistrictKeys : DISTRICT_KEYS;
  const facadeMaterials = {};
  const houseFacadeMaterials = {};

  for (const key of keysToBuild) {
    const cfg = DISTRICT_CONFIG[key] || DISTRICT_CONFIG.simulacao;
    const tex = getOrGenerateFacadeTextures(key, bp, maxAnisotropy);

    const roughness = clamp(lerp(cfg.materialBias.rough, 0.28, mod * 0.45) + det * 0.14, 0.22, 0.96);
    const metalness = clamp(lerp(cfg.materialBias.metal, 0.68, mod * 0.5) * (1 - det * 0.35), 0.04, 0.82);

    const mat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      map: tex.map,
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: tex.emissiveMap,
      emissiveIntensity: eff.windows,
      roughnessMap: tex.roughnessMap,
      roughness,
      metalness,
    });
    patchWorldSpaceFacadeShader(mat);
    facadeMaterials[key] = mat;

    const houseTex = getOrGenerateHouseFacadeTextures(key, bp, maxAnisotropy);
    if (houseTex) {
      const hMat = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        map: houseTex.map,
        emissive: new THREE.Color("#ffffff"),
        emissiveMap: houseTex.emissiveMap,
        emissiveIntensity: eff.windows * 0.95,
        roughnessMap: houseTex.roughnessMap,
        roughness: clamp(cfg.materialBias.rough, 0.45, 0.94),
        metalness: 0.05,
      });
      patchHouseAtlasShader(hMat);
      houseFacadeMaterials[key] = hMat;
    }
  }

  const solidMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: clamp(lerp(0.82, 0.46, mod) + det * 0.08, 0.34, 0.92),
    metalness: clamp(lerp(0.12, 0.42, mod), 0.08, 0.56),
  });
  patchSolidDepthShader(solidMat, det);

  const roofTex = getOrGenerateRoofTileTextures(maxAnisotropy);
  const roofTileMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: roofTex.map,
    roughnessMap: roofTex.roughnessMap,
    roughness: 0.78,
    metalness: 0.06,
  });
  patchRoofTileShader(roofTileMat);

  const metalMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: clamp(0.30 + det * 0.14, 0.24, 0.62),
    metalness: 0.72,
  });

  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: eff.accents,
    roughness: 0.25,
    metalness: 0.25,
  });
  patchInstanceEmissiveShader(accentGlowMat);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.90,
    metalness: 0.02,
  });

  return {
    facadeMaterials,
    houseFacadeMaterials,
    solidMat,
    roofTileMat,
    metalMat,
    accentGlowMat,
    foliageMat,
    updateClimate(nextClimate) {
      const nextEff = computeEffectiveEmissive(nextClimate);
      for (const mat of Object.values(facadeMaterials)) {
        mat.emissiveIntensity = nextEff.windows;
      }
      for (const hMat of Object.values(houseFacadeMaterials)) {
        hMat.emissiveIntensity = nextEff.windows * 0.95;
      }
      accentGlowMat.emissiveIntensity = nextEff.accents;
    },
    dispose() {
      for (const mat of Object.values(facadeMaterials)) mat.dispose();
      for (const hMat of Object.values(houseFacadeMaterials)) hMat.dispose();
      solidMat.dispose();
      roofTileMat.dispose();
      metalMat.dispose();
      accentGlowMat.dispose();
      foliageMat.dispose();
    },
  };
}
