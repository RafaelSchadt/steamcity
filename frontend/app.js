import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { DISTRICT_CONFIG } from "./js/districts.js";
import { createCityMaterials } from "./js/textures.js";
import { applyEnvironment, createEnvironment, fitCameraToCity } from "./js/environment.js";
import { buildDistrictBuildings } from "./js/buildingBuilder.js";
import { ensureDistrictGeometryKits } from "./js/geometries.js";
import { buildUrbanTerrain } from "./js/terrainBuilder.js";

const wrap = document.getElementById("canvas-wrap");
const tooltip = document.getElementById("tooltip");
const statusMsg = document.getElementById("status-msg");
const inspector = document.getElementById("inspector");
const climateSelect = document.getElementById("climate-mode");

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.2, 1200);
camera.position.set(60, 52, 60);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
wrap.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.maxPolarAngle = Math.PI * 0.475;

const env = createEnvironment(scene);

const cityGroup = new THREE.Group();
scene.add(cityGroup);

const selectionRing = new THREE.Mesh(
  new THREE.RingGeometry(0.56, 0.68, 4),
  new THREE.MeshBasicMaterial({
    color: "#38bdf8",
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  })
);
selectionRing.rotation.x = -Math.PI / 2;
selectionRing.rotation.z = Math.PI / 4;
selectionRing.visible = false;
scene.add(selectionRing);

let currentData = null;
let currentMaterials = null;
let currentTerrain = null;
let currentBuildings = null;
let pickables = [];
let buildingMeta = [];

function setStatus(msg) {
  statusMsg.textContent = msg;
}

function clearCity() {
  while (cityGroup.children.length > 0) {
    cityGroup.remove(cityGroup.children[0]);
  }
  if (currentBuildings) {
    currentBuildings.dispose();
    currentBuildings = null;
  }
  if (currentTerrain) {
    currentTerrain.dispose();
    currentTerrain = null;
  }
  if (currentMaterials) {
    currentMaterials.dispose();
    currentMaterials = null;
  }

  pickables = [];
  buildingMeta = [];
  selectionRing.visible = false;
  tooltip.style.display = "none";
  inspector.innerHTML = '<span class="empty">Passe o mouse ou clique em um prédio na ilha.</span>';
}

async function buildCity(data) {
  clearCity();
  currentData = data;

  const bp = data.urban_blueprint || {};
  const radius = Number(data.radius || 35);
  const gridSize = Number(data.grid_size || (data.grid ? data.grid.length : 60));
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const activeDistricts = [
    ...new Set((data.buildings || []).map((b) => b.district || "simulacao")),
  ];
  if (!activeDistricts.includes("simulacao")) activeDistricts.push("simulacao");

  await ensureDistrictGeometryKits(activeDistricts);

  const climateState = applyEnvironment(scene, renderer, env, bp, radius, climateSelect.value);

  currentMaterials = createCityMaterials(bp, climateState, maxAniso, activeDistricts);

  currentTerrain = buildUrbanTerrain(data, currentMaterials, climateState, maxAniso);
  cityGroup.add(currentTerrain.group);

  currentBuildings = buildDistrictBuildings(data, currentMaterials);
  cityGroup.add(currentBuildings.group);
  buildingMeta = currentBuildings.buildingMeta;
  pickables = currentBuildings.pickables;

  fitCameraToCity(camera, controls, radius, gridSize);
}

function renderSidebar(data) {
  document.getElementById("player-name").textContent = data.player || data.steam_id;
  const scaleChip = data.city_scale_label
    ? `<span class="chip morph">${data.city_scale_label}</span>`
    : "";
  const morphChip = data.morphology_label
    ? `<span class="chip morph">${data.morphology_label}</span>`
    : "";
  const backlogChip =
    data.backlog_count > 0
      ? `<span class="chip">Backlog: ${data.backlog_count}</span>`
      : "";
  document.getElementById("player-meta").innerHTML = `
    ${scaleChip}
    ${morphChip}
    <span class="chip">Construções: ${data.buildings_count ?? 0}</span>
    ${backlogChip}
    <span class="chip">Grid: ${data.grid_size ?? "-"}</span>
    <span class="chip">ID: ${data.steam_id}</span>
  `;

  const dna = data.dna || {};
  const districts = data.districts || {};
  const dnaEntries = Object.entries(dna).sort((a, b) => b[1] - a[1]);

  document.getElementById("dna-bars").innerHTML = dnaEntries
    .map(([key, val]) => {
      const cfg = DISTRICT_CONFIG[key];
      const label = districts[key]?.label || cfg?.label || key;
      const color = cfg?.uiColor || "#38bdf8";
      const pct = (Number(val) * 100).toFixed(1);
      return `
        <div class="bar-item">
          <div class="bar-label">
            <span class="bar-name">
              <span class="dot" style="background:${color}"></span>
              ${label}
            </span>
            <span>${pct}%</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${Math.min(100, Number(val) * 100)}%; background:${color}"></div>
          </div>
        </div>
      `;
    })
    .join("");

  const bp = data.urban_blueprint || {};
  const cards = [
    ["Organicidade", bp.dna_organicidade],
    ["Modernidade", bp.dna_modernidade],
    ["Monumentalidade", bp.dna_monumentalidade],
    ["Ornamentação", bp.dna_ornamentacao],
    ["Deterioração", bp.dna_deterioracao],
    ["Naturalidade", bp.dna_naturalidade],
    ["Luminosidade", bp.dna_luminosidade],
    ["Densidade", bp.visual_densidade_predial],
    ["Temperatura", bp.visual_paleta_temperatura],
    ["Escala Urbana", bp.visual_escala_urbana],
    ["Variedade Arq.", bp.visual_variedade_arquitetonica],
    ["Marcos", bp.visual_densidade_marcos],
  ];

  document.getElementById("bp-cards").innerHTML = cards
    .map(
      ([k, v]) => `
      <div class="bp-card">
        <span class="k">${k}</span>
        <span class="v">${typeof v === "number" ? v.toFixed(2) : "-"}</span>
      </div>
    `
    )
    .join("");
}

function selectBuilding(b) {
  if (!b) return;
  const cfg = DISTRICT_CONFIG[b.district];
  const color = cfg?.uiColor || "#38bdf8";

  selectionRing.position.set(b.worldPos.x, 0.22, b.worldPos.z);
  selectionRing.scale.setScalar(b.footprint * 1.12);
  selectionRing.material.color.set(color);
  selectionRing.visible = true;

  const specialTag = b.specialBadge
    ? `<span class="badge landmark">${b.specialBadge}</span>`
    : b.isLandmark
      ? '<span class="badge landmark">Marco Urbano</span>'
      : "";

  const lotLabel = `${b.frontCells || b.width || b.footprint}×${b.depthCells || b.depth || b.footprint}`;

  inspector.innerHTML = `
    <strong>${b.name}</strong>
    <div class="badge-row">
      <span class="badge">${b.archetypeName}</span>
      ${specialTag}
    </div>
    Distrito: <strong>${b.district_label || b.district}</strong> (${((b.district_confidence || 0) * 100).toFixed(0)}%)<br />
    Tempo jogado: <strong>${Number(b.hours || 0).toFixed(1)}h</strong><br />
    Lote: <strong>${lotLabel}</strong> · Altura: <strong>${Number(b.height || 0).toFixed(1)}</strong><br />
    Paleta shift: <strong>${Number(b.paleta_shift || 0).toFixed(2)}</strong>
  `;
}

async function loadCity(steamIdOrVanity, refresh = false) {
  const alvo = (steamIdOrVanity || "").trim();
  if (!alvo) return;
  const ruido = document.getElementById("noise-toggle").checked;
  const incluirBacklog = document.getElementById("backlog-toggle")?.checked ?? false;
  setStatus(`Carregando cidade de ${alvo}...`);

  try {
    const params = new URLSearchParams({
      refresh: String(refresh),
      usar_ruido_blueprint: String(ruido),
      incluir_nao_jogados: String(incluirBacklog),
    });
    const res = await fetch(`/api/city/${encodeURIComponent(alvo)}?${params.toString()}`);
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.detail || `Erro HTTP ${res.status}`);
    }
    renderSidebar(payload);
    await buildCity(payload);
    setStatus(`Cidade de ${payload.player} gerada (${payload.buildings_count} prédios).`);
  } catch (err) {
    setStatus(`Falha: ${err.message}`);
  }
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let hoverDirty = false;
let lastPointerClientX = 0;
let lastPointerClientY = 0;
let pointerDownX = 0;
let pointerDownY = 0;
let isDraggingOrbit = false;

function pickBuildingAtClientPos(clientX, clientY) {
  if (!pickables.length) return null;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickables, false);
  if (!hits.length) return null;

  const hit = hits[0];
  const indices = hit.object.userData.pickIndices;
  const metaIdx = indices ? indices[hit.instanceId] : -1;
  return metaIdx >= 0 ? buildingMeta[metaIdx] : null;
}

function updateHoverTooltip() {
  hoverDirty = false;
  if (isDraggingOrbit) return;

  const b = pickBuildingAtClientPos(lastPointerClientX, lastPointerClientY);
  if (b) {
    tooltip.style.display = "block";
    const maxX = Math.max(16, window.innerWidth - 290);
    const maxY = Math.max(16, window.innerHeight - 95);
    tooltip.style.left = `${Math.min(lastPointerClientX + 14, maxX)}px`;
    tooltip.style.top = `${Math.min(lastPointerClientY + 14, maxY)}px`;
    const badgeHtml = b.specialBadge ? ` · <strong>${b.specialBadge}</strong>` : "";
    const lotLabel = `${b.frontCells || b.width || b.footprint}×${b.depthCells || b.depth || b.footprint}`;
    tooltip.innerHTML = `
      <strong>${b.name}</strong>${badgeHtml}<br />
      ${b.district_label || b.district} · ${b.archetypeName}<br />
      ${Number(b.hours || 0).toFixed(1)}h · Lote ${lotLabel}
    `;
  } else {
    tooltip.style.display = "none";
  }
}

renderer.domElement.addEventListener("pointerdown", (ev) => {
  pointerDownX = ev.clientX;
  pointerDownY = ev.clientY;
  isDraggingOrbit = false;
});

renderer.domElement.addEventListener("pointermove", (ev) => {
  lastPointerClientX = ev.clientX;
  lastPointerClientY = ev.clientY;
  if (ev.buttons !== 0) {
    const dist = Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY);
    if (dist > 5) {
      isDraggingOrbit = true;
      tooltip.style.display = "none";
      return;
    }
  }
  hoverDirty = true;
});

renderer.domElement.addEventListener("pointerup", (ev) => {
  const dist = Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY);
  if (!isDraggingOrbit && dist <= 5 && ev.button === 0) {
    const b = pickBuildingAtClientPos(ev.clientX, ev.clientY);
    if (b) selectBuilding(b);
  }
  isDraggingOrbit = false;
});

renderer.domElement.addEventListener("pointerleave", () => {
  hoverDirty = false;
  tooltip.style.display = "none";
});

document.getElementById("search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  loadCity(document.getElementById("steam-input").value, false);
});

document.getElementById("refresh-btn").addEventListener("click", () => {
  loadCity(document.getElementById("steam-input").value, true);
});

document.getElementById("noise-toggle").addEventListener("change", () => {
  loadCity(document.getElementById("steam-input").value, false);
});

document.getElementById("backlog-toggle")?.addEventListener("change", () => {
  loadCity(document.getElementById("steam-input").value, false);
});

climateSelect.addEventListener("change", () => {
  if (!currentData) return;
  const state = applyEnvironment(
    scene,
    renderer,
    env,
    currentData.urban_blueprint || {},
    Number(currentData.radius || 35),
    climateSelect.value
  );
  if (currentMaterials) currentMaterials.updateClimate(state);
  if (currentTerrain) currentTerrain.updateClimate(state);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate(nowMs = 0) {
  requestAnimationFrame(animate);
  if (hoverDirty) updateHoverTooltip();
  if (env.updateWater) env.updateWater(nowMs * 0.001);
  controls.update();
  renderer.render(scene, camera);
}
animate();

loadCity(document.getElementById("steam-input").value, false);
