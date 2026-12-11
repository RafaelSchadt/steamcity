import { buildCottageKitGeometries } from "./archetypes/cottageKit.js";
import { buildCompoundGeometries } from "./archetypes/horizontalCompounds.js";
import { buildResidentialGeometries } from "./archetypes/residential.js";
import { ensureDistrictKits } from "./core/glbKitLoader.js";
import { buildSharedBuildingGeometries, buildUrbanGeometries } from "./core/sharedGeometries.js";
import { DISTRICT_KEYS, getDistrictModule } from "./districts/registry.js";
import { buildLandmarkGeometries } from "./landmarks/specialLandmarks.js";

let cachedBaseLib = null;
const loadedDistrictGeos = new Set();
let extrasLoaded = false;

/**
 * Inicializa primitivas base + urbanismo + arquétipos horizontais uma única vez
 * e carrega sob demanda (lazy) apenas as geometrias dos distritos presentes na cidade.
 */
export function getGeometryLibrary(activeDistrictKeys = null) {
  if (!cachedBaseLib) {
    cachedBaseLib = {};
    buildSharedBuildingGeometries(cachedBaseLib);
    buildUrbanGeometries(cachedBaseLib);
  }

  const keysToEnsure = activeDistrictKeys || DISTRICT_KEYS;
  for (const key of keysToEnsure) {
    if (loadedDistrictGeos.has(key)) continue;
    const mod = getDistrictModule(key);
    if (mod?.buildGeometries) {
      mod.buildGeometries(cachedBaseLib);
    }
    loadedDistrictGeos.add(key);
  }

  if (!extrasLoaded) {
    buildResidentialGeometries(cachedBaseLib);
    buildCottageKitGeometries(cachedBaseLib);
    buildCompoundGeometries(cachedBaseLib);
    buildLandmarkGeometries(cachedBaseLib);
    extrasLoaded = true;
  }

  return cachedBaseLib;
}

/**
 * Garante que os kits .glb externos dos distritos ativos estejam carregados em cachedBaseLib
 * antes da construção dos prédios.
 */
export async function ensureDistrictGeometryKits(activeDistrictKeys = null) {
  const lib = getGeometryLibrary(activeDistrictKeys);
  await ensureDistrictKits(activeDistrictKeys, lib);
  return lib;
}
