import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// =========================================================================
// 1. CONFIGURAÇÃO DAS 10 FAIXAS (LOTES 1x1 A 5x5)
// =========================================================================
const TIERS = {
  1:  { id: 1,  lote: 1, name: 'Passagem rápida',   range: '1–5 min',    arch: 'Quiosque de bairro',    color: '#8c9283', facade: 0xb8a78d },
  2:  { id: 2,  lote: 1, name: 'Primeiros minutos', range: '6–20 min',   arch: 'Ponto de encontro',     color: '#8d9ba0', facade: 0xc3b69a },
  3:  { id: 3,  lote: 1, name: 'Sessão breve',      range: '21–59 min',  arch: 'Casa compacta',         color: '#789689', facade: 0xb47c5f },
  4:  { id: 4,  lote: 2, name: 'Sessão inicial',    range: '1h – 2h',    arch: 'Sobrado',               color: '#87a17d', facade: 0xc9bda5 },
  5:  { id: 5,  lote: 2, name: 'Sessão casual',     range: '2h – 6h',    arch: 'Prédio Residencial',    color: '#a5a16f', facade: 0xada18d },
  6:  { id: 6,  lote: 3, name: 'Sessão estendida',  range: '6h – 15h',   arch: 'Conjunto residencial',  color: '#b89362', facade: 0xa9aaa4 },
  7:  { id: 7,  lote: 3, name: 'Sessão longa',      range: '15h – 40h',  arch: 'Torre residencial',     color: '#b47c5e', facade: 0x939b9c },
  8:  { id: 8,  lote: 4, name: 'Longa duração',     range: '40h – 100h', arch: 'Torre de apartamentos', color: '#a87572', facade: 0xb8a98f },
  9:  { id: 9,  lote: 4, name: 'Maratona',          range: '100h – 999h',arch: 'Torre central',         color: '#8f7e91', facade: 0xa7a49a },
  10: { id: 10, lote: 5, name: 'Acervo de horas',   range: '1.000h+',    arch: 'Marco da cidade',       color: '#d0b57c', facade: 0xc3b79f },
};

function computeHeight(minutes, tierId) {
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  switch (tierId) {
    case 1:  return 0.45 + clamp01((minutes - 1) / 4) * 0.25;
    case 2:  return 0.85 + clamp01((minutes - 6) / 14) * 0.40;
    case 3:  return 1.35 + clamp01((minutes - 21) / 38) * 0.65;
    case 4:  return 2.3 + clamp01((minutes - 60) / 59) * 0.95;
    case 5:  return 3.4 + Math.pow(clamp01((minutes - 120) / 239), 0.85) * 2.0;
    case 6:  return 5.6 + Math.pow(clamp01((minutes - 360) / 539), 0.85) * 2.8;
    case 7:  return 8.6 + Math.pow(clamp01((minutes - 900) / 1499), 0.82) * 4.2;
    case 8:  return 13.0 + Math.pow(clamp01((minutes - 2400) / 3599), 0.8) * 6.5;
    case 9:  return 20.0 + Math.pow(clamp01(((minutes / 60) - 100) / 899), 0.78) * 11.5;
    case 10: return Math.min(48, 34.0 + Math.sqrt(Math.max(0, (minutes / 60) - 1000)) * 0.22);
    default: return 1.0;
  }
}

function formatPlaytime(minutes, isHourEntry) {
  if (isHourEntry || minutes >= 60) {
    const h = Math.round((minutes / 60) * 10) / 10;
    return `${h.toLocaleString('pt-BR')}h`;
  }
  return `${Math.round(minutes)} min`;
}

function extrairIdentificadorSteam(valor) {
  const limpo = valor.trim().replace(/\/+$/, '');
  const mProfile = limpo.match(/steamcommunity\.com\/profiles\/(\d{17})/);
  if (mProfile) return mProfile[1];
  const mId = limpo.match(/steamcommunity\.com\/id\/([^/]+)/);
  if (mId) return mId[1];
  return limpo;
}

// =========================================================================
// 2. CENA THREE.JS, ILUMINAÇÃO E MATERIAIS
// =========================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc3d1d8);
scene.fog = new THREE.FogExp2(0xc3d1d8, 0.0028);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.5, 2000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI / 2 - 0.03;

scene.add(new THREE.AmbientLight(0xe4e5dc, 1.25));
scene.add(new THREE.HemisphereLight(0xdce9ee, 0x777d68, 1.15));
const sunLight = new THREE.DirectionalLight(0xfff0d6, 1.65);
sunLight.position.set(120, 200, 110);
scene.add(sunLight);

const fundo = new THREE.Mesh(
  new THREE.PlaneGeometry(2500, 2500),
  new THREE.MeshStandardMaterial({ color: 0x626d55, roughness: 1 })
);
fundo.rotation.x = -Math.PI / 2;
fundo.position.y = -1.6;
scene.add(fundo);

const sharedGeo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  roofPrism: new THREE.ConeGeometry(0.76, 1, 4),
  cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  octa: new THREE.CylinderGeometry(0.5, 0.58, 1, 8),
};

const matDarkHull = new THREE.MeshStandardMaterial({ color: 0x938b7c, roughness: 0.88, metalness: 0.02 });
const matRoof = new THREE.MeshStandardMaterial({ color: 0x875f4e, roughness: 0.9, metalness: 0.01 });
const matTerreno = new THREE.MeshStandardMaterial({ color: 0x727b5d, roughness: 0.96 });
const matEstrada = new THREE.MeshStandardMaterial({ color: 0x292b2b, roughness: 0.94 });

const windowMatCache = new Map();
function getWindowMat(tier, variant) {
  const key = `t${tier.id}_v${variant}`;
  if (windowMatCache.has(key)) return windowMatCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const facadeCss = `#${tier.facade.toString(16).padStart(6, '0')}`;
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, facadeCss);
  grad.addColorStop(1, '#89877d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let seed = 7919 + tier.id * 97 + variant * 31;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const density = tier.id >= 8 ? 0.66 : tier.id >= 5 ? 0.56 : 0.44;
  const cw = canvas.width / 8;
  const ch = canvas.height / 24;

  for (let r = 0; r < 24; r++) {
    ctx.fillStyle = 'rgba(77, 73, 65, 0.28)';
    ctx.fillRect(0, r * ch, canvas.width, 3);
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = rand() < density ? '#d4bd8d' : 'rgba(92, 88, 78, 0.45)';
      ctx.fillRect(c * cw + 5, r * ch + 5, cw - 10, ch - 9);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    emissive: 0x806a43,
    emissiveMap: tex,
    emissiveIntensity: 0.08,
    roughness: 0.8,
    metalness: 0.035,
  });
  windowMatCache.set(key, mat);
  return mat;
}

const facadeMatCache = new Map();
function getFacadeMat(tier) {
  if (!facadeMatCache.has(tier.id)) {
    facadeMatCache.set(tier.id, new THREE.MeshStandardMaterial({ color: tier.facade, roughness: 0.86, metalness: 0.02 }));
  }
  return facadeMatCache.get(tier.id);
}

// =========================================================================
// 3. CONSTRUÇÕES PROCEDURAIS E MONTAGEM DO TERRENO
// =========================================================================
let grupoMundo = new THREE.Group();
scene.add(grupoMundo);

let interactiveMeshes = [];
const ALTURA_BASE = 1.5;

function criarPredio(item, offset, index) {
  const tier = TIERS[item.tier_id] || TIERS[1];
  const k = item.lote;
  const h = computeHeight(item.minutes, tier.id);
  const base = k * 0.84;

  const wx = item.x + (k - 1) / 2 - offset;
  const wz = item.y + (k - 1) / 2 - offset;

  const group = new THREE.Group();
  group.position.set(wx, 0, wz);

  const winMat = getWindowMat(tier, index % 3);
  const facadeMat = getFacadeMat(tier);
  const meta = {
    tier,
    lote: k,
    appid: item.appid || null,
    name: item.name || tier.name,
    genres: Array.isArray(item.genres) ? item.genres : [],
    minutes: item.minutes,
    formattedTime: formatPlaytime(item.minutes, item.is_hour_entry),
  };

  const addPart = (geo, mat, sx, sy, sz, px = 0, py = 0, pz = 0, ry = 0, interactable = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    if (ry) m.rotation.y = ry;
    if (interactable) {
      m.userData = meta;
      interactiveMeshes.push(m);
    }
    group.add(m);
    return m;
  };

  switch (tier.id) {
    case 1:
      addPart(sharedGeo.box, facadeMat, base * 0.85, h, base * 0.8, 0, h / 2, 0);
      addPart(sharedGeo.box, matRoof, base, 0.1, base * 0.95, 0, h + 0.05, 0, 0, false);
      break;
    case 2: {
      const wallH = h * 0.65, roofH = h * 0.42;
      addPart(sharedGeo.box, facadeMat, base * 0.92, wallH, base * 0.86, 0, wallH / 2, 0);
      addPart(sharedGeo.roofPrism, matRoof, base * 1.05, roofH, base * 1.05, 0, wallH + roofH / 2, 0, Math.PI / 4, false);
      break;
    }
    case 3: {
      const bodyH = h * 0.72, roofH = h * 0.34;
      addPart(sharedGeo.box, winMat, base * 0.95, bodyH, base * 0.92, 0, bodyH / 2, 0);
      addPart(sharedGeo.roofPrism, matRoof, base * 1.05, roofH, base * 1.05, 0, bodyH + roofH / 2, 0, Math.PI / 4, false);
      break;
    }
    case 4:
      addPart(sharedGeo.box, winMat, base, h, base * 0.92, 0, h / 2, 0);
      addPart(sharedGeo.box, matRoof, base * 1.05, 0.14, base * 0.98, 0, h + 0.07, 0, 0, false);
      break;
    case 5:
      addPart(sharedGeo.box, winMat, base, h, base, 0, h / 2, 0);
      addPart(sharedGeo.box, matDarkHull, base * 0.65, 0.4, base * 0.65, 0, h + 0.2, 0, 0, false);
      addPart(sharedGeo.box, matRoof, base * 1.04, 0.1, base * 1.04, 0, h, 0, 0, false);
      break;
    case 6: {
      const h1 = h * 0.72, h2 = h * 0.28;
      addPart(sharedGeo.box, winMat, base, h1, base * 0.95, 0, h1 / 2, 0);
      addPart(sharedGeo.box, matDarkHull, base * 1.04, 0.15, base * 0.99, 0, h1, 0, 0, false);
      addPart(sharedGeo.box, winMat, base * 0.74, h2, base * 0.72, 0, h1 + h2 / 2, 0);
      break;
    }
    case 7:
      addPart(sharedGeo.box, matDarkHull, base * 1.05, h * 0.15, base * 1.05, 0, h * 0.075, 0, 0, false);
      addPart(sharedGeo.box, winMat, base * 0.96, h, base * 0.96, 0, h / 2, 0);
      addPart(sharedGeo.box, matRoof, base * 0.62, 0.85, base * 0.62, 0, h + 0.42, 0, 0, false);
      break;
    case 8: {
      const h1 = h * 0.52, h2 = h * 0.30, h3 = h * 0.18;
      addPart(sharedGeo.box, winMat, base, h1, base, 0, h1 / 2, 0);
      addPart(sharedGeo.box, winMat, base * 0.78, h2, base * 0.78, 0, h1 + h2 / 2, 0);
      addPart(sharedGeo.box, winMat, base * 0.54, h3, base * 0.54, 0, h1 + h2 + h3 / 2, 0);
      const antH = Math.max(2.2, h * 0.14);
      addPart(sharedGeo.cylinder, matDarkHull, 0.14, antH, 0.14, 0, h + antH / 2, 0, 0, false);
      break;
    }
    case 9: {
      const h1 = h * 0.44, h2 = h * 0.33, h3 = h * 0.23;
      addPart(sharedGeo.box, winMat, base, h1, base, 0, h1 / 2, 0);
      addPart(sharedGeo.box, winMat, base * 0.77, h2, base * 0.77, 0, h1 + h2 / 2, 0);
      addPart(sharedGeo.box, winMat, base * 0.54, h3, base * 0.54, 0, h1 + h2 + h3 / 2, 0);
      addPart(sharedGeo.octa, matDarkHull, base * 0.82, 0.9, base * 0.82, 0, h * 0.86, 0, 0, false);
      const spireH = Math.max(4.5, h * 0.18);
      addPart(sharedGeo.cylinder, matDarkHull, 0.18, spireH, 0.18, 0, h + spireH / 2, 0, 0, false);
      break;
    }
    case 10: {
      const h1 = h * 0.26, h2 = h * 0.36, h3 = h * 0.24, h4 = h * 0.14;
      addPart(sharedGeo.octa, facadeMat, base, h1, base, 0, h1 / 2, 0);
      addPart(sharedGeo.octa, matRoof, base * 0.96, 0.35, base * 0.96, 0, h1, 0, 0, false);
      addPart(sharedGeo.box, winMat, base * 0.66, h2, base * 0.66, 0, h1 + h2 / 2, 0);
      const pOff = base * 0.42;
      for (const [px, pz] of [[pOff, pOff], [-pOff, pOff], [pOff, -pOff], [-pOff, -pOff]]) {
        addPart(sharedGeo.box, facadeMat, base * 0.14, h * 0.76, base * 0.14, px, h * 0.38, pz, 0, false);
      }
      addPart(sharedGeo.octa, winMat, base * 0.54, h3, base * 0.54, 0, h1 + h2 + h3 / 2, 0);
      addPart(sharedGeo.octa, facadeMat, base * 0.36, h4, base * 0.36, 0, h1 + h2 + h3 + h4 / 2, 0);
      const spireH = Math.max(8.5, h * 0.18);
      addPart(sharedGeo.cylinder, matDarkHull, 0.22, spireH, 0.22, 0, h + spireH / 2, 0, 0, false);
      addPart(sharedGeo.roofPrism, matRoof, 0.55, 1.3, 0.55, 0, h + spireH + 0.65, 0, 0, false);
      break;
    }
  }
  return group;
}

function construirCidade3D(dados) {
  scene.remove(grupoMundo);
  grupoMundo = new THREE.Group();
  scene.add(grupoMundo);
  interactiveMeshes = [];

  const { mapa, lado, construcoes } = dados;
  if (!lado) return;

  const offset = (lado - 1) / 2;
  const coordsTerreno = [];
  const coordsEstrada = [];

  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const v = mapa[y][x];
      if (v === 0) coordsTerreno.push([x - offset, y - offset]);
      else if (v >= 1) coordsEstrada.push([x - offset, y - offset]);
    }
  }

  const dummy = new THREE.Object3D();
  const centroY = -ALTURA_BASE / 2;

  for (const [coords, mat] of [[coordsTerreno, matTerreno], [coordsEstrada, matEstrada]]) {
    if (coords.length === 0) continue;
    const inst = new THREE.InstancedMesh(sharedGeo.box, mat, coords.length);
    for (let i = 0; i < coords.length; i++) {
      dummy.position.set(coords[i][0], centroY, coords[i][1]);
      dummy.scale.set(1, ALTURA_BASE, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    grupoMundo.add(inst);
  }

  for (let i = 0; i < construcoes.length; i++) {
    grupoMundo.add(criarPredio(construcoes[i], offset, i));
  }
}

// =========================================================================
// 4. HOVER TOOLTIP (RAYCASTING)
// =========================================================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const tooltip = document.getElementById('building-tooltip');

renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.buttons > 0) {
    tooltip.style.display = 'none';
    return;
  }
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveMeshes, false);

  if (hits.length > 0 && hits[0].object.userData.tier) {
    const meta = hits[0].object.userData;
    document.getElementById('tt-color').style.background = meta.tier.color;
    document.getElementById('tt-tier').textContent = `F${meta.tier.id} (${meta.tier.range})`;
    document.getElementById('tt-lote').textContent = `${meta.lote}×${meta.lote}`;
    document.getElementById('tt-title').textContent = meta.name;
    document.getElementById('tt-genres').textContent = meta.genres.length > 0 ? meta.genres.join(' • ') : '';
    document.getElementById('tt-arch').textContent = meta.tier.arch;
    document.getElementById('tt-time').textContent = meta.formattedTime;

    tooltip.style.left = `${Math.min(e.clientX + 14, window.innerWidth - 290)}px`;
    tooltip.style.top = `${Math.max(12, e.clientY - 12)}px`;
    tooltip.style.display = 'block';
    renderer.domElement.style.cursor = 'pointer';
  } else {
    tooltip.style.display = 'none';
    renderer.domElement.style.cursor = 'grab';
  }
});

// =========================================================================
// 5. CONTROLES, API STEAM (/api/city) E MODO OFFLINE (.TXT)
// =========================================================================
const form = document.getElementById('form-cidade');
const steamInput = document.getElementById('steam-input');
const inputCurva = document.getElementById('curva');
const curvaValor = document.getElementById('curva-valor');
const checkRefresh = document.getElementById('check-refresh');
const btnGerar = document.getElementById('btn-gerar');
const btnCamera = document.getElementById('btn-camera');
const statusBox = document.getElementById('status-box');
const selectArquivo = document.getElementById('select-arquivo');
const inputTxt = document.getElementById('input-txt');

let ladoAtual = 40;
let vistaTopo = false;
let primeiraCarga = true;
let modoAtual = 'steam'; // 'steam' | 'arquivo' | 'upload'
let logAnexado = null;

function setStatus(msg, erro = false) {
  statusBox.textContent = msg;
  statusBox.classList.toggle('erro', erro);
}

function posicionarCamera(lado) {
  controls.target.set(0, 4, 0);
  if (vistaTopo) {
    camera.position.set(0, lado * 1.45, 0.01);
  } else {
    camera.position.set(lado * 0.82, lado * 0.68, lado * 0.92);
  }
  controls.update();
}

function aplicarDadosCidade(dados, reposicionar) {
  const horas = Number(dados.horas_totais || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  document.getElementById('info-horas').textContent = `Horas jogadas: ${horas}h`;
  document.getElementById('info-grade').textContent = `Grade: ${dados.lado} × ${dados.lado} m (${dados.area_construcao_m2} m²)`;
  document.getElementById('info-alocados').textContent = `Construções: ${dados.alocados}/${dados.total_jogos} • ${dados.player}`;
  document.getElementById('lotes-grid').innerHTML = Object.entries(dados.contagem_lotes)
    .map(([tam, qtd]) => `<div class="lote-pill"><strong>${tam}</strong><span>${qtd}</span></div>`)
    .join('');

  construirCidade3D(dados);

  if (primeiraCarga || reposicionar || Math.abs(dados.lado - ladoAtual) > 10) {
    ladoAtual = dados.lado || 40;
    posicionarCamera(ladoAtual);
    primeiraCarga = false;
  }
}

async function carregarCidadeSteam(reposicionar = true) {
  const ident = extrairIdentificadorSteam(steamInput.value);
  if (!ident) {
    setStatus('Digite um SteamID64 ou vanity antes de gerar.', true);
    return;
  }

  modoAtual = 'steam';
  btnGerar.disabled = true;
  setStatus(`Consultando Steam para "${ident}"...`);

  try {
    const params = new URLSearchParams({
      curva: inputCurva.value,
      refresh: checkRefresh.checked ? 'true' : 'false',
    });
    const resp = await fetch(`/api/city/${encodeURIComponent(ident)}?${params}`);
    const dados = await resp.json();

    if (!resp.ok) {
      setStatus(dados.detail || 'Erro ao consultar a API da Steam.', true);
      return;
    }

    checkRefresh.checked = false;
    setStatus(`Steam: ${dados.player} (${dados.steam_id})`);
    aplicarDadosCidade(dados, reposicionar);
  } catch {
    setStatus('Falha de conexão com o backend local.', true);
  } finally {
    btnGerar.disabled = false;
  }
}

async function carregarCidadeOffline(reposicionar = true) {
  try {
    let dados;
    if (modoAtual === 'upload' && logAnexado) {
      const resp = await fetch('/api/cidade-texto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: logAnexado.nome,
          conteudo: logAnexado.conteudo,
          curva: Number(inputCurva.value),
          id_identificador: logAnexado.nome,
        }),
      });
      dados = await resp.json();
      setStatus(`Log anexado: ${logAnexado.nome}`);
    } else if (selectArquivo.value) {
      const params = new URLSearchParams({
        arquivo: selectArquivo.value,
        curva: inputCurva.value,
        id_identificador: selectArquivo.value,
      });
      const resp = await fetch(`/api/cidade-arquivo?${params}`);
      dados = await resp.json();
      setStatus(`Log local: ${selectArquivo.value}`);
    } else {
      return;
    }
    aplicarDadosCidade(dados, reposicionar);
  } catch {
    setStatus('Erro ao carregar arquivo .txt.', true);
  }
}

async function carregarListaLogs() {
  try {
    const resp = await fetch('/api/logs');
    const { arquivos } = await resp.json();
    selectArquivo.innerHTML = '';

    if (arquivos.length === 0) {
      selectArquivo.innerHTML = '<option value="">Nenhum .txt em backend/logs/</option>';
    } else {
      selectArquivo.innerHTML = '<option value="">Selecione um .txt...</option>';
      for (const nome of arquivos) {
        const opt = document.createElement('option');
        opt.value = nome;
        opt.textContent = nome;
        selectArquivo.appendChild(opt);
      }
    }
  } catch {
    selectArquivo.innerHTML = '<option value="">Indisponível</option>';
  }
}

async function lerArquivoTxt(file) {
  if (!file) return;
  const conteudo = await file.text();
  logAnexado = { nome: file.name.replace(/\.txt$/i, ''), conteudo };
  modoAtual = 'upload';
  carregarCidadeOffline(true);
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  carregarCidadeSteam(true);
});

inputCurva.addEventListener('input', () => {
  curvaValor.textContent = Number(inputCurva.value).toFixed(2);
  if (modoAtual === 'steam' && steamInput.value.trim()) {
    carregarCidadeSteam(false);
  } else if (modoAtual !== 'steam') {
    carregarCidadeOffline(false);
  }
});

selectArquivo.addEventListener('change', () => {
  if (!selectArquivo.value) return;
  logAnexado = null;
  modoAtual = 'arquivo';
  carregarCidadeOffline(true);
});

inputTxt.addEventListener('change', (e) => {
  lerArquivoTxt(e.target.files?.[0]);
  inputTxt.value = '';
});

// Arrastar e soltar .txt na janela
const dropOverlay = document.getElementById('drop-overlay');
let dragDepth = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; dropOverlay.style.display = 'flex'; });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', () => { dragDepth--; if (dragDepth <= 0) { dragDepth = 0; dropOverlay.style.display = 'none'; } });
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  dropOverlay.style.display = 'none';
  lerArquivoTxt(e.dataTransfer?.files?.[0]);
});

btnCamera.addEventListener('click', () => {
  vistaTopo = !vistaTopo;
  btnCamera.textContent = vistaTopo ? 'Vista 3D' : 'Vista Topo';
  posicionarCamera(ladoAtual);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

animate();
await carregarListaLogs();