import * as THREE from "three";
import {
  buildPickingProxyMesh,
  createInstanceCollector,
  GROUND_TOP_Y,
  shapeCityHeight,
} from "./core/instancing.js";
import {
  computeBuildingPalette,
  getDistrictModule,
  pickArchetype,
  shouldUseTerraceFoliage,
} from "./districts.js";
import { getGeometryLibrary } from "./geometries.js";
import { createLandmarkResolver } from "./landmarks/specialLandmarks.js";
import { clamp, hashInts, lerp, mulberry32 } from "./utils.js";

export function buildDistrictBuildings(data, cityMaterials) {
  const buildings = data.buildings || [];
  const bp = data.urban_blueprint || {};
  const gridSize = data.grid_size || (data.grid ? data.grid.length : 60);
  const half = gridSize / 2;
  const seed = Number(data.seed || 1337);

  const group = new THREE.Group();
  const buildingMeta = [];
  const pickables = [];

  if (!buildings.length) {
    return { group, buildingMeta, pickables, dispose() {} };
  }

  // Carrega sob demanda apenas as geometrias dos distritos existentes na biblioteca deste jogador
  const activeDistricts = [...new Set(buildings.map((b) => b.district || "simulacao"))];
  const lib = getGeometryLibrary(activeDistricts);

  const nat = bp.dna_naturalidade ?? 0.5;
  const variety = bp.visual_variedade_arquitetonica ?? 0.6;
  const marcoDens = bp.visual_densidade_marcos ?? 0.5;

  const sortedHeights = buildings.map((b) => Number(b.height || 1)).sort((a, b) => b - a);
  const landmarkCount = clamp(Math.round(buildings.length * lerp(0.02, 0.065, marcoDens)), 2, 14);
  const landmarkCutoff = sortedHeights[Math.min(landmarkCount - 1, sortedHeights.length - 1)] || 12;

  const landmarkResolver = createLandmarkResolver(buildings);
  const collector = createInstanceCollector(lib);
  const proxyEntries = [];

  buildings.forEach((b, idx) => {
    const fp = Math.max(1, Number(b.footprint || 1));
    const rawH = Math.max(0.9, Number(b.height || 1.8));
    const shapedH = shapeCityHeight(rawH);
    const wx = Number(b.x) - half + fp / 2;
    const wz = Number(b.y) - half + fp / 2;

    const rng = mulberry32(hashInts(seed, Number(b.appid || idx), idx + 17));
    const district = b.district || "simulacao";
    const districtMod = getDistrictModule(district);

    const arch = pickArchetype(district, fp, rawH, bp, rng, landmarkResolver);
    const pal = computeBuildingPalette(b, bp, rng);
    const isLandmark = Boolean(b.is_landmark) || (rawH >= landmarkCutoff && fp >= 3);
    const useFoliage = shouldUseTerraceFoliage(district, nat);

    const pad = fp === 1 ? 0.84 : fp === 2 ? 0.88 : 0.92;
    const lotW = fp * pad;
    const rotY =
      typeof b.facing === "number"
        ? (((b.facing % 4) + 4) % 4) * (Math.PI / 2)
        : variety > 0.2
          ? Math.floor(rng() * 4) * (Math.PI / 2)
          : 0;

    const buildCtx = {
      district,
      fp,
      rawH,
      wx,
      wz,
      lotW,
      rotY,
      pal,
      idx,
      arch,
      isLandmark,
      useFoliage,
      bp,
      rng,
      cityMaterials,
      placePart: collector.placePart,
    };

    let renderedH = districtMod.buildBuilding(buildCtx);
    if (!Number.isFinite(renderedH) || renderedH <= 0) {
      renderedH = shapedH;
    }

    // Verifica e aplica Marcos Especiais (ex.: Jogo #1 mais jogado da conta)
    const specialInfo = landmarkResolver.decorateLandmarkIfApplicable({
      ...buildCtx,
      renderedH,
    });
    const finalH = specialInfo?.totalHeight || renderedH;

    const metaIndex = buildingMeta.length;
    buildingMeta.push({
      ...b,
      footprint: fp,
      height: shapedH,
      rawHeight: rawH,
      archetypeName: arch.name,
      isLandmark: isLandmark || Boolean(specialInfo),
      specialBadge: specialInfo?.specialBadge || null,
      worldPos: new THREE.Vector3(wx, GROUND_TOP_Y + finalH / 2, wz),
      lotSize: lotW,
    });

    proxyEntries.push({
      wx,
      wz,
      width: lotW * 0.96,
      depth: lotW * 0.96,
      height: finalH,
      rotY,
      metaIndex,
    });
  });

  collector.flushToGroup(group);

  // 1 único InstancedMesh invisível de caixas proxy -> raycast 95% mais rápido que varrer ~80 meshes detalhados
  const proxyMesh = buildPickingProxyMesh(lib.box, proxyEntries);
  if (proxyMesh) {
    group.add(proxyMesh);
    pickables.push(proxyMesh);
  }

  return {
    group,
    buildingMeta,
    pickables,
    dispose() {
      if (proxyMesh) {
        proxyMesh.material.dispose();
      }
    },
  };
}
