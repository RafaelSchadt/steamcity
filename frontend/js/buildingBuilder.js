import * as THREE from "three";
import { buildCompoundBuilding, buildPalaceBuilding } from "./archetypes/horizontalCompounds.js";
import { buildHouseBuilding, buildRowhouseBuilding } from "./archetypes/residential.js";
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

function horizontalArchetypeLabel(buildingClass, district, frontCells, depthCells) {
  const dims = `${frontCells}×${depthCells}`;
  if (buildingClass === "house") {
    if (district === "acao") return `Posto Residencial (${dims})`;
    if (district === "terror_sobrevivencia") return `Casa Abandonada (${dims})`;
    if (district === "rpg") return `Chalé de Pedra (${dims})`;
    return `Casa Residencial (${dims})`;
  }
  if (buildingClass === "rowhouse") {
    const n = Math.max(2, Math.round(frontCells));
    if (district === "acao") return `Alojamento Geminado (${n} unid.)`;
    if (district === "terror_sobrevivencia") return `Sobrado Geminado (${n} unid.)`;
    return `Casas Geminadas (${n} unid.)`;
  }
  if (buildingClass === "compound") {
    if (district === "acao") return `Base Tática Horizontal (${dims})`;
    if (district === "terror_sobrevivencia") return `Clínica Horizontal (${dims})`;
    if (district === "rpg") return `Pátio da Guilda (${dims})`;
    return `Complexo Horizontal (${dims})`;
  }
  if (buildingClass === "palace") {
    if (district === "esportes_corrida") return `Grande Arena (${dims})`;
    if (district === "acao") return `Quartel-General (${dims})`;
    if (district === "terror_sobrevivencia") return `Sanatório Horizontal (${dims})`;
    if (district === "rpg") return `Palácio de Solária (${dims})`;
    return `Grande Palácio (${dims})`;
  }
  return null;
}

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

  const activeDistricts = [...new Set(buildings.map((b) => b.district || "simulacao"))];
  const lib = getGeometryLibrary(activeDistricts);

  const nat = bp.dna_naturalidade ?? 0.5;
  const variety = bp.visual_variedade_arquitetonica ?? 0.6;
  const marcoDens = bp.visual_densidade_marcos ?? 0.5;

  const sortedHeights = buildings.map((b) => Number(b.height || 1)).sort((a, b) => b - a);
  const landmarkCount = clamp(Math.round(buildings.length * lerp(0.02, 0.065, marcoDens)), 2, 14);
  const landmarkCutoff = sortedHeights[Math.min(landmarkCount - 1, sortedHeights.length - 1)] || 12;

  const landmarkResolver = createLandmarkResolver(buildings);
  const landmarkWinnerByDistrict = new Map();
  buildings.forEach((b, idx) => {
    const bClass = b.building_class || "tower";
    if (bClass !== "tower" && bClass !== "palace") return;

    const gridW = Math.max(1, Number(b.width || b.footprint || 1));
    const gridD = Math.max(1, Number(b.depth || b.footprint || 1));
    const fp = Math.max(gridW, gridD);
    const rawH = Math.max(0.9, Number(b.height || 1.8));
    const hours = Number(b.hours || 0);
    const qualifies = fp >= 4 || Boolean(b.is_landmark) || (rawH >= landmarkCutoff && fp >= 3);
    if (!qualifies) return;

    const district = b.district || "simulacao";
    const priority = fp >= 4 || Boolean(b.is_landmark) ? 1 : 0;
    const prev = landmarkWinnerByDistrict.get(district);
    if (
      !prev ||
      priority > prev.priority ||
      (priority === prev.priority && (hours > prev.hours || (hours === prev.hours && rawH > prev.rawH)))
    ) {
      landmarkWinnerByDistrict.set(district, { idx, priority, hours, rawH });
    }
  });

  const collector = createInstanceCollector(lib);
  const proxyEntries = [];

  buildings.forEach((b, idx) => {
    const gridW = Math.max(1, Number(b.width || b.footprint || 1));
    const gridD = Math.max(1, Number(b.depth || b.footprint || 1));
    const fp = Math.max(gridW, gridD);
    const buildingClass = b.building_class || "tower";

    const rawH = Math.max(0.9, Number(b.height || 1.8));
    const shapedH = shapeCityHeight(rawH, buildingClass);
    const wx = Number(b.x) - half + gridW / 2;
    const wz = Number(b.y) - half + gridD / 2;

    const rng = mulberry32(hashInts(seed, Number(b.appid || idx), idx + 17));
    const district = b.district || "simulacao";
    const districtMod = getDistrictModule(district);

    const facing =
      typeof b.facing === "number"
        ? ((b.facing % 4) + 4) % 4
        : variety > 0.2
          ? Math.floor(rng() * 4)
          : 0;
    const rotY = facing * (Math.PI / 2);

    // Converte dimensões do grid (X × Y) para o referencial local do prédio (frente em +Z):
    // facing 0/2 (Sul/Norte) -> frente = gridW, prof = gridD
    // facing 1/3 (Leste/Oeste) -> frente = gridD, prof = gridW
    const isEW = facing % 2 === 1;
    const frontCells = isEW ? gridD : gridW;
    const depthCells = isEW ? gridW : gridD;

    const padW = frontCells === 1 ? 0.84 : frontCells === 2 ? 0.90 : 0.94;
    const padD = depthCells === 1 ? 0.84 : depthCells === 2 ? 0.90 : 0.94;
    const lotW = frontCells * padW;
    const lotD = depthCells * padD;

    const arch = pickArchetype(district, fp, rawH, bp, rng, landmarkResolver);
    const pal = computeBuildingPalette(b, bp, rng);
    const isLandmark = landmarkWinnerByDistrict.get(district)?.idx === idx;
    const useFoliage = shouldUseTerraceFoliage(district, nat);

    const buildCtx = {
      district,
      fp,
      frontCells,
      depthCells,
      buildingClass,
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
      placePart: collector.placePart,
    };

    let renderedH;
    if (buildingClass === "house") {
      renderedH = buildHouseBuilding(buildCtx);
    } else if (buildingClass === "rowhouse") {
      renderedH = buildRowhouseBuilding(buildCtx);
    } else if (buildingClass === "compound") {
      renderedH = buildCompoundBuilding(buildCtx);
    } else if (buildingClass === "palace") {
      renderedH = buildPalaceBuilding(buildCtx);
    } else {
      renderedH = districtMod.buildBuilding(buildCtx);
    }

    if (!Number.isFinite(renderedH) || renderedH <= 0) {
      renderedH = shapedH;
    }

    const specialInfo = landmarkResolver.decorateLandmarkIfApplicable({
      ...buildCtx,
      renderedH,
    });
    const finalH = specialInfo?.totalHeight || renderedH;
    const displayArchName =
      horizontalArchetypeLabel(buildingClass, district, frontCells, depthCells) || arch.name;

    const metaIndex = buildingMeta.length;
    buildingMeta.push({
      ...b,
      width: gridW,
      depth: gridD,
      frontCells,
      depthCells,
      footprint: fp,
      building_class: buildingClass,
      height: shapedH,
      rawHeight: rawH,
      archetypeName: displayArchName,
      isLandmark: isLandmark || Boolean(specialInfo),
      specialBadge: specialInfo?.specialBadge || null,
      worldPos: new THREE.Vector3(wx, GROUND_TOP_Y + finalH / 2, wz),
      lotSize: Math.max(lotW, lotD),
    });

    proxyEntries.push({
      wx,
      wz,
      width: lotW * 0.96,
      depth: lotD * 0.96,
      height: finalH,
      rotY,
      metaIndex,
    });
  });

  collector.flushToGroup(group);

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
