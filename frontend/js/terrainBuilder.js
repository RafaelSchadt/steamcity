import * as THREE from "three";
import { getGeometryLibrary } from "./geometries.js";
import { adjustColor, clamp, hashInts, lerp, mulberry32 } from "./utils.js";

// Cotas verticais alinhadas com GROUND_TOP_Y = 0.15 de buildingBuilder.js
const SLAB_BOTTOM_Y = -0.25;
const TOP_SIDEWALK = 0.150;
const TOP_PLAZA = 0.154;
const TOP_PARK = 0.148;
const TOP_BACKLOG = 0.144;
const TOP_AVENUE = 0.086;
const TOP_STREET = 0.082;
const TOP_PROMENADE = 0.110;
const TOP_SHORE = 0.020;

// Direções cardeais alinhadas com rotY = dir * (Math.PI / 2)
// 0: Sul (+Z), 1: Leste (+X), 2: Norte (-Z), 3: Oeste (-X)
const DIRS = [
  { dy: 1, dx: 0, rot: 0 },
  { dy: 0, dx: 1, rot: Math.PI / 2 },
  { dy: -1, dx: 0, rot: Math.PI },
  { dy: 0, dx: -1, rot: (3 * Math.PI) / 2 },
];

function computeLampEmissive(climateState) {
  const lum = climateState?.lum ?? 0.5;
  const nightFactor = clamp((0.72 - lum) / 0.44, 0, 1);
  return 0.08 + nightFactor * nightFactor * 2.45;
}

function patchWorldGroundShader(material, uvScale, cacheTag) {
  material.customProgramCacheKey = () => `steamcity-ground-${cacheTag}-${uvScale}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <uv_vertex>",
      `#include <uv_vertex>
      {
        vec4 gLocal = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          gLocal = instanceMatrix * gLocal;
        #endif
        vec4 gWorld = modelMatrix * gLocal;
        vec2 planarUv = abs(normal.y) > 0.5
          ? gWorld.xz * ${uvScale.toFixed(4)}
          : vec2(gWorld.x + gWorld.z, gWorld.y) * ${uvScale.toFixed(4)};
        #ifdef USE_MAP
          vMapUv = planarUv;
        #endif
      }`
    );
  };
}

function patchInstanceEmissive(material, tag) {
  material.customProgramCacheKey = () => `steamcity-urban-glow-${tag}`;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      totalEmissiveRadiance *= diffuseColor.rgb;`
    );
  };
}

function makeCanvasTexture(drawFn, maxAnisotropy, size = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  drawFn(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy || 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGroundTextures(bp, maxAnisotropy) {
  const temp = bp?.visual_paleta_temperatura ?? 0.5;
  const det = bp?.dna_deterioracao ?? 0.2;
  const mod = bp?.dna_modernidade ?? 0.5;
  const orn = bp?.dna_ornamentacao ?? 0.5;

  const sidewalkBase = new THREE.Color().lerpColors(
    new THREE.Color("#4b5a6e"),
    new THREE.Color("#615a54"),
    temp * 0.85
  );
  if (det > 0.35) sidewalkBase.lerp(new THREE.Color("#464542"), (det - 0.35) * 0.45);

  const plazaBase = new THREE.Color().lerpColors(
    new THREE.Color("#a9b5c4"),
    new THREE.Color("#c8bba8"),
    clamp(temp * 1.1, 0, 1)
  );
  const plazaAccent = plazaBase.clone().offsetHSL(0, -0.03, -0.11);
  const plazaLight = plazaBase.clone().offsetHSL(0, 0.02, 0.08);

  const parkBase = new THREE.Color().lerpColors(
    new THREE.Color("#297549"),
    new THREE.Color("#3f7b3b"),
    temp
  );
  if (det > 0.3) parkBase.lerp(new THREE.Color("#4d6141"), (det - 0.3) * 0.55);

  // 1. Calçada de blocos arquitetônicos
  const sidewalkTex = makeCanvasTexture((ctx, s) => {
    const rng = mulberry32(101);
    ctx.fillStyle = `#${sidewalkBase.getHexString()}`;
    ctx.fillRect(0, 0, s, s);

    const tiles = 4;
    const step = s / tiles;
    for (let gy = 0; gy < tiles; gy++) {
      for (let gx = 0; gx < tiles; gx++) {
        const shade = (rng() - 0.5) * 14;
        ctx.fillStyle = shade >= 0 ? `rgba(255,255,255,${shade / 255})` : `rgba(10,15,25,${-shade / 255})`;
        ctx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
      }
    }

    ctx.strokeStyle = "rgba(18, 24, 34, 0.34)";
    ctx.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, s);
      ctx.moveTo(0, p);
      ctx.lineTo(s, p);
      ctx.stroke();
    }

    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.06)";
      ctx.fillRect(rng() * s, rng() * s, 2 + rng() * 3, 2 + rng() * 3);
    }
  }, maxAnisotropy);

  // 2. Asfalto granulado (usado em ruas locais e avenidas com tons distintos)
  const asphaltTex = makeCanvasTexture((ctx, s) => {
    const rng = mulberry32(202);
    ctx.fillStyle = "#cfd6e0";
    ctx.fillRect(0, 0, s, s);

    for (let i = 0; i < 900; i++) {
      const v = Math.floor(175 + rng() * 68);
      ctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 6)})`;
      ctx.fillRect(rng() * s, rng() * s, 2 + rng() * 2.5, 2 + rng() * 2.5);
    }
    if (det > 0.25) {
      ctx.strokeStyle = `rgba(95, 102, 115, ${0.18 + det * 0.22})`;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        let px = rng() * s;
        let py = rng() * s;
        ctx.moveTo(px, py);
        for (let k = 0; k < 4; k++) {
          px += (rng() - 0.5) * 38;
          py += (rng() - 0.5) * 38;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
  }, maxAnisotropy);

  // 3. Mosaico de Praça Cívica
  const plazaTex = makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = `#${plazaBase.getHexString()}`;
    ctx.fillRect(0, 0, s, s);

    const half = s / 2;
    ctx.strokeStyle = `#${plazaAccent.getHexString()}`;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, s - 12, s - 12);

    const gridN = mod > 0.58 ? 4 : 6;
    const cell = s / gridN;
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(35, 40, 50, 0.20)";
    for (let i = 1; i < gridN; i++) {
      const p = i * cell;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, s);
      ctx.moveTo(0, p);
      ctx.lineTo(s, p);
      ctx.stroke();
    }

    // Medalhão geométrico central
    ctx.fillStyle = `#${plazaLight.getHexString()}`;
    ctx.beginPath();
    ctx.moveTo(half, s * 0.16);
    ctx.lineTo(s * 0.84, half);
    ctx.lineTo(half, s * 0.84);
    ctx.lineTo(s * 0.16, half);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `#${plazaAccent.getHexString()}`;
    ctx.lineWidth = 4;
    ctx.stroke();

    if (orn > 0.38) {
      ctx.beginPath();
      ctx.arc(half, half, s * 0.19, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, maxAnisotropy);

  // 4. Gramado orgânico de Parque
  const parkTex = makeCanvasTexture((ctx, s) => {
    const rng = mulberry32(404);
    ctx.fillStyle = `#${parkBase.getHexString()}`;
    ctx.fillRect(0, 0, s, s);

    for (let i = 0; i < 180; i++) {
      const r = 8 + rng() * 24;
      ctx.fillStyle = rng() > 0.45 ? "rgba(180, 245, 130, 0.07)" : "rgba(12, 48, 24, 0.08)";
      ctx.beginPath();
      ctx.arc(rng() * s, rng() * s, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 520; i++) {
      ctx.fillStyle = rng() > 0.5 ? "rgba(220, 255, 175, 0.09)" : "rgba(10, 38, 18, 0.10)";
      ctx.fillRect(rng() * s, rng() * s, 2, 4);
    }
  }, maxAnisotropy);

  // 5. Calçadão de pedra da Orla
  const promenadeBase = new THREE.Color().lerpColors(
    new THREE.Color("#778392"),
    new THREE.Color("#938777"),
    temp
  );
  const promenadeTex = makeCanvasTexture((ctx, s) => {
    const rng = mulberry32(505);
    ctx.fillStyle = `#${promenadeBase.getHexString()}`;
    ctx.fillRect(0, 0, s, s);

    const rows = 8;
    const rh = s / rows;
    ctx.strokeStyle = "rgba(25, 30, 38, 0.28)";
    ctx.lineWidth = 2;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(s, y);
      ctx.stroke();

      const off = (r % 2) * (s / 4);
      for (let c = 0; c < 2; c++) {
        const x = (off + c * (s / 2)) % s;
        ctx.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)";
        ctx.fillRect(x + 2, y + 2, s / 2 - 4, rh - 4);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + rh);
        ctx.stroke();
      }
    }
  }, maxAnisotropy);

  return {
    list: [sidewalkTex, asphaltTex, plazaTex, parkTex, promenadeTex],
    sidewalkTex,
    asphaltTex,
    plazaTex,
    parkTex,
    promenadeTex,
  };
}

function findPlazaClusters(grid, H, W) {
  const visited = new Uint8Array(H * W);
  const clusters = [];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[y][x] !== 4 || visited[y * W + x]) continue;
      const cells = [];
      const queue = [[y, x]];
      visited[y * W + x] = 1;

      while (queue.length) {
        const [cy, cx] = queue.pop();
        cells.push([cy, cx]);
        for (const d of DIRS) {
          const ny = cy + d.dy;
          const nx = cx + d.dx;
          if (ny >= 0 && ny < H && nx >= 0 && nx < W && !visited[ny * W + nx] && grid[ny][nx] === 4) {
            visited[ny * W + nx] = 1;
            queue.push([ny, nx]);
          }
        }
      }
      clusters.push(cells);
    }
  }
  return clusters;
}

function findBestPlazaSquare(cells, grid, H, W) {
  let sumY = 0;
  let sumX = 0;
  const set = new Set();
  for (const [y, x] of cells) {
    sumY += y;
    sumX += x;
    set.add(y * W + x);
  }
  const meanY = sumY / cells.length;
  const meanX = sumX / cells.length;

  for (let k = Math.min(5, Math.floor(Math.sqrt(cells.length))); k >= 1; k--) {
    let best = null;
    let bestDist = Infinity;

    for (const [y, x] of cells) {
      if (y + k > H || x + k > W) continue;
      let ok = true;
      for (let dy = 0; dy < k && ok; dy++) {
        for (let dx = 0; dx < k; dx++) {
          if (!set.has((y + dy) * W + (x + dx))) {
            ok = false;
            break;
          }
        }
      }
      if (ok) {
        const cy = y + (k - 1) / 2;
        const cx = x + (k - 1) / 2;
        const dist = (cy - meanY) * (cy - meanY) + (cx - meanX) * (cx - meanX);
        if (dist < bestDist) {
          bestDist = dist;
          best = { sy: y, sx: x, size: k };
        }
      }
    }
    if (best) return { ...best, meanY, meanX, cellSet: set };
  }
  return { sy: cells[0][0], sx: cells[0][1], size: 1, meanY, meanX, cellSet: set };
}

export function buildUrbanTerrain(data, cityMaterials, climateState, maxAnisotropy) {
  const group = new THREE.Group();
  const grid = data.grid || [];
  const H = grid.length;
  const W = H > 0 ? grid[0].length : 0;
  const gridSize = data.grid_size || H || 60;
  const half = gridSize / 2;
  const bp = data.urban_blueprint || {};

  const mod = bp.dna_modernidade ?? 0.5;
  const mon = bp.dna_monumentalidade ?? 0.5;
  const orn = bp.dna_ornamentacao ?? 0.5;
  const nat = bp.dna_naturalidade ?? 0.5;
  const org = bp.dna_organicidade ?? 0.5;
  const temp = bp.visual_paleta_temperatura ?? 0.5;
  const det = bp.dna_deterioracao ?? 0.2;

  const seed = String(data.steam_id || "steamcity")
    .split("")
    .reduce((acc, ch) => (acc * 33 + ch.charCodeAt(0)) >>> 0, 7919);

  const lib = getGeometryLibrary();
  const groundTex = createGroundTextures(bp, maxAnisotropy);
  const ownedGeos = [];
  const ownedMats = [];

  const codeAt = (y, x) => (y >= 0 && y < H && x >= 0 && x < W ? grid[y][x] : 0);
  const isRoad = (c) => c === 2 || c === 3;
  const isRaised = (c) => c === 1 || c === 4 || c === 5 || c === 6;

  // --- Materiais próprios do terreno urbano ---
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: groundTex.sidewalkTex,
    roughness: 0.85,
    metalness: 0.08,
  });
  patchWorldGroundShader(sidewalkMat, 0.5, "sidewalk");

  const streetMat = new THREE.MeshStandardMaterial({
    color: "#364254",
    map: groundTex.asphaltTex,
    roughness: 0.78,
    metalness: 0.14,
  });
  patchWorldGroundShader(streetMat, 0.45, "street");

  const avenueMat = new THREE.MeshStandardMaterial({
    color: "#232c3b",
    map: groundTex.asphaltTex,
    roughness: 0.68,
    metalness: 0.18,
  });
  patchWorldGroundShader(avenueMat, 0.45, "avenue");

  const plazaMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: groundTex.plazaTex,
    roughness: 0.66,
    metalness: 0.10,
  });
  patchWorldGroundShader(plazaMat, 0.5, "plaza");

  const parkMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: groundTex.parkTex,
    roughness: 0.91,
    metalness: 0.03,
  });
  patchWorldGroundShader(parkMat, 0.34, "park");

  const backlogPadMat = new THREE.MeshStandardMaterial({
    color: "#6a5c4f",
    map: groundTex.asphaltTex,
    roughness: 0.92,
    metalness: 0.08,
  });
  patchWorldGroundShader(backlogPadMat, 0.5, "backlog");

  const promenadeMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: groundTex.promenadeTex,
    roughness: 0.78,
    metalness: 0.09,
  });
  patchWorldGroundShader(promenadeMat, 0.5, "promenade");

  const shoreSandColor = new THREE.Color().lerpColors(
    new THREE.Color("#8b8d88"),
    new THREE.Color("#b5a384"),
    clamp(temp * 1.15, 0, 1)
  );
  const shoreMat = new THREE.MeshStandardMaterial({
    color: shoreSandColor,
    roughness: 0.92,
    metalness: 0.04,
  });

  const roadPaintMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.62,
    metalness: 0.06,
  });

  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: computeLampEmissive(climateState),
    roughness: 0.22,
    metalness: 0.10,
  });
  patchInstanceEmissive(lampGlowMat, "lamp");

  const fountainWaterMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    emissive: new THREE.Color("#0ea5e9"),
    emissiveIntensity: 0.35,
    roughness: 0.16,
    metalness: 0.35,
    transparent: true,
    opacity: 0.86,
  });

  const foamMat = new THREE.MeshBasicMaterial({
    color: "#bae6fd",
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  ownedMats.push(
    sidewalkMat,
    streetMat,
    avenueMat,
    plazaMat,
    parkMat,
    backlogPadMat,
    promenadeMat,
    shoreMat,
    roadPaintMat,
    lampGlowMat,
    fountainWaterMat,
    foamMat
  );

  // --- 1. Lajes base do terreno ---
  const cellGroups = {
    sidewalk: [],
    street: [],
    avenue: [],
    plaza: [],
    park: [],
    backlog: [],
    promenade: [],
    shore: [],
  };

  const orlaIsShore = new Uint8Array(H * W);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = grid[y][x];
      if (c === 0) continue;
      const wx = x - half + 0.5;
      const wz = y - half + 0.5;

      if (c === 1) cellGroups.sidewalk.push([wx, wz]);
      else if (c === 2) cellGroups.street.push([wx, wz]);
      else if (c === 3) cellGroups.avenue.push([wx, wz]);
      else if (c === 4) cellGroups.plaza.push([wx, wz]);
      else if (c === 5) cellGroups.park.push([wx, wz]);
      else if (c === 6) cellGroups.backlog.push([wx, wz]);
      else if (c === 7) {
        let touchesUrban = false;
        for (let dy = -1; dy <= 1 && !touchesUrban; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nc = codeAt(y + dy, x + dx);
            if (nc === 1 || nc === 2 || nc === 3 || nc === 4 || nc === 6) {
              touchesUrban = true;
              break;
            }
          }
        }
        const naturalCove = !touchesUrban || (nat > 0.72 && org > 0.62 && ((x * 7 + y * 13) % 5 === 0) && codeAt(y - 1, x) !== 3 && codeAt(y + 1, x) !== 3);
        if (naturalCove && !touchesUrban) {
          orlaIsShore[y * W + x] = 1;
          cellGroups.shore.push([wx, wz]);
        } else {
          cellGroups.promenade.push([wx, wz]);
        }
      }
    }
  }

  const dummy = new THREE.Object3D();

  function addSlabLayer(coords, topY, mat) {
    if (!coords.length) return;
    const h = topY - SLAB_BOTTOM_Y;
    const centerY = SLAB_BOTTOM_Y + h / 2;
    const geo = new THREE.BoxGeometry(1.0, h, 1.0);
    ownedGeos.push(geo);

    const inst = new THREE.InstancedMesh(geo, mat, coords.length);
    inst.receiveShadow = true;
    for (let i = 0; i < coords.length; i++) {
      dummy.position.set(coords[i][0], centerY, coords[i][1]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  addSlabLayer(cellGroups.sidewalk, TOP_SIDEWALK, sidewalkMat);
  addSlabLayer(cellGroups.street, TOP_STREET, streetMat);
  addSlabLayer(cellGroups.avenue, TOP_AVENUE, avenueMat);
  addSlabLayer(cellGroups.plaza, TOP_PLAZA, plazaMat);
  addSlabLayer(cellGroups.park, TOP_PARK, parkMat);
  addSlabLayer(cellGroups.backlog, TOP_BACKLOG, backlogPadMat);
  addSlabLayer(cellGroups.promenade, TOP_PROMENADE, promenadeMat);
  addSlabLayer(cellGroups.shore, TOP_SHORE, shoreMat);

  // --- Buckets InstancedMesh para elementos 3D urbanos ---
  const solidMat = cityMaterials.solidMat;
  const metalMat = cityMaterials.metalMat || solidMat;
  const foliageMat = cityMaterials.foliageMat;

  const propBuckets = new Map();

  // Geometrias leves próprias dos píeres e barquinhos (descartadas em dispose)
  const localGeos = {
    pier_deck: new THREE.BoxGeometry(0.88, 0.08, 1.02),
    pier_piling: new THREE.CylinderGeometry(0.055, 0.065, 0.56, 6),
    pier_bollard: new THREE.CylinderGeometry(0.045, 0.055, 0.20, 6),
    pier_boat_hull: new THREE.BoxGeometry(0.36, 0.14, 0.74),
    pier_boat_cabin: new THREE.BoxGeometry(0.24, 0.12, 0.28),
  };
  ownedGeos.push(...Object.values(localGeos));

  // Mapa de ocupação de prédios (hasBuilding)
  const hasBuilding = new Uint8Array(H * W);
  for (const b of data.buildings || []) {
    const bx0 = Math.max(0, Math.floor(Number(b.x) || 0));
    const by0 = Math.max(0, Math.floor(Number(b.y) || 0));
    const bw = Math.max(1, Math.round(Number(b.width || b.footprint || 1)));
    const bd = Math.max(1, Math.round(Number(b.depth || b.footprint || 1)));
    const bx1 = Math.min(W, bx0 + bw);
    const by1 = Math.min(H, by0 + bd);
    for (let by = by0; by < by1; by++) {
      for (let bx = bx0; bx < bx1; bx++) {
        hasBuilding[by * W + bx] = 1;
      }
    }
  }

  function placeProp(geoKey, matKey, mat, wx, wy, wz, sx, sy, sz, rotY, color, castShadow = true) {
    const geo = localGeos[geoKey] || lib[geoKey];
    if (!geo) return;
    const key = `${geoKey}::${matKey}`;
    let b = propBuckets.get(key);
    if (!b) {
      b = { geo, mat, castShadow, matrices: [], colors: [] };
      propBuckets.set(key, b);
    }
    dummy.position.set(wx, wy, wz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    b.matrices.push(dummy.matrix.clone());
    b.colors.push(color);
  }

  // Paleta de detalhes urbanos sensível ao DNA
  const colCurbSidewalk = new THREE.Color("#95a2b3").lerp(new THREE.Color("#a89f94"), temp * 0.65);
  const colCurbPlaza = new THREE.Color("#cbc3b7").lerp(new THREE.Color("#b9c4d1"), 1 - temp);
  const colCurbPark = new THREE.Color("#7f8f84");
  const colCurbBacklog = new THREE.Color("#7a7067");
  const colSeawall = new THREE.Color("#9aa3ad").lerp(new THREE.Color("#b2a594"), temp * 0.7);
  const colWhiteLine = new THREE.Color("#dce3ec");
  const colAmberLine = new THREE.Color("#eab308").lerp(new THREE.Color("#f59e0b"), temp);
  const colCrosswalk = new THREE.Color("#e5ecf4");

  const colPole = new THREE.Color("#334155").lerp(new THREE.Color("#475569"), mod);
  const colPlazaIron = new THREE.Color("#27303d").lerp(new THREE.Color("#3d352e"), temp);
  const colLampWarm = new THREE.Color("#fde68a").lerp(new THREE.Color("#fed7aa"), temp * 0.6);
  const colLampAvenue =
    mod > 0.66 && temp < 0.44
      ? new THREE.Color("#bae6fd")
      : new THREE.Color("#fef08a").lerp(new THREE.Color("#fdba74"), temp * 0.7);

  const colMonumentStone = new THREE.Color("#d6d0c4").lerp(new THREE.Color("#cbd5e1"), mod * 0.6);
  const colMonumentGlow = new THREE.Color().lerpColors(
    new THREE.Color("#38bdf8"),
    new THREE.Color("#f59e0b"),
    temp
  );
  const colBenchWood = new THREE.Color("#85583a").lerp(new THREE.Color("#64748b"), mod * 0.35);
  const colTrunk = new THREE.Color("#5c4332");
  const colMedianHedge = new THREE.Color("#2f855a").lerp(new THREE.Color("#3f8242"), temp);
  const colStepping = new THREE.Color("#8b949e").lerp(new THREE.Color("#a39887"), temp);
  const colRock = new THREE.Color("#64707d").lerp(new THREE.Color("#7d7365"), temp);
  const colFoam = new THREE.Color("#e0f2fe");

  // --- 2. Meios-fios, postes locais, muretas de orla e lotes de backlog ---
  const backlogPalette = [
    new THREE.Color("#9a6b4c"),
    new THREE.Color("#5b7083"),
    new THREE.Color("#7c7252"),
    new THREE.Color("#8c5848"),
  ];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = grid[y][x];
      if (c === 0) continue;
      const wx = x - half + 0.5;
      const wz = y - half + 0.5;

      // Meios-fios 3D contornando todas as quadras, praças, parques e lotes de backlog
      if (isRaised(c)) {
        const curbCol =
          c === 4 ? colCurbPlaza : c === 5 ? colCurbPark : c === 6 ? colCurbBacklog : colCurbSidewalk;

        let placedStreetLamp = false;
        for (let dirIdx = 0; dirIdx < 4; dirIdx++) {
          const d = DIRS[dirIdx];
          const nc = codeAt(y + d.dy, x + d.dx);
          if (isRoad(nc) || (nc === 7 && !orlaIsShore[(y + d.dy) * W + (x + d.dx)])) {
            placeProp("urban_curb_strip", "solid", solidMat, wx, 0.078, wz, 1, 1, 1, d.rot, curbCol, false);
          }

          // Postes simples nas calçadas voltadas para ruas locais
          if (!placedStreetLamp && (c === 1 || c === 6) && nc === 2) {
            const cadence =
              dirIdx === 0 || dirIdx === 2
                ? (x + (dirIdx === 0 ? 0 : 2)) % 5 === 0
                : (y + (dirIdx === 1 ? 1 : 3)) % 5 === 0;
            if (cadence) {
              const lx = wx + d.dx * 0.445;
              const lz = wz + d.dy * 0.445;
              placeProp("urban_lamp_street_pole", "metal", metalMat, lx, TOP_SIDEWALK, lz, 1, 1, 1, d.rot, colPole, true);
              placeProp("urban_lamp_street_bulb", "lamp_glow", lampGlowMat, lx, TOP_SIDEWALK, lz, 1, 1, 1, d.rot, colLampWarm, false);
              placedStreetLamp = true;
            }
          }
        }
      }

      // Lotes de Backlog (caixotes industriais apoiados exatamente em TOP_BACKLOG)
      if (c === 6) {
        const hIdx = hashInts(seed, x, y);
        const sy = 0.42 + (hIdx % 3) * 0.11;
        const rot = (hIdx % 4) * (Math.PI / 2);
        const bCol = backlogPalette[hIdx % backlogPalette.length];
        placeProp("backlog_lot", "solid", solidMat, wx, TOP_BACKLOG + 0.5 * sy, wz, 0.86, sy, 0.86, rot, bCol, true);
      }

      // Orla costeira: muretas, espuma, postes do calçadão e rochas naturais
      if (c === 7) {
        const isShore = orlaIsShore[y * W + x] === 1;
        let firstWaterDir = -1;

        for (let dirIdx = 0; dirIdx < 4; dirIdx++) {
          const d = DIRS[dirIdx];
          if (codeAt(y + d.dy, x + d.dx) === 0) {
            if (firstWaterDir < 0) firstWaterDir = dirIdx;
            placeProp("urban_foam_strip", "foam", foamMat, wx, -0.132, wz, 1, 1, 1, d.rot, colFoam, false);
            if (!isShore) {
              placeProp("urban_seawall_parapet", "solid", solidMat, wx, TOP_PROMENADE, wz, 1, 1, 1, d.rot, colSeawall, true);
            }
          }
        }

        if (!isShore && firstWaterDir >= 0) {
          const d = DIRS[firstWaterDir];
          const lat1 = DIRS[(firstWaterDir + 1) % 4];
          const lat2 = DIRS[(firstWaterDir + 3) % 4];
          const isStraightPromenade =
            codeAt(y + lat1.dy, x + lat1.dx) === 7 &&
            codeAt(y + lat2.dy, x + lat2.dx) === 7 &&
            orlaIsShore[(y + lat1.dy) * W + (x + lat1.dx)] === 0 &&
            orlaIsShore[(y + lat2.dy) * W + (x + lat2.dx)] === 0;
          const phase = (x * 3 + y * 5) % 6;

          if (phase === 0) {
            placeProp(
              "urban_lamp_plaza_pole",
              "metal",
              metalMat,
              wx + d.dx * 0.28,
              TOP_PROMENADE,
              wz + d.dy * 0.28,
              0.95,
              0.95,
              0.95,
              0,
              colPlazaIron,
              true
            );
            placeProp(
              "urban_lamp_plaza_bulb",
              "lamp_glow",
              lampGlowMat,
              wx + d.dx * 0.28,
              TOP_PROMENADE,
              wz + d.dy * 0.28,
              0.95,
              0.95,
              0.95,
              0,
              colLampWarm,
              false
            );
          } else if (phase === 3 && isStraightPromenade) {
            // Banco voltado para o mar em trechos retos do calçadão
            placeProp(
              "urban_bench",
              "solid",
              solidMat,
              wx - d.dx * 0.14,
              TOP_PROMENADE,
              wz - d.dy * 0.14,
              0.92,
              0.92,
              0.92,
              d.rot,
              colBenchWood,
              true
            );
          }
        } else if (!isShore && firstWaterDir < 0) {
          // Calçadão interno (sem encostar no parapeito): floreiras e árvores costeiras pontuais
          const rngProm = mulberry32(hashInts(seed + 419, x, y));
          if ((x + y) % 3 === 0 && rngProm() < clamp(0.32 + nat * 0.35, 0.25, 0.70)) {
            if (rngProm() < 0.42 + nat * 0.25) {
              const ts = lerp(0.70, 0.90, rngProm());
              const coastalCol = adjustColor("#4c6f45", {
                hueShift: (rngProm() - 0.5) * 0.04,
                satScale: lerp(0.84, 0.54, det),
                lightBias: (rngProm() - 0.5) * 0.06,
              });
              placeProp("urban_tree_oak_trunk", "solid", solidMat, wx, TOP_PROMENADE, wz, ts, ts, ts, rngProm() * Math.PI * 2, colTrunk, true);
              placeProp("urban_tree_oak_crown", "foliage", foliageMat, wx, TOP_PROMENADE, wz, ts, ts * 0.95, ts, rngProm() * Math.PI * 2, coastalCol, true);
            } else {
              placeProp("urban_plaza_planter", "solid", solidMat, wx, TOP_PROMENADE, wz, 0.92, 0.92, 0.92, 0, colMonumentStone, true);
              placeProp("urban_park_bush", "foliage", foliageMat, wx, TOP_PROMENADE + 0.12, wz, 0.78, 0.82, 0.78, rngProm() * Math.PI, colMedianHedge, true);
            }
          }
        } else if (isShore) {
          const rng = mulberry32(hashInts(seed + 91, x, y));
          if (rng() < 0.45) {
            const rs = 0.75 + rng() * 0.65;
            placeProp(
              "urban_coastal_rock",
              "solid",
              solidMat,
              wx + (rng() - 0.5) * 0.34,
              TOP_SHORE,
              wz + (rng() - 0.5) * 0.34,
              rs,
              rs * (0.8 + rng() * 0.4),
              rs,
              rng() * Math.PI * 2,
              colRock,
              true
            );
          }
          if (rng() < 0.28 * (0.5 + nat)) {
            const bs = 0.72 + rng() * 0.45;
            const bushCol = adjustColor("#3b7a49", {
              hueShift: (rng() - 0.5) * 0.04,
              lightBias: (rng() - 0.5) * 0.06,
            });
            placeProp("urban_park_bush", "foliage", foliageMat, wx, TOP_SHORE, wz, bs, bs, bs, rng() * Math.PI, bushCol, true);
          }
        }
      }
    }
  }

  // --- 3. Pintura viária, faixas de pedestres, canteiros e postes duplos de Avenida ---
  const roadDegree = (y, x) => {
    if (!isRoad(codeAt(y, x))) return 0;
    let deg = 0;
    for (const d of DIRS) if (isRoad(codeAt(y + d.dy, x + d.dx))) deg++;
    return deg;
  };

  // 3A. Ruas locais (1 célula de largura): apenas tracejado central limpo (faixa só junto a praças cívicas em avenida)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[y][x] !== 2) continue;
      const wx = x - half + 0.5;
      const wz = y - half + 0.5;

      const nN = isRoad(codeAt(y - 1, x));
      const nS = isRoad(codeAt(y + 1, x));
      const nE = isRoad(codeAt(y, x + 1));
      const nW = isRoad(codeAt(y, x - 1));

      if (nN && nS && !nE && !nW) {
        const plazaCrossing =
          (codeAt(y - 1, x) === 3 || codeAt(y + 1, x) === 3) &&
          (codeAt(y, x - 1) === 4 || codeAt(y, x + 1) === 4);
        if (plazaCrossing) {
          placeProp("urban_crosswalk", "paint", roadPaintMat, wx, TOP_STREET, wz, 0.90, 1, 0.90, 0, colCrosswalk, false);
        } else if (y % 2 === 0) {
          placeProp("urban_lane_dash", "paint", roadPaintMat, wx, TOP_STREET, wz, 1, 1, 1, 0, colWhiteLine, false);
        }
      } else if (nE && nW && !nN && !nS) {
        const plazaCrossing =
          (codeAt(y, x - 1) === 3 || codeAt(y, x + 1) === 3) &&
          (codeAt(y - 1, x) === 4 || codeAt(y + 1, x) === 4);
        if (plazaCrossing) {
          placeProp("urban_crosswalk", "paint", roadPaintMat, wx, TOP_STREET, wz, 0.90, 1, 0.90, Math.PI / 2, colCrosswalk, false);
        } else if (x % 2 === 0) {
          placeProp("urban_lane_dash", "paint", roadPaintMat, wx, TOP_STREET, wz, 1, 1, 1, Math.PI / 2, colWhiteLine, false);
        }
      }
    }
  }

  // 3B. Avenidas arteriais (2 células de largura)
  const isHorizAveSlice = (y, x) =>
    codeAt(y, x) === 3 &&
    codeAt(y + 1, x) === 3 &&
    !isRoad(codeAt(y - 1, x)) &&
    !isRoad(codeAt(y + 2, x));

  const isVertAveSlice = (y, x) =>
    codeAt(y, x) === 3 &&
    codeAt(y, x + 1) === 3 &&
    !isRoad(codeAt(y, x - 1)) &&
    !isRoad(codeAt(y, x + 2));

  const isMajorHorizJunction = (y, x) =>
    codeAt(y, x) === 3 &&
    codeAt(y + 1, x) === 3 &&
    (codeAt(y - 1, x) === 3 || codeAt(y + 2, x) === 3);

  const isMajorVertJunction = (y, x) =>
    codeAt(y, x) === 3 &&
    codeAt(y, x + 1) === 3 &&
    (codeAt(y, x - 1) === 3 || codeAt(y, x + 2) === 3);

  // Avenidas horizontais (fluxo Leste-Oeste -> rotY = Math.PI / 2)
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W; x++) {
      if (!isHorizAveSlice(y, x)) continue;
      const wx = x - half + 0.5;
      const seamZ = y - half + 1.0;
      const laneZ0 = y - half + 0.5;
      const laneZ1 = y + 1 - half + 0.5;

      const prevClean = isHorizAveSlice(y, x - 1);
      const nextClean = isHorizAveSlice(y, x + 1);

      // Garganta apenas de cruzamento arterial Avenida x Avenida -> faixa de pedestres dupla
      if ((!prevClean && isMajorHorizJunction(y, x - 1) && nextClean) || (!nextClean && isMajorHorizJunction(y, x + 1) && prevClean)) {
        placeProp("urban_crosswalk", "paint", roadPaintMat, wx, TOP_AVENUE, laneZ0, 0.96, 1, 1.05, Math.PI / 2, colCrosswalk, false);
        placeProp("urban_crosswalk", "paint", roadPaintMat, wx, TOP_AVENUE, laneZ1, 0.96, 1, 1.05, Math.PI / 2, colCrosswalk, false);
        continue;
      }

      if (!prevClean || !nextClean) continue;

      const phase = ((x % 4) + 4) % 4;
      if (phase === 0) {
        placeProp("urban_avenue_median", "solid", solidMat, wx, TOP_AVENUE, seamZ, 1, 1, 1, Math.PI / 2, colCurbSidewalk, true);
        placeProp("urban_lamp_avenue_pole", "metal", metalMat, wx, TOP_AVENUE + 0.072, seamZ, 1, 1, 1, Math.PI / 2, colPole, true);
        placeProp("urban_lamp_avenue_bulb", "lamp_glow", lampGlowMat, wx, TOP_AVENUE + 0.072, seamZ, 1, 1, 1, Math.PI / 2, colLampAvenue, false);
      } else if (phase === 2 && (nat > 0.34 || mon > 0.52)) {
        placeProp("urban_avenue_median", "solid", solidMat, wx, TOP_AVENUE, seamZ, 1, 1, 1, Math.PI / 2, colCurbSidewalk, true);
        placeProp("urban_median_hedge", "foliage", foliageMat, wx, TOP_AVENUE + 0.072, seamZ, 1, 1, 1, Math.PI / 2, colMedianHedge, true);
      } else {
        placeProp("urban_avenue_double_line", "paint", roadPaintMat, wx, TOP_AVENUE, seamZ, 1, 1, 1, Math.PI / 2, colAmberLine, false);
      }

      if (x % 2 === 0) {
        placeProp("urban_lane_dash", "paint", roadPaintMat, wx, TOP_AVENUE, laneZ0, 0.85, 1, 0.82, Math.PI / 2, colWhiteLine, false);
        placeProp("urban_lane_dash", "paint", roadPaintMat, wx, TOP_AVENUE, laneZ1, 0.85, 1, 0.82, Math.PI / 2, colWhiteLine, false);
      }
    }
  }

  // Avenidas verticais (fluxo Norte-Sul -> rotY = 0)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W - 1; x++) {
      if (!isVertAveSlice(y, x)) continue;
      const seamX = x - half + 1.0;
      const wz = y - half + 0.5;
      const laneX0 = x - half + 0.5;
      const laneX1 = x + 1 - half + 0.5;

      const prevClean = isVertAveSlice(y - 1, x);
      const nextClean = isVertAveSlice(y + 1, x);

      if ((!prevClean && isMajorVertJunction(y - 1, x) && nextClean) || (!nextClean && isMajorVertJunction(y + 1, x) && prevClean)) {
        placeProp("urban_crosswalk", "paint", roadPaintMat, laneX0, TOP_AVENUE, wz, 0.96, 1, 1.05, 0, colCrosswalk, false);
        placeProp("urban_crosswalk", "paint", roadPaintMat, laneX1, TOP_AVENUE, wz, 0.96, 1, 1.05, 0, colCrosswalk, false);
        continue;
      }

      if (!prevClean || !nextClean) continue;

      const phase = ((y % 4) + 4) % 4;
      if (phase === 0) {
        placeProp("urban_avenue_median", "solid", solidMat, seamX, TOP_AVENUE, wz, 1, 1, 1, 0, colCurbSidewalk, true);
        placeProp("urban_lamp_avenue_pole", "metal", metalMat, seamX, TOP_AVENUE + 0.072, wz, 1, 1, 1, 0, colPole, true);
        placeProp("urban_lamp_avenue_bulb", "lamp_glow", lampGlowMat, seamX, TOP_AVENUE + 0.072, wz, 1, 1, 1, 0, colLampAvenue, false);
      } else if (phase === 2 && (nat > 0.34 || mon > 0.52)) {
        placeProp("urban_avenue_median", "solid", solidMat, seamX, TOP_AVENUE, wz, 1, 1, 1, 0, colCurbSidewalk, true);
        placeProp("urban_median_hedge", "foliage", foliageMat, seamX, TOP_AVENUE + 0.072, wz, 1, 1, 1, 0, colMedianHedge, true);
      } else {
        placeProp("urban_avenue_double_line", "paint", roadPaintMat, seamX, TOP_AVENUE, wz, 1, 1, 1, 0, colAmberLine, false);
      }

      if (y % 2 === 0) {
        placeProp("urban_lane_dash", "paint", roadPaintMat, laneX0, TOP_AVENUE, wz, 0.85, 1, 0.82, 0, colWhiteLine, false);
        placeProp("urban_lane_dash", "paint", roadPaintMat, laneX1, TOP_AVENUE, wz, 0.85, 1, 0.82, 0, colWhiteLine, false);
      }
    }
  }

  // --- 4. Praças Cívicas (clusters, monumento central, bancos, floreiras e luminárias) ---
  const plazaClusters = findPlazaClusters(grid, H, W);

  plazaClusters.forEach((cells, clusterIdx) => {
    if (!cells.length) return;
    const sq = findBestPlazaSquare(cells, grid, H, W);
    const k = sq.size;
    const cx = sq.sx - half + k / 2;
    const cz = sq.sy - half + k / 2;
    const cHash = hashInts(seed, sq.sx + 13, sq.sy + 29);

    const occupied = new Set();
    if (k >= 2 || cells.length >= 2) {
      for (let dy = 0; dy < k; dy++) {
        for (let dx = 0; dx < k; dx++) {
          occupied.add((sq.sy + dy) * W + (sq.sx + dx));
        }
      }
    }

    // Escolha do monumento central conforme porte da praça e DNA
    if (k >= 3) {
      const mScale = clamp(0.95 + (k - 2) * 0.28 + mon * 0.30, 1.05, 2.15);
      const pick =
        mod > 0.62 && cHash % 3 === 0
          ? "arch"
          : orn > 0.45 && cHash % 2 === 0
            ? "fountain"
            : mon > 0.48 || cHash % 2 === 1
              ? "obelisk"
              : "fountain";

      if (pick === "fountain") {
        placeProp("urban_plaza_fountain_base", "solid", solidMat, cx, TOP_PLAZA, cz, mScale, mScale, mScale, 0, colMonumentStone, true);
        placeProp("urban_plaza_fountain_water", "water_fountain", fountainWaterMat, cx, TOP_PLAZA, cz, mScale, mScale, mScale, 0, new THREE.Color("#ffffff"), false);
      } else if (pick === "arch") {
        const aRot = (cHash % 2) * (Math.PI / 2);
        placeProp("urban_plaza_arch", "metal", metalMat, cx, TOP_PLAZA, cz, mScale, mScale, mScale, aRot, colMonumentStone, true);
        placeProp("urban_plaza_arch_glow", "lamp_glow", lampGlowMat, cx, TOP_PLAZA, cz, mScale, mScale, mScale, aRot, colMonumentGlow, false);
      } else {
        placeProp("urban_plaza_obelisk", "solid", solidMat, cx, TOP_PLAZA, cz, mScale, mScale, mScale, 0, colMonumentStone, true);
        placeProp("urban_plaza_obelisk_glow", "lamp_glow", lampGlowMat, cx, TOP_PLAZA, cz, mScale, mScale, mScale, 0, colMonumentGlow, false);
      }
    } else if (k === 2) {
      const mScale = clamp(0.84 + mon * 0.22, 0.85, 1.15);
      const pick = cHash % 3;
      if (pick === 0) {
        placeProp("urban_plaza_fountain_base", "solid", solidMat, cx, TOP_PLAZA, cz, mScale, mScale, mScale, 0, colMonumentStone, true);
        placeProp("urban_plaza_fountain_water", "water_fountain", fountainWaterMat, cx, TOP_PLAZA, cz, mScale, mScale, mScale, 0, new THREE.Color("#ffffff"), false);
      } else if (pick === 1) {
        placeProp("urban_plaza_gazebo", "solid", solidMat, cx, TOP_PLAZA, cz, mScale, mScale, mScale, 0, colMonumentStone, true);
      } else {
        placeProp("urban_plaza_obelisk", "solid", solidMat, cx, TOP_PLAZA, cz, mScale * 0.85, mScale * 0.85, mScale * 0.85, 0, colMonumentStone, true);
        placeProp("urban_plaza_obelisk_glow", "lamp_glow", lampGlowMat, cx, TOP_PLAZA, cz, mScale * 0.85, mScale * 0.85, mScale * 0.85, 0, colMonumentGlow, false);
      }
    }

    // Mobiliário de perímetro da praça (bancos voltados para o monumento, luminárias e floreiras)
    cells.forEach(([py, px], idx) => {
      if (occupied.has(py * W + px)) return;
      const wx = px - half + 0.5;
      const wz = py - half + 0.5;

      let outDir = -1;
      let nonPlazaCount = 0;
      for (let dIdx = 0; dIdx < 4; dIdx++) {
        const d = DIRS[dIdx];
        if (codeAt(py + d.dy, px + d.dx) !== 4) {
          nonPlazaCount++;
          if (outDir < 0) outDir = dIdx;
        }
      }
      if (nonPlazaCount === 0) return;

      const hCell = hashInts(seed + clusterIdx * 31, px, py);
      if (nonPlazaCount >= 2 || (px + py) % 3 === 0) {
        placeProp("urban_lamp_plaza_pole", "metal", metalMat, wx, TOP_PLAZA, wz, 1, 1, 1, 0, colPlazaIron, true);
        placeProp("urban_lamp_plaza_bulb", "lamp_glow", lampGlowMat, wx, TOP_PLAZA, wz, 1, 1, 1, 0, colLampWarm, false);
      } else if (hCell % 3 !== 0 && outDir >= 0) {
        // Banco posicionado junto à borda externa, virado para dentro da praça
        const d = DIRS[outDir];
        const inwardRot = (d.rot + Math.PI) % (Math.PI * 2);
        placeProp(
          "urban_bench",
          "solid",
          solidMat,
          wx + d.dx * 0.24,
          TOP_PLAZA,
          wz + d.dy * 0.24,
          1.05,
          1.05,
          1.05,
          inwardRot,
          colBenchWood,
          true
        );
      } else if (nat > 0.24 || orn > 0.35) {
        placeProp("urban_plaza_planter", "solid", solidMat, wx, TOP_PLAZA, wz, 1, 1, 1, 0, colMonumentStone, true);
        placeProp("urban_park_bush", "foliage", foliageMat, wx, TOP_PLAZA + 0.13, wz, 0.85, 0.9, 0.85, (hCell % 4) * 0.8, colMedianHedge, true);
      }
    });
  });

  // --- 5. Parques Arborizados (carvalhos, pinheiros, arbustos, trilhas e bancos) ---
  const baseFoliageHex = new THREE.Color()
    .lerpColors(new THREE.Color("#26804b"), new THREE.Color("#498938"), temp)
    .getHexString();

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[y][x] !== 5) continue;
      const wx = x - half + 0.5;
      const wz = y - half + 0.5;
      const rng = mulberry32(hashInts(seed + 557, x, y));

      const isInterior =
        codeAt(y - 1, x) === 5 &&
        codeAt(y + 1, x) === 5 &&
        codeAt(y, x - 1) === 5 &&
        codeAt(y, x + 1) === 5;

      // Pequenas clareiras/trilhas internas em parques maiores
      if (isInterior && (x + y) % 4 === 0) {
        placeProp("urban_park_stepping", "solid", solidMat, wx, TOP_PARK, wz, 1, 1, 1, rng() * Math.PI, colStepping, false);
        if (rng() < 0.62) {
          const bRot = Math.floor(rng() * 4) * (Math.PI / 2);
          placeProp("urban_bench", "solid", solidMat, wx + 0.22, TOP_PARK, wz - 0.18, 1, 1, 1, bRot, colBenchWood, true);
          placeProp("urban_lamp_plaza_pole", "metal", metalMat, wx - 0.26, TOP_PARK, wz + 0.24, 0.92, 0.92, 0.92, 0, colPlazaIron, true);
          placeProp("urban_lamp_plaza_bulb", "lamp_glow", lampGlowMat, wx - 0.26, TOP_PARK, wz + 0.24, 0.92, 0.92, 0.92, 0, colLampWarm, false);
        }
        continue;
      }

      const treeProb = clamp(lerp(0.46, 0.85, nat), 0.38, 0.88);
      if (rng() < treeProb) {
        const jx = (rng() - 0.5) * 0.30;
        const jz = (rng() - 0.5) * 0.30;
        const ts = lerp(0.76, 1.28, nat * 0.55 + rng() * 0.45) * (isInterior ? 1.06 : 0.90);
        const tRot = rng() * Math.PI * 2;

        const treeCol = adjustColor(`#${baseFoliageHex}`, {
          hueShift: (rng() - 0.5) * (0.05 + temp * 0.04),
          satScale: lerp(0.95, 0.72, det * 0.6),
          lightBias: (rng() - 0.5) * 0.09,
        });

        const pineBias = clamp(0.48 - temp * 0.30 + org * 0.15, 0.18, 0.65);
        if (rng() < pineBias) {
          placeProp("urban_tree_pine_trunk", "solid", solidMat, wx + jx, TOP_PARK, wz + jz, ts, ts, ts, tRot, colTrunk, true);
          placeProp("urban_tree_pine_crown", "foliage", foliageMat, wx + jx, TOP_PARK, wz + jz, ts, ts * (0.95 + rng() * 0.22), ts, tRot, treeCol, true);
        } else {
          placeProp("urban_tree_oak_trunk", "solid", solidMat, wx + jx, TOP_PARK, wz + jz, ts, ts, ts, tRot, colTrunk, true);
          placeProp("urban_tree_oak_crown", "foliage", foliageMat, wx + jx, TOP_PARK, wz + jz, ts, ts * (0.92 + rng() * 0.20), ts, tRot, treeCol, true);
        }

        if (rng() < 0.32 + nat * 0.28) {
          const bs = 0.68 + rng() * 0.42;
          const bushCol = adjustColor(`#${baseFoliageHex}`, {
            hueShift: (rng() - 0.5) * 0.05,
            lightBias: -0.03 + rng() * 0.07,
          });
          placeProp(
            "urban_park_bush",
            "foliage",
            foliageMat,
            wx - jx * 0.85,
            TOP_PARK,
            wz - jz * 0.85,
            bs,
            bs,
            bs,
            rng() * Math.PI,
            bushCol,
            true
          );
        }
      } else {
        if (rng() < 0.55) {
          const bs = 0.78 + rng() * 0.45;
          const bushCol = adjustColor(`#${baseFoliageHex}`, {
            hueShift: (rng() - 0.5) * 0.06,
            lightBias: (rng() - 0.5) * 0.07,
          });
          placeProp("urban_park_bush", "foliage", foliageMat, wx, TOP_PARK, wz, bs, bs, bs, rng() * Math.PI, bushCol, true);
        } else {
          placeProp("urban_park_stepping", "solid", solidMat, wx, TOP_PARK, wz, 1, 1, 1, rng() * Math.PI, colStepping, false);
        }
      }
    }
  }

  // --- 6. Miolos de Quadra e Sobras de TERRENO (praças de bolso) ---
  const courtyardBaseHex = new THREE.Color()
    .lerpColors(new THREE.Color("#486942"), new THREE.Color("#5a6c3e"), temp)
    .getHexString();
  const pocketDensity = clamp(lerp(0.28, 0.70, nat), 0.24, 0.74);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[y][x] !== 1 || hasBuilding[y * W + x]) continue;

      let touchesRoad = false;
      let emptyAdj = 0;
      for (const d of DIRS) {
        const ny = y + d.dy;
        const nx = x + d.dx;
        const nc = codeAt(ny, nx);
        if (isRoad(nc)) touchesRoad = true;
        else if (nc === 1 && ny >= 0 && ny < H && nx >= 0 && nx < W && !hasBuilding[ny * W + nx]) {
          emptyAdj++;
        }
      }
      // Evita entupir calçadas estreitas de 1 célula entre prédio e rua
      if (touchesRoad && emptyAdj < 2) continue;

      const rng = mulberry32(hashInts(seed + 701, x, y));
      const prob = touchesRoad ? pocketDensity * 0.55 : pocketDensity;
      if (rng() > prob) continue;

      const wx = x - half + 0.5;
      const wz = y - half + 0.5;
      const roll = rng();

      if (roll < 0.48) {
        const ts = lerp(0.65, 0.88, rng());
        const jx = (rng() - 0.5) * 0.20;
        const jz = (rng() - 0.5) * 0.20;
        const tRot = rng() * Math.PI * 2;
        const treeCol = adjustColor(`#${courtyardBaseHex}`, {
          hueShift: (rng() - 0.5) * 0.04,
          satScale: lerp(0.84, 0.52, det),
          lightBias: (rng() - 0.5) * 0.07,
        });
        if (rng() < 0.30) {
          placeProp("urban_tree_pine_trunk", "solid", solidMat, wx + jx, TOP_SIDEWALK, wz + jz, ts, ts, ts, tRot, colTrunk, true);
          placeProp("urban_tree_pine_crown", "foliage", foliageMat, wx + jx, TOP_SIDEWALK, wz + jz, ts, ts * 0.96, ts, tRot, treeCol, true);
        } else {
          placeProp("urban_tree_oak_trunk", "solid", solidMat, wx + jx, TOP_SIDEWALK, wz + jz, ts, ts, ts, tRot, colTrunk, true);
          placeProp("urban_tree_oak_crown", "foliage", foliageMat, wx + jx, TOP_SIDEWALK, wz + jz, ts, ts * 0.94, ts, tRot, treeCol, true);
        }
      } else if (roll < 0.78) {
        const bushCol = adjustColor(`#${courtyardBaseHex}`, {
          hueShift: (rng() - 0.5) * 0.04,
          satScale: lerp(0.82, 0.50, det),
          lightBias: -0.02 + rng() * 0.06,
        });
        placeProp("urban_plaza_planter", "solid", solidMat, wx, TOP_SIDEWALK, wz, 0.86, 0.86, 0.86, 0, colMonumentStone, true);
        placeProp("urban_park_bush", "foliage", foliageMat, wx, TOP_SIDEWALK + 0.11, wz, 0.72, 0.76, 0.72, rng() * Math.PI, bushCol, true);
      } else {
        const bRot = Math.floor(rng() * 4) * (Math.PI / 2);
        placeProp("urban_park_stepping", "solid", solidMat, wx, TOP_SIDEWALK, wz, 0.88, 1, 0.88, rng() * Math.PI, colStepping, false);
        placeProp("urban_bench", "solid", solidMat, wx + 0.12, TOP_SIDEWALK, wz - 0.10, 0.90, 0.90, 0.90, bRot, colBenchWood, true);
      }
    }
  }

  // --- 7. Píeres / Marinas avançando sobre a água ---
  const pierCandidates = [];
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      if (grid[y][x] !== 7 || orlaIsShore[y * W + x] === 1) continue;
      for (let dirIdx = 0; dirIdx < 4; dirIdx++) {
        const d = DIRS[dirIdx];
        if (codeAt(y + d.dy, x + d.dx) !== 0) continue;
        const lat1 = DIRS[(dirIdx + 1) % 4];
        const lat2 = DIRS[(dirIdx + 3) % 4];
        if (
          codeAt(y + lat1.dy, x + lat1.dx) !== 7 ||
          codeAt(y + lat2.dy, x + lat2.dx) !== 7 ||
          orlaIsShore[(y + lat1.dy) * W + (x + lat1.dx)] === 1 ||
          orlaIsShore[(y + lat2.dy) * W + (x + lat2.dx)] === 1
        ) {
          continue;
        }
        let openWater = true;
        for (let step = 1; step <= 5; step++) {
          const sy = y + d.dy * step;
          const sx = x + d.dx * step;
          if (codeAt(sy, sx) !== 0) {
            openWater = false;
            break;
          }
          if (step >= 2 && (codeAt(sy + lat1.dy, sx + lat1.dx) !== 0 || codeAt(sy + lat2.dy, sx + lat2.dx) !== 0)) {
            openWater = false;
            break;
          }
        }
        if (openWater) {
          pierCandidates.push({ x, y, dirIdx, key: hashInts(seed + 913, x * 31 + dirIdx, y) });
        }
        break;
      }
    }
  }

  pierCandidates.sort((a, b) => a.key - b.key);
  const chosenPiers = [];
  const maxPiers = clamp(Math.round(2 + (W / 60)), 2, 4);
  for (const cand of pierCandidates) {
    if (chosenPiers.length >= maxPiers) break;
    const tooClose = chosenPiers.some((p) => Math.hypot(p.x - cand.x, p.y - cand.y) < 10);
    if (!tooClose) chosenPiers.push(cand);
  }

  const colPierWood = new THREE.Color("#8b6343").lerp(new THREE.Color("#6e533c"), det * 0.5);
  const colPierPiling = new THREE.Color("#4f3827");
  const boatHullPalette = [
    new THREE.Color("#e2e8f0"),
    new THREE.Color("#cbd5e1"),
    new THREE.Color("#b4533c"),
    new THREE.Color("#335c81"),
  ];
  const colBoatCabin = new THREE.Color("#f8fafc");

  chosenPiers.forEach((pier, pIdx) => {
    const d = DIRS[pier.dirIdx];
    const lat = DIRS[(pier.dirIdx + 1) % 4];
    const rngP = mulberry32(hashInts(seed + 977, pier.x, pier.y + pIdx));
    const pierLen = 3 + (pier.key % 3); // 3 a 5 células
    const deckY = TOP_PROMENADE - 0.03;

    for (let step = 1; step <= pierLen; step++) {
      const px = pier.x + d.dx * step - half + 0.5;
      const pz = pier.y + d.dy * step - half + 0.5;
      placeProp("pier_deck", "solid", solidMat, px, deckY, pz, 1, 1, 1, d.rot, colPierWood, true);

      // Par de estacas até abaixo da linha d'água
      for (const side of [-0.36, 0.36]) {
        const sx = px + lat.dx * side;
        const sz = pz + lat.dy * side;
        placeProp("pier_piling", "solid", solidMat, sx, deckY - 0.24, sz, 1, 1, 1, 0, colPierPiling, true);
      }

      if (step === pierLen) {
        // Cabeços e lanterna na ponta do píer (reage ao updateClimate via lampGlowMat)
        placeProp("pier_bollard", "metal", metalMat, px + lat.dx * 0.34, deckY + 0.12, pz + lat.dy * 0.34, 1, 1, 1, 0, colPlazaIron, true);
        placeProp("urban_lamp_plaza_pole", "metal", metalMat, px - lat.dx * 0.30, deckY + 0.04, pz - lat.dy * 0.30, 0.88, 0.88, 0.88, 0, colPlazaIron, true);
        placeProp("urban_lamp_plaza_bulb", "lamp_glow", lampGlowMat, px - lat.dx * 0.30, deckY + 0.04, pz - lat.dy * 0.30, 0.88, 0.88, 0.88, 0, colLampWarm, false);
      }
    }

    // 1 a 2 barquinhos low-poly atracados ao lado do píer
    const nBoats = rngP() < 0.55 ? 2 : 1;
    for (let bIdx = 0; bIdx < nBoats; bIdx++) {
      const sideSign = bIdx === 0 ? 1 : -1;
      const boatStep = Math.min(pierLen, 2 + bIdx);
      const bx = pier.x + d.dx * boatStep + lat.dx * (0.78 * sideSign) - half + 0.5;
      const bz = pier.y + d.dy * boatStep + lat.dy * (0.78 * sideSign) - half + 0.5;
      const hullCol = boatHullPalette[(pier.key + bIdx) % boatHullPalette.length];
      const boatRot = d.rot + (rngP() - 0.5) * 0.12;
      placeProp("pier_boat_hull", "solid", solidMat, bx, -0.09, bz, 1, 1, 1, boatRot, hullCol, true);
      placeProp("pier_boat_cabin", "solid", solidMat, bx - d.dx * 0.08, -0.01, bz - d.dy * 0.08, 1, 1, 1, boatRot, colBoatCabin, true);
    }
  });

  // --- Montagem final dos InstancedMeshes de props urbanos ---
  for (const bucket of propBuckets.values()) {
    const count = bucket.matrices.length;
    if (!count) continue;
    const inst = new THREE.InstancedMesh(bucket.geo, bucket.mat, count);
    inst.castShadow = bucket.castShadow;
    inst.receiveShadow = true;

    for (let i = 0; i < count; i++) {
      inst.setMatrixAt(i, bucket.matrices[i]);
      inst.setColorAt(i, bucket.colors[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }

  function updateClimate(nextClimate) {
    lampGlowMat.emissiveIntensity = computeLampEmissive(nextClimate);
    const lum = nextClimate?.lum ?? 0.5;
    fountainWaterMat.emissiveIntensity = lerp(0.55, 0.16, clamp(lum, 0, 1));
    foamMat.opacity = lerp(0.24, 0.48, clamp(lum, 0, 1));
    if (nextClimate?.horizonColor) {
      foamMat.color.copy(nextClimate.horizonColor).lerp(new THREE.Color("#e0f2fe"), 0.65);
    }
  }

  updateClimate(climateState);

  function dispose() {
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
    groundTex.list.forEach((t) => t.dispose());
  }

  return { group, updateClimate, dispose };
}
