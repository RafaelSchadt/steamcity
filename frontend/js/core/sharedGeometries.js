import * as THREE from "three";
import { box, cyl, ico, makePitchedRoof, makeSlantedBlock, mergeParts } from "./primitives.js";

export function buildSharedBuildingGeometries(lib) {
  // --- BASES (PODIUMS) ---
  lib.plinth_podium = mergeParts([
    box(0.96, 0.84, 0.96, 0, -0.08, 0),
    box(1.02, 0.16, 1.02, 0, 0.42, 0),
  ]);
  lib.chamfer_podium = mergeParts([
    cyl(0.64, 0.72, 0.86, 8, 0, -0.07, 0, Math.PI / 8),
    cyl(0.68, 0.66, 0.14, 8, 0, 0.43, 0, Math.PI / 8),
  ]);
  lib.stepped_podium = mergeParts([
    box(1.02, 0.50, 1.02, 0, -0.25, 0),
    box(0.88, 0.50, 0.88, 0, 0.25, 0),
  ]);
  lib.grand_podium = mergeParts([
    box(1.04, 0.36, 1.04, 0, -0.32, 0),
    box(0.94, 0.48, 0.94, 0, 0.10, 0),
    box(1.02, 0.16, 1.02, 0, 0.42, 0),
  ]);
  lib.buttress_podium = mergeParts([
    box(0.90, 1.0, 0.90),
    box(1.06, 0.78, 0.22, 0, -0.11, 0),
    box(0.22, 0.78, 1.06, 0, -0.11, 0),
    box(1.0, 0.16, 1.0, 0, 0.42, 0),
  ]);
  lib.bastion_turrets = mergeParts([
    box(0.90, 0.88, 0.90, 0, -0.06, 0),
    cyl(0.14, 0.17, 1.0, 8, 0.42, 0, 0.42),
    cyl(0.14, 0.17, 1.0, 8, -0.42, 0, 0.42),
    cyl(0.14, 0.17, 1.0, 8, 0.42, 0, -0.42),
    cyl(0.14, 0.17, 1.0, 8, -0.42, 0, -0.42),
  ]);
  lib.aero_podium = mergeParts([
    cyl(0.60, 0.64, 0.76, 16, 0, -0.12, 0),
    cyl(0.68, 0.62, 0.24, 16, 0, 0.38, 0),
  ]);

  // --- SHAFTS ---
  lib.box = box(1, 1, 1);
  lib.chamfer_box = cyl(0.66, 0.66, 1, 8, 0, 0, 0, Math.PI / 8);
  lib.octa_tower = cyl(0.56, 0.58, 1, 8, 0, 0, 0, Math.PI / 8);
  lib.cyl_tower = cyl(0.52, 0.52, 1, 16);

  lib.brutalist_ribbed = mergeParts([
    box(0.88, 1.0, 0.88),
    box(0.18, 1.0, 1.04, -0.34, 0, 0),
    box(0.18, 1.0, 1.04, 0.34, 0, 0),
    box(1.04, 1.0, 0.18, 0, 0, -0.34),
    box(1.04, 1.0, 0.18, 0, 0, 0.34),
  ]);

  lib.twin_slab = mergeParts([
    box(0.40, 1.0, 0.96, -0.28, 0, 0),
    box(0.40, 1.0, 0.96, 0.28, 0, 0),
    box(0.24, 0.94, 0.50, 0, -0.03, 0),
  ]);

  lib.cross_tower = mergeParts([
    box(1.0, 1.0, 0.56),
    box(0.56, 1.0, 1.0),
  ]);

  lib.terrace_body = mergeParts([
    box(1.0, 0.42, 1.0, 0, -0.29, 0),
    box(0.84, 0.34, 0.84, 0.05, 0.09, -0.05),
    box(0.68, 0.24, 0.68, 0.10, 0.38, -0.10),
  ]);

  lib.cantilever_tech = mergeParts([
    box(0.76, 1.0, 0.76),
    box(0.22, 1.0, 0.28, 0.42, 0, 0),
    box(1.02, 0.07, 1.02, 0, -0.32, 0),
    box(1.02, 0.07, 1.02, 0, 0.0, 0),
    box(1.02, 0.07, 1.02, 0, 0.32, 0),
  ]);

  lib.gothic_buttress = mergeParts([
    box(0.78, 1.0, 0.78),
    box(0.14, 1.0, 0.18, -0.40, 0, 0.38),
    box(0.14, 1.0, 0.18, 0.40, 0, 0.38),
    box(0.14, 1.0, 0.18, -0.40, 0, -0.38),
    box(0.14, 1.0, 0.18, 0.40, 0, -0.38),
    box(0.14, 0.96, 1.02, 0, -0.02, 0),
    box(1.02, 0.96, 0.14, 0, -0.02, 0),
  ]);

  lib.artdeco_fluted = mergeParts([
    box(0.94, 1.0, 0.68),
    box(0.68, 1.0, 0.94),
    box(0.42, 1.0, 1.02),
    box(1.02, 1.0, 0.42),
  ]);

  lib.offset_loft = mergeParts([
    box(0.96, 0.54, 0.92, -0.02, -0.23, 0),
    box(0.76, 0.46, 0.80, 0.11, 0.27, 0.06),
    box(0.26, 0.36, 0.30, -0.42, 0.06, -0.18),
  ]);

  lib.industrial_silo = mergeParts([
    cyl(0.32, 0.33, 1.0, 12, -0.20, 0, 0),
    cyl(0.32, 0.33, 1.0, 12, 0.20, 0, 0),
    box(0.34, 0.96, 0.44, 0, -0.02, 0),
    box(0.16, 1.0, 0.22, 0, 0, 0.36),
  ]);

  lib.aero_fin_tower = mergeParts([
    cyl(0.46, 0.50, 1.0, 16),
    box(0.14, 1.0, 1.08, 0, 0, 0),
    box(1.06, 0.08, 0.30, 0, 0.25, 0),
    box(1.06, 0.08, 0.30, 0, -0.20, 0),
  ]);

  // --- STRUCTURAL TRIM & CROSS-DISTRICT HELPERS ---
  lib.cornice_slab = box(1.04, 1.0, 1.04);
  lib.acao_stripe_band = box(1.035, 1.0, 1.035);
  lib.rpg_rose_window = (() => {
    const disc = cyl(0.46, 0.46, 1.0, 12);
    disc.rotateX(Math.PI / 2);
    return disc;
  })();
  lib.acao_helipad_mark = (() => {
    const ring = new THREE.TorusGeometry(0.42, 0.042, 6, 20);
    ring.rotateX(Math.PI / 2);
    ring.scale(1.0, 0.4, 1.0);
    return mergeParts([
      ring,
      box(0.08, 0.28, 0.42, -0.14, 0, 0),
      box(0.08, 0.28, 0.42, 0.14, 0, 0),
      box(0.28, 0.28, 0.08, 0, 0, 0),
    ]);
  })();

  // --- CROWNS ---
  lib.sloped_skylight = mergeParts([
    makeSlantedBlock(0.98, 0.72, 0.98, 0.26),
    box(0.56, 0.18, 0.56, 0.10, -0.10, 0),
  ]);
  lib.garden_pergola = mergeParts([
    box(1.02, 0.22, 1.02, 0, -0.39, 0),
    box(0.88, 0.08, 0.14, 0, 0.16, -0.32),
    box(0.88, 0.08, 0.14, 0, 0.16, 0),
    box(0.88, 0.08, 0.14, 0, 0.16, 0.32),
    box(0.10, 0.50, 0.10, -0.36, -0.08, -0.34),
    box(0.10, 0.50, 0.10, 0.36, -0.08, -0.34),
    box(0.10, 0.50, 0.10, -0.36, -0.08, 0.34),
    box(0.10, 0.50, 0.10, 0.36, -0.08, 0.34),
  ]);
  lib.observatory_arch = mergeParts([
    box(0.96, 0.30, 0.96, 0, -0.35, 0),
    cyl(0.40, 0.48, 0.36, 12, 0, -0.02, 0),
    (() => {
      const s = new THREE.SphereGeometry(0.40, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      s.translate(0, 0.14, 0);
      return s;
    })(),
  ]);

  lib.solar_array = mergeParts([
    box(0.98, 0.22, 0.98, 0, -0.39, 0),
    (() => {
      const p = box(0.84, 0.08, 0.36, 0, 0.02, -0.22);
      p.rotateX(0.32);
      return p;
    })(),
    (() => {
      const p = box(0.84, 0.08, 0.36, 0, 0.02, 0.22);
      p.rotateX(0.32);
      return p;
    })(),
  ]);
  lib.geo_dome = mergeParts([
    box(0.96, 0.24, 0.96, 0, -0.38, 0),
    (() => {
      const s = new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      s.translate(0, -0.26, 0);
      return s;
    })(),
  ]);
  lib.sensor_spire = mergeParts([
    makeSlantedBlock(0.96, 0.58, 0.96, 0.24),
    cyl(0.02, 0.045, 0.86, 6, 0.24, 0.22, 0),
    cyl(0.015, 0.035, 0.62, 6, 0.08, 0.10, 0.22),
  ]);

  lib.gable_roof = makePitchedRoof(1.08, 1.0, 1.08);
  lib.wizard_cone = mergeParts([
    cyl(0.58, 0.48, 0.24, 8, 0, -0.38, 0, Math.PI / 8),
    cyl(0.02, 0.54, 0.88, 8, 0, 0.16, 0, Math.PI / 8),
  ]);
  lib.gothic_cathedral_crown = mergeParts([
    box(0.96, 0.20, 0.96, 0, -0.40, 0),
    makePitchedRoof(0.94, 0.54, 0.54),
    (() => {
      const r = makePitchedRoof(0.94, 0.54, 0.54);
      r.rotateY(Math.PI / 2);
      return r;
    })(),
    cyl(0.015, 0.24, 1.05, 8, 0, 0.14, 0),
    cyl(0.012, 0.10, 0.62, 6, 0.38, -0.02, 0.38),
    cyl(0.012, 0.10, 0.62, 6, -0.38, -0.02, 0.38),
    cyl(0.012, 0.10, 0.62, 6, 0.38, -0.02, -0.38),
    cyl(0.012, 0.10, 0.62, 6, -0.38, -0.02, -0.38),
  ]);

  lib.gable_chimney = mergeParts([
    makePitchedRoof(1.08, 0.86, 1.08),
    box(0.20, 0.66, 0.20, 0.24, 0.16, 0.22),
  ]);
  lib.sawtooth_roof = mergeParts([
    (() => {
      const g = makeSlantedBlock(0.50, 0.68, 1.0, 0.14);
      g.translate(-0.24, -0.14, 0);
      return g;
    })(),
    (() => {
      const g = makeSlantedBlock(0.50, 0.68, 1.0, 0.14);
      g.translate(0.24, -0.14, 0);
      return g;
    })(),
  ]);
  lib.mansard_cupola = mergeParts([
    cyl(0.46, 0.68, 0.44, 4, 0, -0.28, 0, Math.PI / 4),
    box(0.36, 0.34, 0.36, 0, 0.10, 0),
    cyl(0.02, 0.28, 0.38, 4, 0, 0.40, 0, Math.PI / 4),
  ]);

  lib.water_tank = mergeParts([
    box(1.0, 0.18, 1.0, 0, -0.41, 0),
    cyl(0.22, 0.22, 0.36, 10, 0.20, 0.08, 0.16),
    cyl(0.02, 0.24, 0.16, 10, 0.20, 0.34, 0.16),
    box(0.05, 0.28, 0.05, 0.10, -0.18, 0.08),
    box(0.05, 0.28, 0.05, 0.30, -0.18, 0.24),
    box(0.34, 0.22, 0.34, -0.24, -0.21, -0.20),
  ]);
  lib.gothic_mansard = mergeParts([
    cyl(0.42, 0.70, 0.56, 4, 0, -0.22, 0, Math.PI / 4),
    box(0.54, 0.14, 0.54, 0, 0.10, 0),
    cyl(0.02, 0.04, 0.54, 6, 0, 0.34, 0),
  ]);
  lib.smokestacks = mergeParts([
    box(0.98, 0.24, 0.98, 0, -0.38, 0),
    cyl(0.11, 0.16, 0.92, 10, -0.24, 0.08, -0.18),
    cyl(0.11, 0.16, 0.78, 10, 0.24, 0.02, 0.18),
    box(0.42, 0.26, 0.56, 0.04, -0.16, -0.14),
  ]);

  lib.ziggurat_cap = mergeParts([
    box(1.0, 0.34, 1.0, 0, -0.33, 0),
    box(0.72, 0.34, 0.72, 0, 0.0, 0),
    box(0.44, 0.30, 0.44, 0, 0.30, 0),
  ]);
  lib.ribbed_dome = mergeParts([
    cyl(0.54, 0.60, 0.28, 8, 0, -0.36, 0, Math.PI / 8),
    (() => {
      const s = new THREE.SphereGeometry(0.44, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      s.translate(0, -0.22, 0);
      return s;
    })(),
    cyl(0.02, 0.07, 0.36, 8, 0, 0.36, 0),
  ]);
  lib.artdeco_crown = mergeParts([
    box(0.94, 0.22, 0.94, 0, -0.39, 0),
    box(0.68, 0.24, 0.68, 0, -0.16, 0),
    box(0.42, 0.26, 0.42, 0, 0.08, 0),
    cyl(0.012, 0.075, 0.72, 4, 0, 0.48, 0, Math.PI / 4),
  ]);

  lib.aero_wing = mergeParts([
    makeSlantedBlock(1.08, 0.44, 1.06, 0.18),
    box(0.74, 0.14, 0.86, 0, -0.36, 0),
  ]);
  lib.stadium_canopy = mergeParts([
    (() => {
      const t = new THREE.TorusGeometry(0.46, 0.12, 8, 22);
      t.rotateX(Math.PI / 2);
      t.scale(1.0, 0.52, 1.0);
      t.translate(0, -0.22, 0);
      return t;
    })(),
    cyl(0.025, 0.045, 0.72, 6, 0.40, 0.10, 0.40),
    cyl(0.025, 0.045, 0.72, 6, -0.40, 0.10, 0.40),
    cyl(0.025, 0.045, 0.72, 6, 0.40, 0.10, -0.40),
    cyl(0.025, 0.045, 0.72, 6, -0.40, 0.10, -0.40),
  ]);
  lib.aero_sail = mergeParts([
    cyl(0.46, 0.52, 0.24, 16, 0, -0.38, 0),
    makeSlantedBlock(0.84, 0.84, 0.34, 0.08),
    makeSlantedBlock(0.48, 0.60, 0.82, 0.15),
  ]);

  // --- ACCENTS ---
  lib.halo_ring = (() => {
    const t = new THREE.TorusGeometry(0.48, 0.032, 6, 22);
    t.rotateX(Math.PI / 2);
    return t;
  })();
  lib.beacon_bar = mergeParts([
    box(1.02, 0.08, 0.08, 0, 0, 0.48),
    box(1.02, 0.08, 0.08, 0, 0, -0.48),
    box(0.08, 0.08, 1.02, 0.48, 0, 0),
    box(0.08, 0.08, 1.02, -0.48, 0, 0),
  ]);
  lib.spire_crystal = new THREE.OctahedronGeometry(0.20, 0);
  lib.terrace_foliage = mergeParts([
    box(0.88, 0.10, 0.88, 0, -0.20, 0),
    new THREE.DodecahedronGeometry(0.15, 0).translate(-0.26, 0.0, -0.22),
    new THREE.DodecahedronGeometry(0.17, 0).translate(0.22, 0.02, 0.20),
    new THREE.DodecahedronGeometry(0.13, 0).translate(-0.20, -0.01, 0.24),
    new THREE.DodecahedronGeometry(0.14, 0).translate(0.24, 0.0, -0.20),
  ]);

  // --- BACKLOG (CODE 6) ---
  lib.backlog_lot = mergeParts([
    box(0.88, 0.12, 0.88, 0, -0.44, 0),
    box(0.32, 0.36, 0.64, -0.20, -0.20, 0.04),
    box(0.32, 0.26, 0.56, 0.20, -0.25, -0.06),
    box(0.26, 0.24, 0.52, -0.18, 0.08, 0.02),
  ]);
}

export function buildUrbanGeometries(lib) {
  // Todas as geometrias urban_* têm base em y = 0 para pousar exatamente na cota do piso
  lib.urban_curb_strip = mergeParts([
    box(1.004, 0.060, 0.074, 0, 0.030, 0.464),
    box(1.004, 0.018, 0.056, 0, 0.069, 0.459),
  ]);

  lib.urban_seawall_parapet = mergeParts([
    box(1.006, 0.052, 0.084, 0, 0.026, 0.458),
    box(1.008, 0.016, 0.104, 0, 0.060, 0.458),
    box(0.085, 0.084, 0.108, -0.28, 0.042, 0.458),
    box(0.085, 0.084, 0.108, 0.28, 0.042, 0.458),
  ]);

  lib.urban_foam_strip = mergeParts([
    box(1.02, 0.006, 0.11, 0, 0.003, 0.565),
    box(0.84, 0.005, 0.055, 0.04, 0.0025, 0.73),
  ]);

  lib.urban_lane_dash = box(0.048, 0.007, 0.42, 0, 0.0035, 0);
  lib.urban_avenue_double_line = mergeParts([
    box(0.026, 0.008, 0.72, -0.034, 0.004, 0),
    box(0.026, 0.008, 0.72, 0.034, 0.004, 0),
  ]);
  lib.urban_crosswalk = mergeParts([
    box(0.095, 0.008, 0.36, -0.315, 0.004, 0),
    box(0.095, 0.008, 0.36, -0.105, 0.004, 0),
    box(0.095, 0.008, 0.36, 0.105, 0.004, 0),
    box(0.095, 0.008, 0.36, 0.315, 0.004, 0),
  ]);

  lib.urban_avenue_median = mergeParts([
    box(0.24, 0.056, 0.86, 0, 0.028, 0),
    box(0.19, 0.024, 0.81, 0, 0.068, 0),
  ]);
  lib.urban_median_hedge = mergeParts([
    box(0.14, 0.085, 0.70, 0, 0.042, 0),
    ico(0.09, 0, 0.10, -0.22, 1.0, 1.15, 1.0),
    ico(0.09, 0, 0.10, 0.22, 1.0, 1.15, 1.0),
  ]);

  lib.urban_lamp_avenue_pole = mergeParts([
    cyl(0.042, 0.056, 0.12, 6, 0, 0.06, 0),
    cyl(0.018, 0.028, 0.80, 6, 0, 0.52, 0),
    box(0.46, 0.022, 0.024, 0, 0.90, 0),
    box(0.085, 0.024, 0.048, -0.22, 0.905, 0),
    box(0.085, 0.024, 0.048, 0.22, 0.905, 0),
  ]);
  lib.urban_lamp_avenue_bulb = mergeParts([
    box(0.066, 0.018, 0.036, -0.22, 0.888, 0),
    box(0.066, 0.018, 0.036, 0.22, 0.888, 0),
  ]);

  lib.urban_lamp_street_pole = mergeParts([
    cyl(0.034, 0.046, 0.09, 6, 0, 0.045, 0),
    cyl(0.015, 0.022, 0.60, 6, 0, 0.39, 0),
    box(0.020, 0.020, 0.21, 0, 0.68, 0.095),
    box(0.046, 0.022, 0.075, 0, 0.685, 0.195),
  ]);
  lib.urban_lamp_street_bulb = box(0.036, 0.018, 0.056, 0, 0.668, 0.195);

  lib.urban_lamp_plaza_pole = mergeParts([
    cyl(0.042, 0.055, 0.09, 6, 0, 0.045, 0),
    cyl(0.016, 0.022, 0.36, 6, 0, 0.27, 0),
    cyl(0.046, 0.032, 0.024, 6, 0, 0.45, 0),
    cyl(0.012, 0.044, 0.036, 6, 0, 0.565, 0),
  ]);
  lib.urban_lamp_plaza_bulb = ico(0.046, 0, 0.508, 0, 1.0, 1.15, 1.0);

  lib.urban_bench = mergeParts([
    box(0.032, 0.065, 0.12, -0.13, 0.0325, 0),
    box(0.032, 0.065, 0.12, 0.13, 0.0325, 0),
    box(0.32, 0.022, 0.125, 0, 0.068, 0.005),
    box(0.32, 0.072, 0.022, 0, 0.112, -0.048),
  ]);
  lib.urban_plaza_planter = mergeParts([
    cyl(0.16, 0.135, 0.13, 8, 0, 0.065, 0, Math.PI / 8),
    cyl(0.175, 0.17, 0.024, 8, 0, 0.135, 0, Math.PI / 8),
  ]);

  lib.urban_plaza_obelisk = mergeParts([
    box(1.18, 0.10, 1.18, 0, 0.05, 0),
    box(0.88, 0.12, 0.88, 0, 0.16, 0),
    box(0.56, 0.22, 0.56, 0, 0.33, 0),
    box(0.11, 0.16, 0.11, -0.44, 0.18, -0.44),
    box(0.11, 0.16, 0.11, 0.44, 0.18, -0.44),
    box(0.11, 0.16, 0.11, -0.44, 0.18, 0.44),
    box(0.11, 0.16, 0.11, 0.44, 0.18, 0.44),
    cyl(0.15, 0.28, 1.62, 4, 0, 1.25, 0, Math.PI / 4),
    cyl(0.008, 0.15, 0.26, 4, 0, 2.19, 0, Math.PI / 4),
  ]);
  lib.urban_plaza_obelisk_glow = mergeParts([
    box(0.60, 0.045, 0.60, 0, 0.34, 0),
    box(0.055, 1.18, 0.30, 0, 1.15, 0),
    box(0.30, 1.18, 0.055, 0, 1.15, 0),
    ico(0.065, 0, 2.34, 0),
  ]);

  lib.urban_plaza_fountain_base = mergeParts([
    cyl(0.86, 0.90, 0.08, 8, 0, 0.04, 0, Math.PI / 8),
    cyl(0.76, 0.78, 0.15, 8, 0, 0.14, 0, Math.PI / 8),
    cyl(0.18, 0.24, 0.44, 8, 0, 0.36, 0),
    cyl(0.42, 0.22, 0.11, 8, 0, 0.58, 0, Math.PI / 8),
    cyl(0.11, 0.15, 0.32, 8, 0, 0.76, 0),
    cyl(0.24, 0.12, 0.09, 8, 0, 0.93, 0, Math.PI / 8),
    cyl(0.025, 0.07, 0.28, 6, 0, 1.10, 0),
  ]);
  lib.urban_plaza_fountain_water = mergeParts([
    cyl(0.69, 0.69, 0.035, 8, 0, 0.185, 0, Math.PI / 8),
    cyl(0.36, 0.36, 0.028, 8, 0, 0.625, 0, Math.PI / 8),
    cyl(0.19, 0.19, 0.024, 8, 0, 0.965, 0, Math.PI / 8),
    cyl(0.035, 0.065, 0.22, 6, 0, 1.16, 0),
  ]);

  lib.urban_plaza_arch = mergeParts([
    cyl(0.74, 0.80, 0.10, 12, 0, 0.05, 0),
    cyl(0.52, 0.56, 0.08, 12, 0, 0.14, 0),
    (() => {
      const p1 = box(0.16, 1.42, 0.22);
      p1.rotateZ(-0.16);
      p1.translate(-0.28, 0.84, 0);
      return p1;
    })(),
    (() => {
      const p2 = box(0.16, 1.42, 0.22);
      p2.rotateZ(0.16);
      p2.translate(0.28, 0.84, 0);
      return p2;
    })(),
    box(0.56, 0.16, 0.24, 0, 1.50, 0),
  ]);
  lib.urban_plaza_arch_glow = mergeParts([
    (() => {
      const t = new THREE.TorusGeometry(0.24, 0.035, 6, 16);
      t.translate(0, 0.98, 0);
      return t;
    })(),
    (() => {
      const o = new THREE.OctahedronGeometry(0.11, 0);
      o.translate(0, 0.98, 0);
      return o;
    })(),
  ]);

  lib.urban_plaza_gazebo = mergeParts([
    cyl(0.58, 0.64, 0.12, 8, 0, 0.06, 0, Math.PI / 8),
    cyl(0.032, 0.036, 0.56, 6, 0.42, 0.40, 0.17),
    cyl(0.032, 0.036, 0.56, 6, -0.42, 0.40, 0.17),
    cyl(0.032, 0.036, 0.56, 6, 0.42, 0.40, -0.17),
    cyl(0.032, 0.036, 0.56, 6, -0.42, 0.40, -0.17),
    cyl(0.032, 0.036, 0.56, 6, 0.17, 0.40, 0.42),
    cyl(0.032, 0.036, 0.56, 6, -0.17, 0.40, 0.42),
    cyl(0.032, 0.036, 0.56, 6, 0.17, 0.40, -0.42),
    cyl(0.032, 0.036, 0.56, 6, -0.17, 0.40, -0.42),
    cyl(0.24, 0.62, 0.24, 8, 0, 0.80, 0, Math.PI / 8),
    cyl(0.02, 0.26, 0.20, 8, 0, 1.00, 0, Math.PI / 8),
  ]);

  lib.urban_tree_oak_trunk = mergeParts([
    cyl(0.042, 0.068, 0.36, 6, 0, 0.18, 0),
    (() => {
      const b = cyl(0.024, 0.036, 0.18, 5);
      b.rotateZ(0.45);
      b.translate(-0.06, 0.36, 0.02);
      return b;
    })(),
    (() => {
      const b = cyl(0.024, 0.036, 0.16, 5);
      b.rotateZ(-0.42);
      b.translate(0.06, 0.35, -0.02);
      return b;
    })(),
  ]);
  lib.urban_tree_oak_crown = mergeParts([
    ico(0.25, 0, 0.58, 0, 1.08, 0.92, 1.08),
    ico(0.18, -0.14, 0.50, 0.08, 1.0, 0.88, 1.0),
    ico(0.17, 0.14, 0.52, -0.07, 1.0, 0.90, 1.0),
    ico(0.16, 0.02, 0.72, 0.04, 0.95, 0.88, 0.95),
  ]);

  lib.urban_tree_pine_trunk = cyl(0.035, 0.055, 0.26, 6, 0, 0.13, 0);
  lib.urban_tree_pine_crown = mergeParts([
    cyl(0.05, 0.26, 0.36, 7, 0, 0.38, 0),
    cyl(0.04, 0.21, 0.34, 7, 0, 0.60, 0, 0.3),
    cyl(0.012, 0.15, 0.30, 7, 0, 0.82, 0, 0.6),
  ]);

  lib.urban_park_bush = mergeParts([
    ico(0.115, -0.06, 0.09, 0.03, 1.15, 0.82, 1.1),
    ico(0.105, 0.07, 0.085, -0.03, 1.1, 0.80, 1.05),
    ico(0.095, 0.0, 0.125, 0.01, 1.0, 0.85, 1.0),
  ]);

  lib.urban_park_stepping = mergeParts([
    cyl(0.13, 0.14, 0.016, 6, -0.16, 0.008, -0.14, 0.2),
    cyl(0.11, 0.12, 0.016, 6, 0.04, 0.008, 0.04, 0.8),
    cyl(0.12, 0.13, 0.016, 6, 0.20, 0.008, 0.20, 0.4),
  ]);

  lib.urban_coastal_rock = mergeParts([
    ico(0.15, -0.05, 0.085, 0.02, 1.25, 0.72, 1.05),
    ico(0.10, 0.10, 0.06, -0.05, 1.10, 0.68, 0.95),
  ]);
}
