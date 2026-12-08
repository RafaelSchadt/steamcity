import { buildSharedBuildingGeometries, buildUrbanGeometries } from "./core/sharedGeometries.js";
import { DISTRICT_KEYS, getDistrictModule } from "./districts/registry.js";
import { buildLandmarkGeometries } from "./landmarks/specialLandmarks.js";

let cachedBaseLib = null;
const loadedDistrictGeos = new Set();
let landmarksLoaded = false;

/**
 * Inicializa as primitivas base + urbanismo uma única vez e carrega sob demanda (lazy)
 * apenas as geometrias dos distritos efetivamente presentes na cidade do jogador.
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

  if (!landmarksLoaded) {
    buildLandmarkGeometries(cachedBaseLib);
    landmarksLoaded = true;
  }

  return cachedBaseLib;
}
