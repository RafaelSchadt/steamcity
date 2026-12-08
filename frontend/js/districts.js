import * as THREE from "three";
import { DISTRICT_CONFIG, DISTRICT_KEYS, getDistrictModule } from "./districts/registry.js";
import { adjustColor, clamp, lerp } from "./utils.js";

export { DISTRICT_CONFIG, DISTRICT_KEYS, getDistrictModule };

export function shouldUseTerraceFoliage(districtKey, nat) {
  const rule = DISTRICT_CONFIG[districtKey]?.allowTerraceFoliage;
  if (rule === true) return true;
  if (rule === "med_nat") return nat > 0.45;
  if (rule === "high_nat") return nat > 0.68;
  return false;
}

export function pickArchetype(districtKey, footprint, height, bp, rng, landmarkResolver = null) {
  const mod = getDistrictModule(districtKey);
  const cfg = mod.config;
  const variety = bp?.visual_variedade_arquitetonica ?? 0.6;

  if (cfg.variantsByTier) {
    const tier = clamp(Math.round(footprint), 1, 5);
    const pool = cfg.variantsByTier[tier] || cfg.variantsByTier[1];
    const picked = pool[Math.floor(rng() * pool.length)];
    if (tier === 5 && landmarkResolver) {
      return landmarkResolver.pickUniqueWonderVariant(districtKey, picked, pool);
    }
    return picked;
  }

  const list = cfg.archetypes;
  if (footprint >= 4 || height >= 14) {
    if (rng() < lerp(0.15, 0.38, variety)) {
      return list[Math.min(1, list.length - 1)];
    }
    return list[list.length - 1];
  }

  if (footprint === 1 && height < 4.5) {
    if (rng() < lerp(0.08, 0.30, variety)) {
      return list[1];
    }
    return list[0];
  }

  const eligible = list.filter((a) => footprint >= a.minFp && footprint <= a.maxFp);
  const pool = eligible.length ? eligible : list;
  if (variety < 0.25) return pool[0];
  return pool[Math.floor(rng() * pool.length)];
}

export function computeBuildingPalette(b, bp, rng) {
  const cfg = DISTRICT_CONFIG[b.district] || DISTRICT_CONFIG.simulacao;
  const temp = bp?.visual_paleta_temperatura ?? 0.5;
  const det = bp?.dna_deterioracao ?? 0.2;
  const lum = bp?.dna_luminosidade ?? 0.5;
  const shift = typeof b.paleta_shift === "number" ? b.paleta_shift : 0.35;

  const bodyPool = cfg.palette.body;
  const baseHex = bodyPool[Math.floor(rng() * bodyPool.length)];

  const hueDrift = (shift - 0.45) * 0.065 + (rng() - 0.5) * 0.02;
  const satScale = clamp((0.88 + temp * 0.22) * (1 - det * 0.28), 0.35, 1.2);
  const lightBias = (rng() - 0.5) * 0.06 + (lum - 0.5) * 0.04 - det * 0.05;

  const bodyColor = adjustColor(baseHex, { hueShift: hueDrift, satScale, lightBias });
  const podiumColor = adjustColor(cfg.palette.podium, {
    hueShift: hueDrift * 0.4,
    satScale: satScale * 0.85,
    lightBias: lightBias * 0.4,
  });
  const crownColor = adjustColor(cfg.palette.crown, {
    hueShift: hueDrift * 0.6,
    satScale,
    lightBias: lightBias * 0.5 + 0.02,
  });
  const accentColor = new THREE.Color(cfg.palette.accent);
  if (temp > 0.68) accentColor.lerp(new THREE.Color("#fbbf24"), 0.1);
  else if (temp < 0.32) accentColor.lerp(new THREE.Color("#38bdf8"), 0.08);

  const redAccentColor = new THREE.Color(cfg.palette.redAccent || "#dc2626");
  const steelLightColor = adjustColor(cfg.palette.steelLight || "#cfd8e3", {
    lightBias: (rng() - 0.5) * 0.04,
  });
  const crateColor = adjustColor(cfg.palette.crate || "#b9894f", {
    lightBias: (rng() - 0.5) * 0.06,
  });
  const goldColor = adjustColor(cfg.palette.gold || "#eab308", {
    lightBias: (rng() - 0.5) * 0.05,
  });
  const timberColor = adjustColor(cfg.palette.timber || "#5c4033", {
    lightBias: (rng() - 0.5) * 0.05,
  });
  const rustColor = adjustColor(cfg.palette.rust || "#7c3f2c", {
    hueShift: (rng() - 0.5) * 0.02,
    lightBias: (rng() - 0.5) * 0.06,
  });
  const eerieColor = new THREE.Color(cfg.palette.eerie || "#e0862b");
  const biohazardColor = adjustColor(cfg.palette.biohazard || "#d4b038", {
    lightBias: (rng() - 0.5) * 0.05,
  });
  const roofHexes = cfg.palette.roofs || [cfg.palette.crown, cfg.palette.crown, cfg.palette.crown];
  const roofPalette = roofHexes.map((hex) =>
    adjustColor(hex, {
      hueShift: hueDrift * 0.45,
      satScale: clamp(satScale, 0.55, 1.15),
      lightBias: (rng() - 0.5) * 0.05 + (lum - 0.5) * 0.03,
    })
  );
  const arcaneColor = new THREE.Color(cfg.palette.arcane || "#c084fc");
  const foliageGoldColor = adjustColor("#d4a038", {
    hueShift: (rng() - 0.5) * 0.03,
    lightBias: (rng() - 0.5) * 0.06,
  });
  const cypressColor = adjustColor("#385d3c", {
    hueShift: (rng() - 0.5) * 0.03,
    lightBias: (rng() - 0.5) * 0.05,
  });

  const foliagePool = ["#4d7c47", "#5b844a", "#426d48"];
  const foliageColor = adjustColor(foliagePool[Math.floor(rng() * foliagePool.length)], {
    hueShift: (temp - 0.5) * 0.04,
    satScale: clamp(0.95 - det * 0.35, 0.45, 1.05),
    lightBias: (rng() - 0.5) * 0.06,
  });

  return {
    bodyColor,
    podiumColor,
    crownColor,
    roofPalette,
    accentColor,
    arcaneColor,
    redAccentColor,
    steelLightColor,
    crateColor,
    goldColor,
    timberColor,
    rustColor,
    eerieColor,
    biohazardColor,
    foliageColor,
    foliageGoldColor,
    cypressColor,
  };
}
