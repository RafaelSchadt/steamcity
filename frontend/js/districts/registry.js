import { ACTION_MODULE } from "./acao.js";
import { AVENTURA_MODULE } from "./aventura.js";
import { RPG_MODULE } from "./rpg.js";
import { SIMULACAO_MODULE } from "./simulacao.js";
import { TERROR_MODULE } from "./terror.js";
import { generateIndieHouseFacade, INDIE_HOUSE_STYLE } from "./indie.js";
import {
  buildEsportesGeometries,
  buildGenericDistrictBuilding,
  GENERIC_DISTRICT_CONFIGS,
} from "./genericDistricts.js";

export const DISTRICT_KEYS = [
  "acao",
  "aventura",
  "simulacao",
  "rpg",
  "indie_casual",
  "terror_sobrevivencia",
  "estrategia",
  "esportes_corrida",
];

// Registro central: para converter qualquer um dos 5 distritos restantes em S-tier,
// basta criar js/districts/<nome>.js e adicioná-lo a BESPOKE_MODULES!
const BESPOKE_MODULES = [ACTION_MODULE, AVENTURA_MODULE, SIMULACAO_MODULE, RPG_MODULE, TERROR_MODULE];

export const DISTRICT_MODULES = {};

for (const mod of BESPOKE_MODULES) {
  DISTRICT_MODULES[mod.key] = mod;
}

for (const [key, cfg] of Object.entries(GENERIC_DISTRICT_CONFIGS)) {
  if (!DISTRICT_MODULES[key]) {
    DISTRICT_MODULES[key] = {
      key,
      config: cfg,
      generateFacade: null,
      generateHouseFacade: key === "indie_casual" ? generateIndieHouseFacade : null,
      houseStyle: key === "indie_casual" ? INDIE_HOUSE_STYLE : null,
      buildGeometries: key === "esportes_corrida" ? buildEsportesGeometries : null,
      buildBuilding: buildGenericDistrictBuilding,
    };
  }
}

export const DISTRICT_CONFIG = Object.fromEntries(
  DISTRICT_KEYS.map((key) => [key, DISTRICT_MODULES[key].config])
);

export function getDistrictModule(districtKey) {
  return DISTRICT_MODULES[districtKey] || DISTRICT_MODULES.simulacao;
}
