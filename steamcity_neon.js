import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
    import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
    import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

    // =========================================================================
    // 1. DADOS EMBUTIDOS: SILVERIO (469 JOGOS) + 3 PERFIS EXEMPLO
    // =========================================================================
    const SILVERIO_LOG = `Minutos jogados, Frequência que ocorreu | Player: Silverio
1 - 16x
2 - 8x
3 - 7x
4 - 9x
5 - 12x
6 - 12x
7 - 5x
8 - 15x
9 - 5x
10 - 3x
11 - 4x
12 - 3x
13 - 2x
14 - 5x
15 - 2x
16 - 6x
17 - 6x
18 - 3x
19 - 4x
20 - 4x
21 - 9x
22 - 4x
23 - 5x
24 - 4x
25 - 4x
26 - 2x
27 - 5x
28 - 1x
29 - 1x
30 - 8x
31 - 1x
32 - 2x
33 - 5x
34 - 4x
35 - 1x
36 - 2x
37 - 4x
38 - 5x
39 - 2x
40 - 5x
41 - 6x
42 - 1x
43 - 2x
44 - 1x
45 - 1x
46 - 1x
47 - 2x
48 - 1x
49 - 4x
50 - 2x
51 - 1x
52 - 3x
53 - 0x
54 - 2x
55 - 5x
56 - 0x
57 - 0x
58 - 0x
59 - 1x

Jogos contabilizado a partir de horas
1 - 59x
2 - 18x
3 - 25x
4 - 15x
5 - 11x
6 - 11x
7 - 13x
8 - 11x
9 - 1x
10 - 6x
11 - 3x
12 - 6x
13 - 4x
14 - 2x
15 - 2x
17 - 2x
18 - 2x
19 - 2x
20 - 1x
21 - 1x
22 - 1x
23 - 1x
25 - 1x
26 - 1x
27 - 1x
28 - 1x
29 - 1x
30 - 1x
31 - 2x
32 - 1x
33 - 1x
34 - 1x
36 - 1x
38 - 1x
39 - 1x
43 - 1x
44 - 2x
48 - 1x
54 - 1x
65 - 1x
67 - 1x
70 - 1x
74 - 1x
87 - 1x
94 - 1x
101 - 1x
107 - 1x
109 - 1x
161 - 1x
180 - 1x
243 - 1x
297 - 1x
534 - 1x
897 - 1x`;

    const SAMPLE_LOGS = [
      {
        name: 'Valkyrie (Veterana 1000h+)',
        log: `Minutos jogados | Player: Valkyrie (Veterana 1000h+)
3 - 3x
8 - 4x
15 - 5x
28 - 4x
45 - 6x

Jogos contabilizado a partir de horas
1 - 8x
3 - 7x
5 - 6x
8 - 8x
12 - 7x
18 - 9x
25 - 8x
34 - 6x
48 - 7x
65 - 6x
82 - 5x
120 - 4x
175 - 3x
260 - 3x
410 - 2x
680 - 1x
840 - 1x
1150 - 1x
1840 - 1x
3200 - 1x`,
      },
      {
        name: 'Kaio (Explorador Indie)',
        log: `Minutos jogados | Player: Kaio (Explorador Indie)
2 - 6x
5 - 8x
10 - 11x
18 - 14x
25 - 12x
40 - 15x
52 - 10x

Jogos contabilizado a partir de horas
1 - 22x
2 - 19x
4 - 21x
6 - 24x
8 - 28x
10 - 26x
12 - 22x
14 - 18x
16 - 20x
20 - 18x
24 - 16x
28 - 14x
32 - 11x
36 - 9x
42 - 6x
55 - 5x
72 - 4x
90 - 2x
135 - 2x
210 - 1x`,
      },
      {
        name: 'Lukas (Colecionador Backlog)',
        log: `Minutos jogados | Player: Lukas (Colecionador Backlog)
1 - 45x
2 - 38x
3 - 34x
4 - 30x
5 - 28x
7 - 26x
10 - 24x
14 - 22x
18 - 20x
24 - 25x
32 - 22x
42 - 18x
55 - 14x

Jogos contabilizado a partir de horas
1 - 68x
2 - 42x
3 - 26x
4 - 16x
5 - 10x
7 - 8x
10 - 6x
14 - 4x
19 - 4x
26 - 3x
35 - 2x
48 - 1x
64 - 1x`,
      },
    ];

    // Cores de destaque distintas para cada plataforma/ilha de cidade
    const CITY_ACCENT_COLORS = [
      { hex: 0x81907f, css: '#81907f' },
      { hex: 0xb47c65, css: '#b47c65' },
      { hex: 0xb69b68, css: '#b69b68' },
      { hex: 0x778b91, css: '#778b91' },
      { hex: 0x947f8d, css: '#947f8d' },
      { hex: 0x779184, css: '#779184' },
    ];

    // =========================================================================
    // 2. AS 10 FAIXAS DE TEMPO E FÓRMULA DE ALTURA UNIFICADA
    // =========================================================================
    const TIERS = [
      {
        id: 1,
        name: 'Passagem rápida',
        rangeLabel: '1–5 min',
        arch: 'Quiosque de bairro',
        color: '#8c9283',
        accentCss: '#8c9283',
        hex: 0x8c9283,
        glowHex: 0x8c9283,
        minMinutes: 1,
        maxMinutes: 5,
      },
      {
        id: 2,
        name: 'Primeiros minutos',
        rangeLabel: '6–20 min',
        arch: 'Ponto de encontro',
        color: '#8d9ba0',
        accentCss: '#8d9ba0',
        hex: 0x8d9ba0,
        glowHex: 0x8d9ba0,
        minMinutes: 6,
        maxMinutes: 20,
      },
      {
        id: 3,
        name: 'Sessão breve',
        rangeLabel: '21–59 min',
        arch: 'Casa compacta',
        color: '#789689',
        accentCss: '#789689',
        hex: 0x789689,
        glowHex: 0x789689,
        minMinutes: 21,
        maxMinutes: 59,
      },
      {
        id: 4,
        name: 'Sessão inicial',
        rangeLabel: '1h – 2h',
        arch: 'Sobrado',
        color: '#87a17d',
        accentCss: '#87a17d',
        hex: 0x87a17d,
        glowHex: 0x87a17d,
        minMinutes: 60,
        maxMinutes: 119,
      },
      {
        id: 5,
        name: 'Sessão casual',
        rangeLabel: '2h – 6h',
        arch: 'Prédio Residencial',
        color: '#a5a16f',
        accentCss: '#a5a16f',
        hex: 0xa5a16f,
        glowHex: 0xa5a16f,
        minMinutes: 120,
        maxMinutes: 359,
      },
      {
        id: 6,
        name: 'Sessão estendida',
        rangeLabel: '6h – 15h',
        arch: 'Conjunto residencial',
        color: '#b89362',
        accentCss: '#b89362',
        hex: 0xb89362,
        glowHex: 0xb89362,
        minMinutes: 360,
        maxMinutes: 899,
      },
      {
        id: 7,
        name: 'Sessão longa',
        rangeLabel: '15h – 40h',
        arch: 'Torre residencial',
        color: '#b47c5e',
        accentCss: '#b47c5e',
        hex: 0xb47c5e,
        glowHex: 0xb47c5e,
        minMinutes: 900,
        maxMinutes: 2399,
      },
      {
        id: 8,
        name: 'Longa duração',
        rangeLabel: '40h – 100h',
        arch: 'Torre de apartamentos',
        color: '#a87572',
        accentCss: '#a87572',
        hex: 0xa87572,
        glowHex: 0xa87572,
        minMinutes: 2400,
        maxMinutes: 5999,
      },
      {
        id: 9,
        name: 'Maratona',
        rangeLabel: '100h – 999h',
        arch: 'Torre central',
        color: '#8f7e91',
        accentCss: '#8f7e91',
        hex: 0x8f7e91,
        glowHex: 0x8f7e91,
        minMinutes: 6000,
        maxMinutes: 59999,
      },
      {
        id: 10,
        name: 'Acervo de horas',
        rangeLabel: '1.000h+ (Exclusiva)',
        arch: 'Marco da cidade',
        color: '#d0b57c',
        accentCss: '#d0b57c',
        hex: 0xd0b57c,
        glowHex: 0xd0b57c,
        minMinutes: 60000,
        maxMinutes: Infinity,
      },
    ];

    function getTierForMinutes(minutes) {
      for (const tier of TIERS) {
        if (minutes >= tier.minMinutes && minutes <= tier.maxMinutes) {
          return tier;
        }
      }
      return minutes < 1 ? TIERS[0] : TIERS[9];
    }

    /**
     * Usa a mesma escala estilizada por faixa em todas as cidades.
     */
    function computeUnifiedHeight(minutes, tierId) {
      const clamp01 = (v) => Math.max(0, Math.min(1, v));
      switch (tierId) {
        case 1: { // 1–5 min
          const t = clamp01((minutes - 1) / 4);
          return 0.85 + t * 0.50;
        }
        case 2: { // 6–20 min
          const t = clamp01((minutes - 6) / 14);
          return 1.65 + t * 0.90;
        }
        case 3: { // 21–59 min
          const t = clamp01((minutes - 21) / 38);
          return 2.9 + t * 1.55;
        }
        case 4: { // 1h–2h (60–119 min)
          const t = clamp01((minutes - 60) / 59);
          return 5.1 + t * 2.1;
        }
        case 5: { // 2h–6h (120–359 min)
          const t = clamp01((minutes - 120) / 239);
          return 7.5 + Math.pow(t, 0.85) * 4.5;
        }
        case 6: { // 6h–15h (360–899 min)
          const t = clamp01((minutes - 360) / 539);
          return 12.0 + Math.pow(t, 0.85) * 6.0;
        }
        case 7: { // 15h–40h (900–2399 min)
          const t = clamp01((minutes - 900) / 1499);
          return 18.0 + Math.pow(t, 0.82) * 9.0;
        }
        case 8: { // 40h–100h (2400–5999 min)
          const t = clamp01((minutes - 2400) / 3599);
          return 28.0 + Math.pow(t, 0.8) * 14.0;
        }
        case 9: { // 100h–999h -> torres urbanas de escala contida
          const hours = minutes / 60;
          const t = clamp01((hours - 100) / 899);
          return 42.0 + Math.pow(t, 0.78) * 24.0;
        }
        case 10: { // 1000h+ -> marco urbano de maior porte
          const hours = minutes / 60;
          const extra = Math.max(0, hours - 1000);
          return Math.min(110, 75.0 + Math.sqrt(extra) * 0.45);
        }
        default:
          return 2.0;
      }
    }

    function formatPlaytime(minutes, isHourEntry = false) {
      if (isHourEntry || minutes >= 60) {
        const h = Math.round((minutes / 60) * 10) / 10;
        return `${h.toLocaleString('pt-BR')}h`;
      }
      return `${Math.round(minutes)} min`;
    }

    function formatHoursPrecise(minutes) {
      if (minutes < 60) return `${Math.round(minutes)} min`;
      const h = minutes / 60;
      return h >= 100
        ? `${Math.round(h).toLocaleString('pt-BR')}h`
        : `${(Math.round(h * 10) / 10).toLocaleString('pt-BR')}h`;
    }

    function calculateBuildingPopulation(minutes) {
      return Math.max(1, Math.round((minutes / 60) * 10));
    }

    function formatPopulation(population) {
      return Math.round(population).toLocaleString('pt-BR');
    }

    // =========================================================================
    // 3. PARSER DE LOG (.TXT) + ESTATÍSTICAS ANALÍTICAS
    // =========================================================================
    function parseSteamLog(rawText, fallbackName = 'Jogador') {
      const lines = rawText.split(/\r?\n/);
      let player = fallbackName;
      let readingHours = false;
      const games = [];

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        const playerMatch = line.match(/player\s*:\s*(.+)$/i);
        if (playerMatch && playerMatch[1].trim()) {
          player = playerMatch[1].trim();
          continue;
        }

        // Linha contendo "hora" alterna unidade para horas
        if (/hora/i.test(line) && !/^\d+\s*[-:]/.test(line)) {
          readingHours = true;
          continue;
        }

        const entryMatch = line.match(/^(\d+(?:[.,]\d+)?)\s*[-:]\s*(\d+)\s*x?/i);
        if (entryMatch) {
          const val = parseFloat(entryMatch[1].replace(',', '.'));
          const freq = parseInt(entryMatch[2], 10);
          if (!Number.isFinite(val) || !Number.isFinite(freq) || freq <= 0 || val <= 0) continue;

          const minutes = readingHours ? Math.round(val * 60) : Math.round(val);
          const tier = getTierForMinutes(minutes);
          for (let i = 0; i < freq; i++) {
            games.push({ minutes, isHourEntry: readingHours, tier });
          }
        }
      }

      return { player, games };
    }

    function computeCityStats(games) {
      const totalGames = games.length;
      if (totalGames === 0) {
        return {
          totalGames: 0,
          totalMinutes: 0,
          totalHours: 0,
          totalPopulation: 0,
          avgMinutes: 0,
          medianMinutes: 0,
          maxMinutes: 0,
          pctUnder1h: 0,
          pctOver15h: 0,
          megaCount: 0,
          tierCounts: Array(10).fill(0),
        };
      }

      const sortedAsc = [...games].sort((a, b) => a.minutes - b.minutes);
      let totalMinutes = 0;
      let totalPopulation = 0;
      let under1h = 0;
      let over15h = 0;
      let megaCount = 0;
      const tierCounts = Array(10).fill(0);

      for (const g of sortedAsc) {
        totalMinutes += g.minutes;
        totalPopulation += calculateBuildingPopulation(g.minutes);
        if (g.minutes < 60) under1h++;
        if (g.minutes >= 900) over15h++;
        if (g.minutes >= 60000) megaCount++;
        tierCounts[g.tier.id - 1]++;
      }

      const mid = Math.floor(totalGames / 2);
      const medianMinutes = totalGames % 2 === 0
        ? (sortedAsc[mid - 1].minutes + sortedAsc[mid].minutes) / 2
        : sortedAsc[mid].minutes;

      return {
        totalGames,
        totalMinutes,
        totalHours: totalMinutes / 60,
        totalPopulation,
        avgMinutes: totalMinutes / totalGames,
        medianMinutes,
        maxMinutes: sortedAsc[totalGames - 1].minutes,
        pctUnder1h: (under1h / totalGames) * 100,
        pctOver15h: (over15h / totalGames) * 100,
        megaCount,
        tierCounts,
      };
    }

    // =========================================================================
    // 4. ESTADO GLOBAL DA APLICAÇÃO
    // =========================================================================
    let nextCityId = 1;
    const state = {
      cities: [],            // [{ id, name, rawLog, games, stats, accent, worldX, worldZ, radius, maxHeight, buildingsByTier }]
      activeCityId: null,
      viewMode: 'multi',     // 'multi' | 'single'
      spreadLevel: 3,        // 1=Compacta, 2=Normal, 3=Espalhada (padrão), 4=Metrópole Ampla
      bloomEnabled: false,
      compareSelectedIds: new Set(),
      compareChartMode: 'pct', // 'pct' | 'abs'
    };

    const SPREAD_CONFIG = {
      1: { label: 'Compacta', lotStep: 4.3, streetGap: 3.4, avenueWidth: 7.2, densityScale: 0.92, outerVoid: 0.14 },
      2: { label: 'Normal', lotStep: 5.1, streetGap: 4.6, avenueWidth: 9.2, densityScale: 0.72, outerVoid: 0.28 },
      3: { label: 'Espalhada', lotStep: 6.1, streetGap: 6.2, avenueWidth: 11.8, densityScale: 0.52, outerVoid: 0.44 },
      4: { label: 'Metrópole Ampla', lotStep: 7.2, streetGap: 7.8, avenueWidth: 14.5, densityScale: 0.38, outerVoid: 0.58 },
    };

    // =========================================================================
    // 5. SETUP THREE.JS, ILUMINAÇÃO NOTURNA E PÓS-PROCESSAMENTO BLOOM
    // =========================================================================
    const container = document.getElementById('canvas-container');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc3d1d8);
    scene.fog = new THREE.FogExp2(0xc3d1d8, 0.00105);

    const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 1, 3500);
    camera.position.set(165, 118, 195);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    // Pós-processamento com UnrealBloomPass (com fallback seguro)
    let composer = null;
    let bloomPass = null;
    try {
      composer = new EffectComposer(renderer);
      const renderPass = new RenderPass(scene, camera);
      composer.addPass(renderPass);

      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.16,
        0.32,
        0.88
      );
      composer.addPass(bloomPass);
    } catch (err) {
      console.warn('Bloom desativado por fallback WebGL:', err);
      state.bloomEnabled = false;
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.maxPolarAngle = Math.PI / 2 - 0.025;
    controls.minDistance = 18;
    controls.maxDistance = 1400;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.35;
    controls.target.set(0, 18, 0);

    // Iluminação difusa de dia nublado.
    scene.add(new THREE.AmbientLight(0xe4e5dc, 1.25));
    scene.add(new THREE.HemisphereLight(0xdce9ee, 0x777d68, 1.2));

    const sunLight = new THREE.DirectionalLight(0xfff0d6, 1.65);
    sunLight.position.set(180, 260, 150);
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xe0e5df, 0.48);
    fillLight.position.set(-220, 140, -180);
    scene.add(fillLight);

    // Um terreno fosco dá contexto às bases da cidade sem grade futurista.
    function createEnvironmentBackdrop() {
      const terrain = new THREE.Mesh(
        new THREE.PlaneGeometry(4000, 4000),
        new THREE.MeshStandardMaterial({ color: 0x727d62, roughness: 1, metalness: 0 })
      );
      terrain.rotation.x = -Math.PI / 2;
      terrain.position.y = -3.05;
      scene.add(terrain);
    }
    createEnvironmentBackdrop();

    // =========================================================================
    // 6. TEXTURAS PROCEDURAIS VIA CANVAS 2D (FACHADAS E TERRENO URBANO)
    // =========================================================================
    const textureCache = new Map();

    function createWindowTexture(key, primaryCss, secondaryCss, density = 0.56, hasVerticalStripe = false, facadeCss = '#b8aa91') {
      if (textureCache.has(key)) return textureCache.get(key);

      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      // Fachadas claras de pedra/concreto com janelas quentes e discretas.
      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      grad.addColorStop(0, facadeCss);
      grad.addColorStop(1, '#89877d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Semente determinística
      let seed = 7919;
      for (let i = 0; i < key.length; i++) seed = (seed * 37 + key.charCodeAt(i)) % 999983;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      const cols = 8;
      const rows = 24;
      const cw = canvas.width / cols;
      const ch = canvas.height / rows;

      for (let r = 0; r < rows; r++) {
        // Laje divisória
        ctx.fillStyle = 'rgba(77, 73, 65, 0.28)';
        ctx.fillRect(0, r * ch, canvas.width, 3);

        for (let c = 0; c < cols; c++) {
          const wx = c * cw + 5;
          const wy = r * ch + 5;
          const ww = cw - 10;
          const wh = ch - 9;

          if (rand() < density) {
            const pick = rand();
            if (pick < 0.54) ctx.fillStyle = primaryCss;
            else if (pick < 0.80) ctx.fillStyle = secondaryCss;
            else ctx.fillStyle = '#e6d3ad';
            ctx.globalAlpha = 0.68 + rand() * 0.3;
            ctx.fillRect(wx, wy, ww, wh);
            ctx.globalAlpha = 1;
          } else {
            ctx.fillStyle = 'rgba(92, 88, 78, 0.45)';
            ctx.fillRect(wx, wy, ww, wh);
          }
        }
      }

      // Frisos discretos ajudam a distinguir as torres mais altas.
      if (hasVerticalStripe) {
        ctx.fillStyle = primaryCss;
        ctx.globalAlpha = 0.45;
        ctx.fillRect(2, 0, 2, canvas.height);
        ctx.fillRect(canvas.width - 4, 0, 2, canvas.height);
        ctx.globalAlpha = 1;
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      textureCache.set(key, tex);
      return tex;
    }

    function createUrbanGroundTexture() {
      if (textureCache.has('urban_ground')) return textureCache.get('urban_ground');
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#727b5d';
      ctx.fillRect(0, 0, 512, 512);

      // Variação discreta de grama e terra entre os lotes.
      let seed = 104729;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      for (let i = 0; i < 420; i++) {
        const x = rand() * 512;
        const y = rand() * 512;
        const r = 8 + rand() * 34;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(97, 119, 72, 0.12)' : 'rgba(151, 132, 105, 0.08)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(16, 16);
      tex.colorSpace = THREE.SRGBColorSpace;
      textureCache.set('urban_ground', tex);
      return tex;
    }

    // =========================================================================
    // 7. GEOMETRIAS E MATERIAIS REUTILIZÁVEIS (60 FPS MULTI-CIDADES)
    // =========================================================================
    const sharedGeo = {
      box: new THREE.BoxGeometry(1, 1, 1),
      roofPrism: new THREE.ConeGeometry(0.76, 1, 4),
      cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
      octa: new THREE.CylinderGeometry(0.5, 0.58, 1, 8),
      ring: new THREE.TorusGeometry(1, 0.065, 10, 36),
      sphere: new THREE.SphereGeometry(0.5, 10, 10),
      car: new THREE.BoxGeometry(0.55, 0.24, 1.35),
      treeCone: new THREE.ConeGeometry(0.75, 2.2, 6),
    };

    const matDarkHull = new THREE.MeshStandardMaterial({ color: 0x938b7c, roughness: 0.88, metalness: 0.02 });
    const matRoof = new THREE.MeshStandardMaterial({ color: 0x875f4e, roughness: 0.9, metalness: 0.01 });
    const matParkGround = new THREE.MeshStandardMaterial({ color: 0x70815f, roughness: 0.95, metalness: 0 });
    const matPath = new THREE.MeshStandardMaterial({ color: 0xb4ad9c, roughness: 0.95, metalness: 0 });
    const matFountainStone = new THREE.MeshStandardMaterial({ color: 0xaaa18f, roughness: 0.86, metalness: 0.02 });
    const matFountainWater = new THREE.MeshStandardMaterial({ color: 0x78999b, roughness: 0.32, metalness: 0.04 });
    const facadePalette = [
      0xb8a78d, 0xc3b69a, 0xb47c5f, 0xc9bda5, 0xada18d,
      0xa9aaa4, 0x939b9c, 0xb8a98f, 0xa7a49a, 0xc3b79f,
    ];
    const facadeMaterials = facadePalette.map((color) => new THREE.MeshStandardMaterial({
      color, roughness: 0.86, metalness: 0.02,
    }));

    function getFacadeMat(tier) {
      return facadeMaterials[tier.id - 1] || matDarkHull;
    }

    const neonMatCache = new Map();
    function getNeonMat(hex, intensity = 1.65) {
      const key = `${hex}_${intensity}`;
      if (neonMatCache.has(key)) return neonMatCache.get(key);
      const mutedColor = new THREE.Color(hex).lerp(new THREE.Color(0x9b8a70), 0.76);
      const mat = new THREE.MeshStandardMaterial({
        color: mutedColor,
        roughness: 0.82,
        metalness: 0.025,
      });
      neonMatCache.set(key, mat);
      return mat;
    }

    const windowMatCache = new Map();
    function getWindowMat(tier, variant) {
      const key = `t${tier.id}_v${variant}`;
      if (windowMatCache.has(key)) return windowMatCache.get(key);

      const secondaries = ['#a4aaa2', '#b8a88d', '#a89482', '#9f9e91', '#b8b2a1'];
      const sec = secondaries[(tier.id + variant) % secondaries.length];
      const density = tier.id >= 8 ? 0.66 : tier.id >= 5 ? 0.56 : 0.44;
      const facadeCss = `#${facadePalette[tier.id - 1].toString(16).padStart(6, '0')}`;
      const tex = createWindowTexture(key, '#d4bd8d', sec, density, tier.id >= 6, facadeCss);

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

    function addDashedRoadLine(parent, { axis, centerX, centerZ, offset = 0, length, material, dashLength = 2.4, gap = 2.8, width = 0.12, y = 0.055 }) {
      const step = dashLength + gap;
      const count = Math.floor((length - gap) / step);
      if (count < 1) return;

      const dashes = new THREE.InstancedMesh(sharedGeo.box, material, count);
      const dummy = new THREE.Object3D();
      const occupiedLength = count * dashLength + (count - 1) * gap;
      const firstCenter = -occupiedLength / 2 + dashLength / 2;

      for (let i = 0; i < count; i++) {
        const along = firstCenter + i * step;
        dummy.position.set(
          axis === 'x' ? centerX + along : centerX + offset,
          y,
          axis === 'x' ? centerZ + offset : centerZ + along
        );
        dummy.rotation.set(0, axis === 'z' ? Math.PI / 2 : 0, 0);
        dummy.scale.set(dashLength, 0.035, width);
        dummy.updateMatrix();
        dashes.setMatrixAt(i, dummy.matrix);
      }

      dashes.instanceMatrix.needsUpdate = true;
      parent.add(dashes);
    }

    // =========================================================================
    // 8. CONSTRUTOR DAS 10 ARQUITETURAS PROCEDURAIS
    // =========================================================================
    let worldGroup = new THREE.Group();
    scene.add(worldGroup);

    let interactiveMeshes = [];
    let animatedBeacons = [];
    let animatedRings = [];
    let trafficSystems = []; // [{ mesh, vehicles: [...] }]

    // Anel de destaque sob prédio inspecionado
    const highlightRing = new THREE.Mesh(
      new THREE.RingGeometry(1.9, 2.35, 32),
      new THREE.MeshBasicMaterial({ color: 0xb69b68, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    highlightRing.rotation.x = -Math.PI / 2;
    highlightRing.position.y = 0.14;
    highlightRing.visible = false;
    scene.add(highlightRing);

    function createBuildingMesh(game, localX, localZ, cityData, index, placements) {
      const group = new THREE.Group();
      group.position.set(localX, 0, localZ);

      const tier = game.tier;
      const h = computeUnifiedHeight(game.minutes, tier.id);
      const winMat = getWindowMat(tier, index % 3);
      const neonMat = getNeonMat(tier.glowHex, tier.id >= 9 ? 2.2 : 1.55);

      const worldX = cityData.worldX + localX;
      const worldZ = cityData.worldZ + localZ;

      const meta = {
        cityId: cityData.id,
        cityName: cityData.name,
        tier,
        minutes: game.minutes,
        formattedTime: formatPlaytime(game.minutes, game.isHourEntry),
        population: calculateBuildingPopulation(game.minutes),
        height: h,
        arch: tier.arch,
        worldPos: new THREE.Vector3(worldX, h, worldZ),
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

      const civicRoll = createCitySeededRng(`${cityData.name}_${index}_civic`)();
      const siteType = tier.id <= 4 && civicRoll < 0.045
        ? 'Parque de bairro'
        : tier.id >= 5 && civicRoll < 0.035
          ? 'Praça com fonte'
          : null;

      if (siteType) {
        const featureScale = THREE.MathUtils.clamp(1.05 + h / 90, 1.05, 1.85);
        const siteSize = 3.25 * featureScale;
        const plazaMaterial = siteType === 'Parque de bairro' ? matParkGround : matPath;
        meta.siteType = siteType;
        meta.arch = siteType;
        meta.height = siteType === 'Parque de bairro' ? 3.2 * featureScale : 2.6 * featureScale;
        meta.worldPos.y = meta.height;

        addPart(sharedGeo.box, plazaMaterial, siteSize, 0.12, siteSize, 0, 0.03, 0);
        addPart(sharedGeo.box, matPath, siteSize * 0.92, 0.045, 0.34, 0, 0.12, 0);
        addPart(sharedGeo.box, matPath, 0.34, 0.045, siteSize * 0.92, 0, 0.125, 0);

        if (siteType === 'Parque de bairro') {
          const canopyMat = new THREE.MeshStandardMaterial({ color: 0x58744d, roughness: 0.94 });
          const trunkMat = new THREE.MeshStandardMaterial({ color: 0x72583e, roughness: 0.94 });
          for (const [x, z] of [
            [-siteSize * 0.32, -siteSize * 0.32],
            [siteSize * 0.32, siteSize * 0.32],
          ]) {
            addPart(sharedGeo.cylinder, trunkMat, 0.16, 1.15 * featureScale, 0.16, x, 0.65 * featureScale, z, 0, false);
            addPart(sharedGeo.treeCone, canopyMat, 0.82 * featureScale, 0.92 * featureScale, 0.82 * featureScale, x, 1.85 * featureScale, z, 0, false);
          }
          addPart(sharedGeo.box, matDarkHull, 0.9, 0.16, 0.28, 0, 0.34, -siteSize * 0.3, 0, false);
        } else {
          addPart(sharedGeo.cylinder, matFountainStone, siteSize * 0.28, 0.24, siteSize * 0.28, 0, 0.2, 0);
          addPart(sharedGeo.cylinder, matFountainWater, siteSize * 0.22, 0.055, siteSize * 0.22, 0, 0.34, 0);
          addPart(sharedGeo.cylinder, matFountainStone, 0.25 * featureScale, 0.72 * featureScale, 0.25 * featureScale, 0, 0.72 * featureScale, 0);
          addPart(sharedGeo.sphere, matFountainWater, 0.17 * featureScale, 0.24 * featureScale, 0.17 * featureScale, 0, 1.22 * featureScale, 0);
        }

        const nearest = placements
          .filter((placement) => placement.game !== game)
          .reduce((best, placement) => {
            const distance = Math.hypot(placement.x - localX, placement.z - localZ);
            return !best || distance < best.distance ? { ...placement, distance } : best;
          }, null);
        if (nearest && nearest.distance > siteSize * 0.55 + 2.2) {
          const pathLength = nearest.distance - siteSize * 0.55 - 1.8;
          const along = siteSize * 0.55 + pathLength / 2;
          const dx = nearest.x - localX;
          const dz = nearest.z - localZ;
          const path = addPart(
            sharedGeo.box,
            matPath,
            pathLength,
            0.045,
            0.62,
            localX + (dx / nearest.distance) * along,
            0.12,
            localZ + (dz / nearest.distance) * along,
            -Math.atan2(dz, dx),
            false
          );
          path.userData = { ...meta, associatedWith: nearest.game.name };
        }
      } else switch (tier.id) {
        case 1: {
          // Quiosque ou pequeno comércio.
          const w = 1.65, d = 1.55;
          addPart(sharedGeo.box, getFacadeMat(tier), w, h, d, 0, h / 2, 0);
          addPart(sharedGeo.box, matRoof, w + 0.35, 0.16, d + 0.35, 0, h + 0.08, 0, 0, false);
          addPart(sharedGeo.box, matDarkHull, w + 0.12, 0.09, 0.1, 0, h - 0.1, d / 2 + 0.05, 0, false);
          break;
        }
        case 2: {
          // Casa compacta com telhado inclinado.
          const w = 2.15, d = 1.9;
          const wallH = h * 0.65;
          const roofH = h * 0.42;
          addPart(sharedGeo.box, getFacadeMat(tier), w, wallH, d, 0, wallH / 2, 0);
          addPart(sharedGeo.roofPrism, matRoof, w * 1.15, roofH, d * 1.15, 0, wallH + roofH / 2, 0, Math.PI / 4, false);
          addPart(sharedGeo.box, matDarkHull, 0.45, wallH * 0.68, 0.1, 0, wallH * 0.35, d / 2 + 0.04, 0, false);
          break;
        }
        case 3: {
          // Faixa 3: Casinha suburbana 1–2 andares com janelas acesas e teto em prisma
          const w = 2.4, d = 2.25;
          const bodyH = h * 0.72;
          const roofH = h * 0.34;
          addPart(sharedGeo.box, winMat, w, bodyH, d, 0, bodyH / 2, 0);
          addPart(sharedGeo.roofPrism, matRoof, w * 1.12, roofH, d * 1.12, 0, bodyH + roofH / 2, 0, Math.PI / 4, false);
          addPart(sharedGeo.box, neonMat, w + 0.08, 0.1, d + 0.08, 0, bodyH, 0, 0, false);
          break;
        }
        case 4: {
          // Faixa 4: Sobrado comercial com toldo/letreiro neon verde-água/menta
          const w = 2.75, d = 2.5;
          addPart(sharedGeo.box, winMat, w, h, d, 0, h / 2, 0);
          addPart(sharedGeo.box, matRoof, w * 0.94, 0.34, 0.24, 0, h * 0.35, d / 2 + 0.14, 0, false);
          addPart(sharedGeo.box, matRoof, w + 0.15, 0.22, d + 0.15, 0, h + 0.11, 0, 0, false);
          break;
        }
        case 5: {
          // Faixa 5: Prédio residencial baixo com grade de janelas (verde neon)
          const w = 2.9, d = 2.8;
          addPart(sharedGeo.box, winMat, w, h, d, 0, h / 2, 0);
          addPart(sharedGeo.box, matDarkHull, w * 0.68, 0.75, d * 0.68, 0, h + 0.37, 0, 0, false);
          addPart(sharedGeo.box, matRoof, w + 0.1, 0.15, d + 0.1, 0, h - 0.05, 0, 0, false);
          break;
        }
        case 6: {
          // Bloco comercial médio com recuo superior.
          const h1 = h * 0.72;
          const h2 = h * 0.28;
          addPart(sharedGeo.box, winMat, 3.15, h1, 3.0, 0, h1 / 2, 0);
          addPart(sharedGeo.box, matDarkHull, 3.28, 0.22, 3.12, 0, h1, 0, 0, false);
          addPart(sharedGeo.box, winMat, 2.35, h2, 2.25, 0, h1 + h2 / 2, 0);
          addPart(sharedGeo.box, matDarkHull, 2.48, 0.2, 2.38, 0, h, 0, 0, false);
          break;
        }
        case 7: {
          // Torre comercial com base de concreto e cobertura sóbria.
          const w = 3.35, d = 3.35;
          addPart(sharedGeo.box, matDarkHull, w * 1.08, h * 0.16, d * 1.08, 0, h * 0.08, 0, 0, false);
          addPart(sharedGeo.box, winMat, w, h, d, 0, h / 2, 0);
          addPart(sharedGeo.box, matDarkHull, w + 0.24, 0.34, d + 0.24, 0, h, 0, 0, false);
          addPart(sharedGeo.box, matRoof, w * 0.66, 1.8, d * 0.66, 0, h + 0.9, 0, 0, false);
          break;
        }
        case 8: {
          // Arranha-céu escalonado com referências Art Déco.
          const h1 = h * 0.52;
          const h2 = h * 0.30;
          const h3 = h * 0.18;
          addPart(sharedGeo.box, winMat, 3.8, h1, 3.8, 0, h1 / 2, 0);
          addPart(sharedGeo.box, matDarkHull, 3.96, 0.28, 3.96, 0, h1, 0, 0, false);
          addPart(sharedGeo.box, winMat, 2.95, h2, 2.95, 0, h1 + h2 / 2, 0);
          addPart(sharedGeo.box, matDarkHull, 3.12, 0.26, 3.12, 0, h1 + h2, 0, 0, false);
          addPart(sharedGeo.box, winMat, 2.05, h3, 2.05, 0, h1 + h2 + h3 / 2, 0);
          addPart(sharedGeo.box, matDarkHull, 2.22, 0.36, 2.22, 0, h, 0, 0, false);
          const antH = Math.max(5.5, h * 0.15);
          addPart(sharedGeo.cylinder, matDarkHull, 0.2, antH, 0.2, 0, h + antH / 2, 0, 0, false);
          break;
        }
        case 9: {
          // Torre monumental escalonada com estrutura e cobertura em tons de pedra.
          const h1 = h * 0.44;
          const h2 = h * 0.33;
          const h3 = h * 0.23;
          const stoneTrim = getNeonMat(0x8f7e91, 0.65);
          const bronzeTrim = getNeonMat(0x82927c, 0.65);

          addPart(sharedGeo.box, winMat, 4.4, h1, 4.4, 0, h1 / 2, 0);
          addPart(sharedGeo.box, winMat, 3.4, h2, 3.4, 0, h1 + h2 / 2, 0);
          addPart(sharedGeo.box, winMat, 2.35, h3, 2.35, 0, h1 + h2 + h3 / 2, 0);

          // Pilastras estruturais.
          const ribH = h1 + h2 * 0.92;
          addPart(sharedGeo.box, stoneTrim, 0.26, ribH, 0.22, 0, ribH / 2, 2.25, 0, false);
          addPart(sharedGeo.box, stoneTrim, 0.26, ribH, 0.22, 0, ribH / 2, -2.25, 0, false);
          addPart(sharedGeo.box, bronzeTrim, 0.22, ribH, 0.26, 2.25, ribH / 2, 0, 0, false);
          addPart(sharedGeo.box, bronzeTrim, 0.22, ribH, 0.26, -2.25, ribH / 2, 0, 0, false);

          // Deck de observação saliente no topo
          const deckY = h * 0.86;
          addPart(sharedGeo.octa, matDarkHull, 3.6, 1.6, 3.6, 0, deckY, 0, 0, false);
          addPart(sharedGeo.octa, stoneTrim, 3.72, 0.38, 3.72, 0, deckY, 0, 0, false);

          // Antena funcional sem iluminação pulsante.
          const spireH = Math.max(12, h * 0.20);
          addPart(sharedGeo.cylinder, matDarkHull, 0.28, spireH, 0.28, 0, h + spireH / 2, 0, 0, false);
          meta.worldPos.y = h + spireH;
          break;
        }
        case 10: {
          // Edifício cívico monumental de pedra, com torre central e contrafortes.
          const stone = getFacadeMat(tier);
          const trim = matDarkHull;

          const h1 = h * 0.26;
          const h2 = h * 0.36;
          const h3 = h * 0.24;
          const h4 = h * 0.14;

          addPart(sharedGeo.octa, stone, 6.8, h1, 6.8, 0, h1 / 2, 0);
          addPart(sharedGeo.octa, winMat, 5.7, h1 * 0.94, 5.7, 0, h1 * 0.47, 0);
          addPart(sharedGeo.octa, matRoof, 6.6, 0.65, 6.6, 0, h1, 0, 0, false);

          addPart(sharedGeo.box, winMat, 4.4, h2, 4.4, 0, h1 + h2 / 2, 0);
          addPart(sharedGeo.cylinder, trim, 1.25, h * 0.94, 1.25, 0, h * 0.47, 0, 0, false);

          const pillarH = h * 0.78;
          const pOff = 3.15;
          for (const [x, z] of [[pOff, pOff], [-pOff, pOff], [pOff, -pOff], [-pOff, -pOff]]) {
            addPart(sharedGeo.box, stone, 0.95, pillarH, 0.95, x, pillarH / 2, z, 0, false);
          }

          addPart(sharedGeo.octa, winMat, 3.6, h3, 3.6, 0, h1 + h2 + h3 / 2, 0);
          addPart(sharedGeo.octa, matRoof, 3.9, 0.55, 3.9, 0, h1 + h2 + h3, 0, 0, false);
          addPart(sharedGeo.octa, stone, 2.35, h4, 2.35, 0, h1 + h2 + h3 + h4 / 2, 0);

          const spireH = Math.max(24, h * 0.18);
          addPart(sharedGeo.cylinder, trim, 0.34, spireH, 0.34, 0, h + spireH / 2, 0, 0, false);
          addPart(sharedGeo.roofPrism, matRoof, 0.75, 2.2, 0.75, 0, h + spireH + 1.1, 0, 0, false);
          meta.worldPos.y = h + spireH + 2.2;
          break;
        }
      }

      if (!cityData.buildingsByTier.has(tier.id)) cityData.buildingsByTier.set(tier.id, []);
      cityData.buildingsByTier.get(tier.id).push(meta);
      cityData.maxHeight = Math.max(cityData.maxHeight, meta.worldPos.y);

      return group;
    }

    // =========================================================================
    // 9. GERADOR DE LAYOUT ESPALHADO (RUAS LARGAS, LOTES VAZIOS E PRAÇAS)
    // =========================================================================
    function createCitySeededRng(seedStr) {
      let s = 2166136261;
      for (let i = 0; i < seedStr.length; i++) {
        s ^= seedStr.charCodeAt(i);
        s = Math.imul(s, 16777619);
      }
      s = Math.abs(s) % 2147483647 || 1337;
      return () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
      };
    }

    /**
     * Calcula a grade urbana ampla de uma cidade com quarteirões espaçados,
     * avenidas largas, lotes vazios intencionais e praças urbanas.
     */
    function generateSprawlingCityLayout(cityData, spreadCfg) {
      const rand = createCitySeededRng(`${cityData.name}_${cityData.games.length}_${state.spreadLevel}`);
      const sortedGames = [...cityData.games].sort((a, b) => b.minutes - a.minutes);

      // Classificação em 3 grandes zonas metropolitanas
      const downtownGames = [];
      const midtownGames = [];
      const suburbGames = [];

      for (const g of sortedGames) {
        if (g.tier.id >= 8) downtownGames.push(g);
        else if (g.tier.id >= 5) midtownGames.push(g);
        else suburbGames.push(g);
      }

      // Quantidade total de lotes disponíveis bem maior que o nº de jogos (cria raio maior e ruas vazias!)
      const totalGames = Math.max(12, sortedGames.length);
      const targetLots = Math.ceil(totalGames / spreadCfg.densityScale) + 65;

      const blockSize = 3; // Quarteirões 3x3
      const { lotStep, streetGap, avenueWidth } = spreadCfg;
      const blockSpan = blockSize * lotStep + streetGap;

      const coordForIdx = (idx) => {
        const side = idx < 0 ? -1 : 1;
        const ordinal = idx < 0 ? -idx - 1 : idx;
        const block = Math.floor(ordinal / blockSize);
        const inBlock = ordinal % blockSize;
        return side * (avenueWidth / 2 + block * blockSpan + inBlock * lotStep);
      };

      // Determina quantos índices precisamos em cada eixo para caber com folga em formato circular/octogonal
      const sideLots = Math.ceil(Math.sqrt(targetLots * 1.38)) + 3;
      const half = Math.ceil(sideLots / 2);

      const allLots = [];
      for (let gx = -half; gx <= half; gx++) {
        for (let gz = -half; gz <= half; gz++) {
          const x = coordForIdx(gx);
          const z = coordForIdx(gz);
          const dist = Math.hypot(x, z);
          allLots.push({ gx, gz, x, z, dist, used: false });
        }
      }

      // Mantém formato metropolitano orgânico arredondado (corta cantos excessivos)
      allLots.sort((a, b) => a.dist - b.dist);
      const maxUrbanLots = Math.min(allLots.length, Math.max(targetLots + 40, Math.floor(totalGames * 2.15)));
      const urbanLots = allLots.slice(0, maxUrbanLots);
      const maxDist = urbanLots.length > 0 ? urbanLots[urbanLots.length - 1].dist : 45;

      // Raio final da plataforma metropolitana (com anel externo de ruas vazias)
      const cityRadius = Math.max(58, maxDist + streetGap * 2.2 + 12);

      // Alocação orgânica respeitando distância mínima entre torres no Downtown
      const placements = []; // [{ game, x, z }]
      const occupiedCoords = [];

      // 1) Downtown (Faixas 8, 9, 10): centro financeiro espaçado para o skyline respirar
      const downtownMinSpacing = Math.max(lotStep * 1.45, 9.2);
      for (const game of downtownGames) {
        let chosen = null;
        // Procura lotes próximos do centro respeitando espaçamento entre arranha-céus
        const candidatePool = urbanLots.filter((l) => !l.used).slice(0, 120);
        // Pequeno embaralhamento nos primeiros candidatos para não ficar artificial
        const topK = game.tier.id === 10 ? Math.min(8, candidatePool.length) : Math.min(28, candidatePool.length);
        const shuffled = candidatePool.slice(0, topK).sort(() => rand() - 0.5);

        for (const lot of [...shuffled, ...candidatePool.slice(topK)]) {
          const tooClose = occupiedCoords.some(
            (o) => Math.hypot(o.x - lot.x, o.z - lot.z) < (game.tier.id >= 9 ? downtownMinSpacing * 1.25 : downtownMinSpacing)
          );
          if (!tooClose) {
            chosen = lot;
            break;
          }
        }
        if (!chosen) chosen = urbanLots.find((l) => !l.used);
        if (chosen) {
          chosen.used = true;
          occupiedCoords.push({ x: chosen.x, z: chosen.z });
          placements.push({ game, x: chosen.x, z: chosen.z });
        }
      }

      // 2) Anéis intermediários (Faixas 5, 6, 7): densidade média com lotes vazios intercalados
      const midPool = urbanLots.filter((l) => !l.used && l.dist <= maxDist * 0.78);
      // Mistura localmente mantendo tendência radial (faixa 7 mais perto que faixa 5)
      const midAssigned = [];
      let cursor = 0;
      for (const game of midtownGames) {
        // Avança com saltos aleatórios para deixar lotes vazios entre quarteirões
        const skip = rand() < 0.42 ? 1 + Math.floor(rand() * 2) : 0;
        let idx = Math.min(midPool.length - 1, cursor + skip);
        while (idx < midPool.length && midPool[idx].used) idx++;
        if (idx >= midPool.length) {
          const fallback = urbanLots.find((l) => !l.used);
          if (fallback) {
            fallback.used = true;
            midAssigned.push({ game, x: fallback.x, z: fallback.z });
          }
        } else {
          midPool[idx].used = true;
          midAssigned.push({ game, x: midPool[idx].x, z: midPool[idx].z });
          cursor = idx + 1;
        }
      }
      placements.push(...midAssigned);

      // 3) Subúrbios amplos (Faixas 1 a 4): espalhados com muita aleatoriedade e lotes vazios
      const remainingLots = urbanLots.filter((l) => !l.used);
      // Separa em anéis de subúrbio e embaralha bastante para sensação natural de cidade
      for (let i = remainingLots.length - 1; i > 0; i--) {
        // Embaralha dentro de uma janela ampla para manter leve gradiente radial
        const span = Math.min(i, Math.max(18, Math.floor(remainingLots.length * 0.35)));
        const j = i - Math.floor(rand() * span);
        [remainingLots[i], remainingLots[j]] = [remainingLots[j], remainingLots[i]];
      }

      // Seleciona lotes deixando lacunas (ruas vazias nos anéis externos)
      const suburbSlots = [];
      for (let i = 0; i < remainingLots.length && suburbSlots.length < suburbGames.length; i++) {
        const lot = remainingLots[i];
        // Quanto mais externo, maior a chance de pular para criar ruas vazias orgânicas
        const normalizedR = lot.dist / Math.max(1, maxDist);
        const skipChance = normalizedR * spreadCfg.outerVoid;
        const leftNeeded = suburbGames.length - suburbSlots.length;
        const leftAvailable = remainingLots.length - i;
        if (leftAvailable > leftNeeded && rand() < skipChance) continue;
        lot.used = true;
        suburbSlots.push(lot);
      }

      for (let i = 0; i < suburbGames.length && i < suburbSlots.length; i++) {
        const lot = suburbSlots[i];
        const jx = (rand() - 0.5) * 0.7;
        const jz = (rand() - 0.5) * 0.7;
        placements.push({ game: suburbGames[i], x: lot.x + jx, z: lot.z + jz });
      }

      // Lotes vazios selecionados viram praças / parques neon minimalistas
      const emptyLots = urbanLots.filter((l) => !l.used);
      const parks = [];
      for (const lot of emptyLots) {
        if (rand() < 0.16 && parks.length < 48) {
          parks.push({ x: lot.x, z: lot.z });
        }
      }

      // Coletoras marcam os limites dos superquarteirões; vias locais dividem
      // alguns deles em quadras menores, sem transformar toda a base em asfalto.
      const streetPositions = [];
      const numBlocks = Math.ceil(cityRadius / blockSpan);
      for (let block = 1; block <= numBlocks; block++) {
        const offset = block * blockSpan + avenueWidth / 2 - streetGap / 2 - lotStep / 2;
        for (const side of [-1, 1]) {
          const pos = side * offset;
          if (Math.abs(pos) < cityRadius * 0.92) {
            streetPositions.push(pos);
          }
        }
      }

      const localStreetPositions = [];
      for (let block = 0; block < numBlocks; block++) {
        const offset = avenueWidth / 2 + block * blockSpan + lotStep * 1.5;
        for (const side of [-1, 1]) {
          const pos = side * offset;
          if (Math.abs(pos) >= cityRadius * 0.88) continue;

          // Interrupções alternadas criam quadras distintas sem desconectar a malha.
          localStreetPositions.push({
            position: pos,
            skipX: block % 3 === 1,
            skipZ: block % 3 === 2,
          });
        }
      }

      return {
        placements,
        parks,
        cityRadius,
        avenueWidth,
        streetPositions,
        localStreetPositions,
      };
    }

    // =========================================================================
    // 10. CONSTRUÇÃO DE CADA ILHA METROPOLITANA + TRÁFEGO NEON + PONTES
    // =========================================================================
    function buildSingleCityIsland(cityData, spreadCfg) {
      const cityGroup = new THREE.Group();
      cityGroup.position.set(cityData.worldX, 0, cityData.worldZ);

      cityData.buildingsByTier = new Map();
      cityData.maxHeight = 12;

      const layout = generateSprawlingCityLayout(cityData, spreadCfg);
      cityData.radius = layout.cityRadius;
      const R = layout.cityRadius;

      // 1) Terreno urbano fosco; o asfalto fica restrito às ruas.
      const platformGeo = new THREE.CylinderGeometry(R, R * 1.03, 2.8, 48);
      const asphaltMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: createUrbanGroundTexture(),
        roughness: 0.98,
        metalness: 0,
      });
      const platform = new THREE.Mesh(platformGeo, asphaltMat);
      platform.position.y = -1.42;
      cityGroup.add(platform);

      // Guia de concreto na borda da base.
      const borderRing = new THREE.Mesh(
        new THREE.TorusGeometry(R + 0.3, 0.42, 10, 72),
        matPath
      );
      borderRing.rotation.x = Math.PI / 2;
      borderRing.position.y = 0.08;
      cityGroup.add(borderRing);

      // 2) Avenidas principais com asfalto, faixa dupla amarela e divisórias.
      const aveMat = new THREE.MeshStandardMaterial({ color: 0x292b2b, roughness: 0.95, metalness: 0.01 });
      const collectorMat = new THREE.MeshStandardMaterial({ color: 0x545650, roughness: 0.96, metalness: 0 });
      const localRoadMat = new THREE.MeshStandardMaterial({ color: 0x77776d, roughness: 0.97, metalness: 0 });
      const yellowPaint = new THREE.MeshStandardMaterial({ color: 0xe6bf45, roughness: 0.82, metalness: 0 });
      const whitePaint = new THREE.MeshStandardMaterial({ color: 0xd7d5ca, roughness: 0.88, metalness: 0 });
      const roadWidth = layout.avenueWidth * 0.68;
      const avenueChord = 2 * Math.sqrt(Math.max(0, R * R - (roadWidth / 2) ** 2));
      const aveX = new THREE.Mesh(new THREE.PlaneGeometry(avenueChord, roadWidth), aveMat);
      aveX.rotation.x = -Math.PI / 2;
      aveX.position.y = 0.02;
      cityGroup.add(aveX);

      const aveZ = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, avenueChord), aveMat);
      aveZ.rotation.x = -Math.PI / 2;
      aveZ.position.y = 0.022;
      cityGroup.add(aveZ);

      for (const axis of ['x', 'z']) {
        for (const offset of [-0.16, 0.16]) {
          const line = new THREE.Mesh(
            new THREE.PlaneGeometry(axis === 'x' ? avenueChord * 0.97 : 0.13, axis === 'x' ? 0.13 : avenueChord * 0.97),
            yellowPaint
          );
          line.rotation.x = -Math.PI / 2;
          line.position.set(axis === 'z' ? offset : 0, 0.052, axis === 'x' ? offset : 0);
          cityGroup.add(line);
        }

        for (const offset of [-layout.avenueWidth * 0.27, layout.avenueWidth * 0.27]) {
          addDashedRoadLine(cityGroup, {
            axis,
            centerX: 0,
            centerZ: 0,
            offset,
            length: avenueChord * 0.94,
            material: whitePaint,
            dashLength: 3.2,
            gap: 4.2,
            width: 0.11,
            y: 0.055,
          });
        }
      }

      // 3) Coletoras de largura intermediária, com marcação central discreta.
      const collectorWidth = Math.min(3.2, Math.max(2.4, spreadCfg.streetGap * 0.42));
      for (const pos of layout.streetPositions) {
        const chordLen = 2 * Math.sqrt(Math.max(0, R * R - (Math.abs(pos) + collectorWidth / 2) ** 2));
        if (chordLen < 12) continue;

        const sh = new THREE.Mesh(new THREE.PlaneGeometry(chordLen, collectorWidth), collectorMat);
        sh.rotation.x = -Math.PI / 2;
        sh.position.set(0, 0.024, pos);
        cityGroup.add(sh);

        const sv = new THREE.Mesh(new THREE.PlaneGeometry(collectorWidth, chordLen), collectorMat);
        sv.rotation.x = -Math.PI / 2;
        sv.position.set(pos, 0.024, 0);
        cityGroup.add(sv);

        addDashedRoadLine(cityGroup, {
          axis: 'x', centerX: 0, centerZ: pos, length: chordLen,
          material: yellowPaint, dashLength: 1.5, gap: 2.6, width: 0.1, y: 0.05,
        });
        addDashedRoadLine(cityGroup, {
          axis: 'z', centerX: pos, centerZ: 0, length: chordLen,
          material: yellowPaint, dashLength: 1.5, gap: 2.6, width: 0.1, y: 0.05,
        });
      }

      // 4) Ruas locais estreitas conectam coletoras e deixam legíveis as quadras.
      const localRoadWidth = THREE.MathUtils.clamp(spreadCfg.lotStep * 0.28, 1.35, 2.05);
      const localStreetBoundaries = [
        { position: -roadWidth / 2, margin: 0 },
        { position: roadWidth / 2, margin: 0 },
        ...layout.streetPositions.map((position) => ({
          position,
          margin: collectorWidth / 2,
        })),
      ];

      const addLocalSegments = (axis, fixedPosition) => {
        const halfExtent = Math.sqrt(Math.max(0, R * R - fixedPosition * fixedPosition));
        const boundaries = [
          { position: -halfExtent, margin: 0 },
          ...localStreetBoundaries.filter((boundary) => Math.abs(boundary.position) < halfExtent),
          { position: halfExtent, margin: 0 },
        ].sort((a, b) => a.position - b.position);

        for (let i = 0; i < boundaries.length - 1; i++) {
          const left = boundaries[i];
          const right = boundaries[i + 1];
          if (left.position === -roadWidth / 2 && right.position === roadWidth / 2) continue;

          const start = left.position + left.margin;
          const end = right.position - right.margin;
          const length = end - start;
          if (length < 8) continue;

          const road = new THREE.Mesh(
            axis === 'x'
              ? new THREE.PlaneGeometry(length, localRoadWidth)
              : new THREE.PlaneGeometry(localRoadWidth, length),
            localRoadMat
          );
          road.rotation.x = -Math.PI / 2;
          road.position.set(
            axis === 'x' ? (start + end) / 2 : fixedPosition,
            0.026,
            axis === 'x' ? fixedPosition : (start + end) / 2
          );
          cityGroup.add(road);
        }
      };

      for (const local of layout.localStreetPositions) {
        const pos = local.position;
        if (!local.skipX) addLocalSegments('x', pos);
        if (!local.skipZ) addLocalSegments('z', pos);
      }

      // 5) Praças e Parques Urbanos minimalistas nos lotes vazios (InstancedMesh para performance)
      if (layout.parks.length > 0) {
        const treeCount = layout.parks.length * 2;
        const treeMat = new THREE.MeshStandardMaterial({ color: 0x58744d, roughness: 0.94 });
        const treeInst = new THREE.InstancedMesh(sharedGeo.treeCone, treeMat, treeCount);
        const dummy = new THREE.Object3D();
        let tIdx = 0;

        for (const p of layout.parks) {
          const nearest = layout.placements.reduce((best, placement) => {
            const distance = Math.hypot(placement.x - p.x, placement.z - p.z);
            return !best || distance < best.distance ? { ...placement, distance } : best;
          }, null);
          const nearbyHeight = nearest ? computeUnifiedHeight(nearest.game.minutes, nearest.game.tier.id) : 0;
          const parkScale = THREE.MathUtils.clamp(1 + nearbyHeight / 90, 1, 1.7);
          const padSize = 3.2 * parkScale;
          const pad = new THREE.Mesh(new THREE.BoxGeometry(padSize, 0.1, padSize), matParkGround);
          pad.position.set(p.x, 0.025, p.z);
          cityGroup.add(pad);

          const walkway = new THREE.Mesh(sharedGeo.box, matPath);
          walkway.scale.set(padSize * 0.9, 0.045, 0.3);
          walkway.position.set(p.x, 0.105, p.z);
          cityGroup.add(walkway);
          const crosswalk = walkway.clone();
          crosswalk.scale.set(0.3, 0.045, padSize * 0.9);
          cityGroup.add(crosswalk);

          if (nearest && nearest.distance > padSize * 0.55 + 1.8) {
            const dx = nearest.x - p.x;
            const dz = nearest.z - p.z;
            const length = nearest.distance - padSize * 0.55 - 1.8;
            const connection = new THREE.Mesh(sharedGeo.box, matPath);
            connection.scale.set(length, 0.05, 0.55);
            connection.position.set(
              p.x + (dx / nearest.distance) * (padSize * 0.55 + length / 2),
              0.105,
              p.z + (dz / nearest.distance) * (padSize * 0.55 + length / 2)
            );
            connection.rotation.y = -Math.atan2(dz, dx);
            cityGroup.add(connection);
          }

          // Árvores e fontes dimensionadas pela construção vizinha.
          dummy.position.set(p.x - padSize * 0.28, 1.1 * parkScale, p.z - padSize * 0.28);
          dummy.scale.set(0.72 * parkScale, 0.86 * parkScale, 0.72 * parkScale);
          dummy.updateMatrix();
          treeInst.setMatrixAt(tIdx++, dummy.matrix);

          dummy.position.set(p.x + padSize * 0.28, 0.95 * parkScale, p.z + padSize * 0.28);
          dummy.scale.set(0.64 * parkScale, 0.75 * parkScale, 0.64 * parkScale);
          dummy.updateMatrix();
          treeInst.setMatrixAt(tIdx++, dummy.matrix);

          const parkRng = createCitySeededRng(`${cityData.name}_park_${p.x}_${p.z}`);
          if (parkRng() < 0.32) {
            const basin = new THREE.Mesh(sharedGeo.cylinder, matFountainStone);
            basin.scale.set(0.72 * parkScale, 0.26 * parkScale, 0.72 * parkScale);
            basin.position.set(p.x, 0.19 * parkScale, p.z);
            cityGroup.add(basin);
            const water = new THREE.Mesh(sharedGeo.cylinder, matFountainWater);
            water.scale.set(0.54 * parkScale, 0.055 * parkScale, 0.54 * parkScale);
            water.position.set(p.x, 0.34 * parkScale, p.z);
            cityGroup.add(water);
            const pedestal = new THREE.Mesh(sharedGeo.cylinder, matFountainStone);
            pedestal.scale.set(0.16 * parkScale, 0.55 * parkScale, 0.16 * parkScale);
            pedestal.position.set(p.x, 0.62 * parkScale, p.z);
            cityGroup.add(pedestal);
          }
        }
        treeInst.instanceMatrix.needsUpdate = true;
        cityGroup.add(treeInst);
      }

      // 6) Constrói todos os prédios da cidade
      for (let i = 0; i < layout.placements.length; i++) {
        const pl = layout.placements[i];
        const bMesh = createBuildingMesh(pl.game, pl.x, pl.z, cityData, i, layout.placements);
        cityGroup.add(bMesh);
      }

      // 7) Tráfego Animado (InstancedMesh percorrendo avenidas e coletoras)
      const carCount = Math.min(72, Math.max(28, Math.floor(R * 0.48)));
      const carMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const carInst = new THREE.InstancedMesh(sharedGeo.car, carMat, carCount);
      const carPalette = [
        new THREE.Color(0xd0b57c),
        new THREE.Color(0x9a7863),
        new THREE.Color(0x82927c),
        new THREE.Color(0x9b9b8a),
      ];
      const vehicles = [];
      const rand = createCitySeededRng(`traffic_${cityData.name}`);

      for (let i = 0; i < carCount; i++) {
        const onMainAve = i < carCount * 0.62 || layout.streetPositions.length === 0;
        const axis = rand() > 0.5 ? 'x' : 'z';
        const dir = rand() > 0.5 ? 1 : -1;
        let laneOffset = 0;
        let maxTravel = R * 0.92;

        if (onMainAve) {
          laneOffset = dir * (1.2 + rand() * (layout.avenueWidth * 0.25));
        } else {
          const st = layout.streetPositions[Math.floor(rand() * layout.streetPositions.length)];
          laneOffset = st + dir * 0.45;
          maxTravel = Math.sqrt(Math.max(25, R * R * 0.88 - st * st));
        }

        vehicles.push({
          axis,
          dir,
          laneOffset,
          pos: (rand() * 2 - 1) * maxTravel,
          maxTravel,
          speed: (14 + rand() * 24) * (onMainAve ? 1.25 : 0.85),
        });
        carInst.setColorAt(i, carPalette[i % carPalette.length]);
      }
      if (carInst.instanceColor) carInst.instanceColor.needsUpdate = true;
      cityGroup.add(carInst);
      trafficSystems.push({ mesh: carInst, vehicles });

      return cityGroup;
    }

    /**
     * Desenha pontes / feixes luminosos conectando plataformas adjacentes no Modo Multi-Cidades.
     */
    function buildInterCityBridges(visibleCities) {
      if (visibleCities.length < 2) return;

      for (let i = 0; i < visibleCities.length - 1; i++) {
        const a = visibleCities[i];
        const b = visibleCities[i + 1];

        const pA = new THREE.Vector3(a.worldX, -0.2, a.worldZ);
        const pB = new THREE.Vector3(b.worldX, -0.2, b.worldZ);
        const dir = new THREE.Vector3().subVectors(pB, pA);
        const totalDist = dir.length();
        const unit = dir.clone().normalize();

        const start = pA.clone().addScaledVector(unit, a.radius - 1);
        const end = pB.clone().addScaledVector(unit, -(b.radius - 1));
        const bridgeLen = start.distanceTo(end);
        if (bridgeLen <= 2) continue;

        const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
        const angle = Math.atan2(dir.x, dir.z);

        // Ponte viária com sinalização e guias de concreto.
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(5.2, 0.55, bridgeLen),
          new THREE.MeshStandardMaterial({ color: 0x292b2b, roughness: 0.95, metalness: 0.01 })
        );
        deck.position.copy(mid);
        deck.rotation.y = angle;
        worldGroup.add(deck);

        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, bridgeLen), matPath);
        [-2.6, 2.6].forEach((offset) => {
          const edge = curb.clone();
          edge.position.copy(mid);
          edge.rotation.y = angle;
          edge.translateX(offset);
          edge.position.y += 0.3;
          worldGroup.add(edge);
        });
        const bridgeLine = new THREE.MeshStandardMaterial({ color: 0xe6bf45, roughness: 0.82 });
        [-0.12, 0.12].forEach((offset) => {
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, bridgeLen * 0.96), bridgeLine);
          stripe.position.copy(mid);
          stripe.rotation.y = angle;
          stripe.translateX(offset);
          stripe.position.y += 0.29;
          worldGroup.add(stripe);
        });
      }
    }

    // =========================================================================
    // 11. RECONSTRUÇÃO DO MUNDO 3D (MODO MULTI-CIDADES OU FOCO ÚNICO)
    // =========================================================================
    function rebuildWorld(autoFrame = false) {
      // Remove mundo anterior
      scene.remove(worldGroup);
      worldGroup = new THREE.Group();
      scene.add(worldGroup);

      interactiveMeshes = [];
      animatedBeacons = [];
      animatedRings = [];
      trafficSystems = [];
      highlightRing.visible = false;

      const spreadCfg = SPREAD_CONFIG[state.spreadLevel];
      const visibleCities = state.viewMode === 'multi'
        ? state.cities
        : state.cities.filter((c) => c.id === state.activeCityId);

      if (visibleCities.length === 0) {
        renderCityLabels();
        return;
      }

      // Pré-calcula raio aproximado de cada cidade para posicioná-las sem sobreposição
      const estimatedRadii = visibleCities.map((c) => {
        const total = Math.max(12, c.games.length);
        const targetLots = Math.ceil(total / spreadCfg.densityScale) + 65;
        const side = Math.ceil(Math.sqrt(targetLots * 1.38)) + 3;
        const blockSpan = 3 * spreadCfg.lotStep + spreadCfg.streetGap;
        const approxR = (side / 6) * blockSpan + spreadCfg.avenueWidth * 0.6 + 24;
        return Math.max(66, approxR);
      });

      // Posiciona cidades em linha panorâmica levemente arqueada (ótimo para comparar skylines!)
      const gapBetweenIslands = 44;
      if (visibleCities.length === 1) {
        visibleCities[0].worldX = 0;
        visibleCities[0].worldZ = 0;
      } else {
        let cursorX = 0;
        const xs = [];
        for (let i = 0; i < visibleCities.length; i++) {
          if (i === 0) {
            xs.push(0);
          } else {
            cursorX += estimatedRadii[i - 1] + estimatedRadii[i] + gapBetweenIslands;
            xs.push(cursorX);
          }
        }
        const centerShift = xs[xs.length - 1] / 2;
        for (let i = 0; i < visibleCities.length; i++) {
          const x = xs[i] - centerShift;
          // Arco suave para trás nas pontas dá profundidade cinematográfica
          const norm = visibleCities.length > 1 ? (i / (visibleCities.length - 1)) * 2 - 1 : 0;
          const z = -(norm * norm) * 26;
          visibleCities[i].worldX = x;
          visibleCities[i].worldZ = z;
        }
      }

      // Constrói cada ilha e ajusta eventual encoste com o raio real
      for (const city of visibleCities) {
        const island = buildSingleCityIsland(city, spreadCfg);
        worldGroup.add(island);
      }

      buildInterCityBridges(visibleCities);
      renderCityLabels();
      refreshAllUI();

      if (autoFrame) {
        if (state.viewMode === 'multi' && visibleCities.length > 1) {
          frameAllCitiesSkyline();
        } else {
          const active = getActiveCity();
          if (active) focusCityCamera(active, 950);
        }
      }
    }

    // =========================================================================
    // 12. LABELS FLUTUANTES 3D DAS CIDADES (PROJEÇÃO 3D -> 2D)
    // =========================================================================
    const cityLabelsLayer = document.getElementById('city-labels-layer');
    let labelElements = [];

    function renderCityLabels() {
      cityLabelsLayer.innerHTML = '';
      labelElements = [];

      const visibleCities = state.viewMode === 'multi'
        ? state.cities
        : state.cities.filter((c) => c.id === state.activeCityId);

      for (const city of visibleCities) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'city-3d-label rounded-xl hud-glass px-3 py-1.5 shadow-xl border text-left';
        el.style.borderColor = `${city.accent.css}99`;
        el.style.boxShadow = `0 0 18px ${city.accent.css}33`;
        el.innerHTML = `
          <div class="flex items-center gap-1.5">
            <span class="w-2 h-2 rounded-full shrink-0" style="background:${city.accent.css}; box-shadow:0 0 8px ${city.accent.css};"></span>
            <span class="text-xs font-extrabold text-white whitespace-nowrap">${escapeHtml(city.name)}</span>
          </div>
          <div class="text-[10px] font-mono text-slate-300 mt-0.5 whitespace-nowrap">
            ${city.stats.totalGames} jogos • ${Math.round(city.stats.totalHours).toLocaleString('pt-BR')}h • ${formatPopulation(city.stats.totalPopulation)} hab.
          </div>
        `;
        el.addEventListener('click', () => {
          state.activeCityId = city.id;
          refreshAllUI();
          focusCityCamera(city, 900);
          showToast(`Focando metrópole: ${city.name}`);
        });
        cityLabelsLayer.appendChild(el);
        labelElements.push({ city, el });
      }
    }

    const tmpProjVec = new THREE.Vector3();
    function updateCityLabelsPosition() {
      if (cinemaMode) {
        cityLabelsLayer.style.opacity = '0';
        return;
      }
      cityLabelsLayer.style.opacity = '1';

      const w = window.innerWidth;
      const h = window.innerHeight;

      for (const item of labelElements) {
        const { city, el } = item;
        // Posiciona placa acima do centro financeiro ou na frente da plataforma
        const labelY = Math.min(city.maxHeight + 18, Math.max(36, city.maxHeight * 0.72 + 22));
        tmpProjVec.set(city.worldX, labelY, city.worldZ);
        tmpProjVec.project(camera);

        if (tmpProjVec.z > 1) {
          el.style.display = 'none';
          continue;
        }
        const x = (tmpProjVec.x * 0.5 + 0.5) * w;
        const y = (-tmpProjVec.y * 0.5 + 0.5) * h;

        if (x < -120 || x > w + 120 || y < 56 || y > h - 30) {
          el.style.display = 'none';
        } else {
          el.style.display = 'block';
          el.style.left = `${x}px`;
          el.style.top = `${y}px`;
        }
      }
    }

    // =========================================================================
    // 13. CÂMERA SUAVE (FOCO CIDADE, VER TODAS / SKYLINE, FOCO FAIXA)
    // =========================================================================
    let cameraAnim = null;

    function animateCameraTo(toPos, toTarget, duration = 950) {
      cameraAnim = {
        startTime: performance.now(),
        duration,
        fromPos: camera.position.clone(),
        toPos: toPos.clone(),
        fromTarget: controls.target.clone(),
        toTarget: toTarget.clone(),
      };
    }

    function focusCityCamera(city, duration = 950) {
      const r = city.radius || 95;
      const h = Math.max(40, city.maxHeight || 60);
      const dist = Math.max(r * 1.65, h * 1.8);
      const toPos = new THREE.Vector3(
        city.worldX + dist * 0.68,
        Math.max(82, h * 0.78 + 48),
        city.worldZ + dist * 0.85
      );
      const toTarget = new THREE.Vector3(city.worldX, Math.min(h * 0.32, 60), city.worldZ);
      animateCameraTo(toPos, toTarget, duration);
    }

    /**
     * Enquadra todas as cidades em ângulo de skyline perfeito para comparar alturas!
     */
    function frameAllCitiesSkyline() {
      const visible = state.viewMode === 'multi'
        ? state.cities
        : state.cities.filter((c) => c.id === state.activeCityId);
      if (visible.length === 0) return;

      if (visible.length === 1) {
        focusCityCamera(visible[0], 950);
        return;
      }

      let minX = Infinity, maxX = -Infinity, maxH = 50, maxR = 70;
      for (const c of visible) {
        minX = Math.min(minX, c.worldX - c.radius);
        maxX = Math.max(maxX, c.worldX + c.radius);
        maxH = Math.max(maxH, c.maxHeight || 60);
        maxR = Math.max(maxR, c.radius || 80);
      }

      const spanX = maxX - minX;
      const centerX = (minX + maxX) / 2;
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const aspect = camera.aspect || 1.6;
      const distForWidth = (spanX * 0.56) / (Math.tan(fovRad / 2) * aspect);
      const dist = Math.max(distForWidth, maxR * 2.4, maxH * 2.0);

      const toPos = new THREE.Vector3(
        centerX,
        Math.max(95, maxH * 0.52 + 45),
        dist * 0.92
      );
      const toTarget = new THREE.Vector3(centerX, Math.min(maxH * 0.28, 62), 0);
      animateCameraTo(toPos, toTarget, 1100);
    }

    function focusTierInActiveCity(tierId) {
      const city = getActiveCity();
      if (!city || !city.buildingsByTier) return;
      const list = city.buildingsByTier.get(tierId);
      if (!list || list.length === 0) return;

      const meta = list[0];
      const wp = meta.worldPos;
      const dist = Math.max(30, meta.height * 0.9 + 26);

      animateCameraTo(
        new THREE.Vector3(wp.x + dist * 0.72, Math.max(20, meta.height * 0.65 + 16), wp.z + dist * 0.72),
        new THREE.Vector3(wp.x, Math.min(meta.height * 0.52, 85), wp.z),
        900
      );

      highlightRing.position.set(wp.x, 0.14, wp.z);
      highlightRing.material.color.setHex(meta.tier.glowHex);
      highlightRing.visible = true;
      showToast(`${city.name} — Faixa ${tierId}: ${meta.formattedTime}`);
    }

    // =========================================================================
    // 14. GERENCIAMENTO DE CIDADES (ADICIONAR, REMOVER, SIMULAR 1000H+)
    // =========================================================================
    function getActiveCity() {
      return state.cities.find((c) => c.id === state.activeCityId) || state.cities[0] || null;
    }

    function addCityFromLog(rawLog, fallbackName, { select = true, rebuild = true, autoFrame = true } = {}) {
      const parsed = parseSteamLog(rawLog, fallbackName);
      if (parsed.games.length === 0) {
        showToast(`Nenhum jogo válido encontrado em "${fallbackName}".`);
        return null;
      }

      const id = nextCityId++;
      const accent = CITY_ACCENT_COLORS[(id - 1) % CITY_ACCENT_COLORS.length];
      const cityObj = {
        id,
        name: parsed.player,
        rawLog,
        games: parsed.games,
        stats: computeCityStats(parsed.games),
        accent,
        worldX: 0,
        worldZ: 0,
        radius: 90,
        maxHeight: 60,
        buildingsByTier: new Map(),
      };

      state.cities.push(cityObj);
      state.compareSelectedIds.add(id);
      if (select || state.activeCityId === null) {
        state.activeCityId = id;
      }

      if (rebuild) {
        rebuildWorld(autoFrame);
      }
      return cityObj;
    }

    function removeCity(cityId) {
      if (state.cities.length <= 1) {
        showToast('Mantenha pelo menos uma cidade na cena.');
        return;
      }
      state.cities = state.cities.filter((c) => c.id !== cityId);
      state.compareSelectedIds.delete(cityId);
      if (state.activeCityId === cityId) {
        state.activeCityId = state.cities[0].id;
      }
      rebuildWorld(true);
      showToast('Cidade removida da metrópole.');
    }

    function injectMegaTowersIntoActiveCity() {
      const city = getActiveCity();
      if (!city) return;
      city.rawLog = `${city.rawLog.trim()}\n1200 - 1x\n2500 - 1x`;
      const parsed = parseSteamLog(city.rawLog, city.name);
      city.games = parsed.games;
      city.stats = computeCityStats(city.games);
      rebuildWorld(false);
      focusCityCamera(city, 1050);
      showToast(`Entradas fictícias de teste adicionadas a ${city.name}.`);
    }

    function loadSampleCities() {
      let added = 0;
      for (const sample of SAMPLE_LOGS) {
        const exists = state.cities.some((c) => c.name === sample.name);
        if (!exists) {
          addCityFromLog(sample.log, sample.name, { select: false, rebuild: false, autoFrame: false });
          added++;
        }
      }
      if (added === 0) {
        showToast('As 3 cidades exemplo já estão carregadas!');
        state.viewMode = 'multi';
        rebuildWorld(true);
        return;
      }
      state.viewMode = 'multi';
      rebuildWorld(true);
      showToast(`${added} cidades de demonstração adicionadas.`);
    }

    // =========================================================================
    // 15. ATUALIZAÇÃO DO HUD, BARRA SUPERIOR E LEGENDA
    // =========================================================================
    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, (m) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      }[m]));
    }

    function refreshAllUI() {
      const active = getActiveCity();

      // Botões de modo Multi vs Foco
      const btnMulti = document.getElementById('btn-mode-multi');
      const btnSingle = document.getElementById('btn-mode-single');
      if (state.viewMode === 'multi') {
        btnMulti.className = 'px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold bg-cyan-500/30 text-cyan-100 border border-cyan-400/50 transition';
        btnSingle.className = 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white transition';
      } else {
        btnSingle.className = 'px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold bg-fuchsia-500/30 text-fuchsia-100 border border-fuchsia-400/50 transition';
        btnMulti.className = 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white transition';
      }

      // Pills rápidas na barra superior
      const topCitiesEl = document.getElementById('topbar-cities');
      topCitiesEl.innerHTML = '';
      for (const city of state.cities) {
        const isActive = active && city.id === active.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `shrink-0 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition shadow ${
          isActive
            ? 'hud-glass text-white'
            : 'bg-slate-950/65 border-slate-800 text-slate-400 hover:text-white hover:border-slate-600'
        }`;
        if (isActive) {
          btn.style.borderColor = city.accent.css;
          btn.style.boxShadow = `0 0 14px ${city.accent.css}35`;
        }
        btn.innerHTML = `
          <span class="w-2 h-2 rounded-full shrink-0" style="background:${city.accent.css};"></span>
          <span class="max-w-[125px] truncate">${escapeHtml(city.name)}</span>
          <span class="font-mono text-[10px] opacity-75">${city.stats.totalGames}</span>
        `;
        btn.addEventListener('click', () => {
          state.activeCityId = city.id;
          if (state.viewMode === 'single') {
            rebuildWorld(true);
          } else {
            refreshAllUI();
            focusCityCamera(city, 900);
          }
        });
        topCitiesEl.appendChild(btn);
      }

      // Lista de cidades dentro do HUD
      document.getElementById('city-count-badge').textContent = state.cities.length;
      const hudCityList = document.getElementById('hud-city-list');
      hudCityList.innerHTML = '';
      for (const city of state.cities) {
        const isActive = active && city.id === active.id;
        const row = document.createElement('div');
        row.className = `flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border transition ${
          isActive ? 'bg-slate-800/85 border-cyan-400/50' : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700'
        }`;
        row.innerHTML = `
          <button type="button" class="flex-1 flex items-center gap-2 text-left min-w-0">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${city.accent.css}; box-shadow:0 0 8px ${city.accent.css};"></span>
            <div class="min-w-0">
              <div class="text-xs font-bold text-slate-100 truncate">${escapeHtml(city.name)}</div>
              <div class="text-[10px] font-mono text-slate-400">${city.stats.totalGames} jogos • ${Math.round(city.stats.totalHours).toLocaleString('pt-BR')}h</div>
            </div>
          </button>
          ${state.cities.length > 1 ? `<button type="button" data-remove="${city.id}" title="Remover cidade" class="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition text-xs">✕</button>` : ''}
        `;
        row.querySelector('button:first-child').addEventListener('click', () => {
          state.activeCityId = city.id;
          if (state.viewMode === 'single') rebuildWorld(true);
          else {
            refreshAllUI();
            focusCityCamera(city, 900);
          }
        });
        const remBtn = row.querySelector('[data-remove]');
        if (remBtn) {
          remBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            removeCity(city.id);
          });
        }
        hudCityList.appendChild(row);
      }

      // Estatísticas da cidade ativa
      if (active) {
        const dot = document.getElementById('stat-city-dot');
        dot.style.background = active.accent.css;
        dot.style.boxShadow = `0 0 10px ${active.accent.css}`;
        document.getElementById('stat-player').textContent = active.name;
        document.getElementById('stat-population').textContent = formatPopulation(active.stats.totalPopulation);
        document.getElementById('stat-total-games').textContent = active.stats.totalGames.toLocaleString('pt-BR');
        document.getElementById('stat-total-hours').textContent = `${Math.round(active.stats.totalHours).toLocaleString('pt-BR')}h`;
        document.getElementById('stat-max-time').textContent = formatHoursPrecise(active.stats.maxMinutes);

        // Legenda das 10 faixas (da Faixa 10 até a 1)
        const legendList = document.getElementById('legend-list');
        legendList.innerHTML = '';
        [...TIERS].reverse().forEach((tier) => {
          const count = active.stats.tierCounts[tier.id - 1] || 0;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border transition ${
            count > 0
              ? 'bg-slate-900/65 border-slate-700/60 hover:border-cyan-400/60 hover:bg-slate-800/80 cursor-pointer'
              : 'bg-slate-950/40 border-slate-800/40 opacity-45 cursor-default'
          }`;
          btn.innerHTML = `
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${tier.color}; box-shadow:0 0 8px ${tier.color};"></span>
              <div class="min-w-0">
                <div class="text-[11px] font-bold text-slate-100 truncate">F${tier.id} • ${tier.name}</div>
                <div class="text-[10px] text-slate-400 truncate">${tier.rangeLabel} — ${tier.arch}</div>
              </div>
            </div>
            <span class="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-950/85 text-cyan-200 shrink-0">${count}</span>
          `;
          if (count > 0) {
            btn.addEventListener('click', () => focusTierInActiveCity(tier.id));
          }
          legendList.appendChild(btn);
        });
      }
    }

    // =========================================================================
    // 16. DASHBOARD MODAL "COMPARAR CIDADES"
    // =========================================================================
    const compareModal = document.getElementById('compare-modal');

    function openCompareModal() {
      compareModal.classList.remove('hidden');
      compareModal.classList.add('flex');
      renderCompareDashboard();
    }

    function closeCompareModal() {
      compareModal.classList.add('hidden');
      compareModal.classList.remove('flex');
    }

    function renderCompareDashboard() {
      const togglesEl = document.getElementById('compare-city-toggles');
      const addSamplesBtn = document.getElementById('btn-compare-add-samples');
      addSamplesBtn.classList.toggle('hidden', state.cities.length >= 2);

      // Checkboxes/Pills de cidades
      togglesEl.innerHTML = '';
      for (const city of state.cities) {
        const checked = state.compareSelectedIds.has(city.id);
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
          checked
            ? 'bg-slate-800/90 text-white'
            : 'bg-slate-950/60 border-slate-800 text-slate-500 hover:text-slate-300'
        }`;
        if (checked) pill.style.borderColor = city.accent.css;
        pill.innerHTML = `
          <span class="w-2.5 h-2.5 rounded-full" style="background:${checked ? city.accent.css : '#475569'};"></span>
          <span>${escapeHtml(city.name)}</span>
          <span class="text-[10px] opacity-75">${checked ? '✓' : '+'}</span>
        `;
        pill.addEventListener('click', () => {
          if (state.compareSelectedIds.has(city.id)) {
            if (state.compareSelectedIds.size > 1) state.compareSelectedIds.delete(city.id);
          } else {
            state.compareSelectedIds.add(city.id);
          }
          renderCompareDashboard();
        });
        togglesEl.appendChild(pill);
      }

      const selected = state.cities.filter((c) => state.compareSelectedIds.has(c.id));
      if (selected.length === 0) return;

      // Líderes por métrica (para medalhas)
      const maxGames = Math.max(...selected.map((c) => c.stats.totalGames));
      const maxPopulation = Math.max(...selected.map((c) => c.stats.totalPopulation));
      const maxHours = Math.max(...selected.map((c) => c.stats.totalHours));
      const maxAvg = Math.max(...selected.map((c) => c.stats.avgMinutes));
      const maxMed = Math.max(...selected.map((c) => c.stats.medianMinutes));
      const maxTower = Math.max(...selected.map((c) => c.stats.maxMinutes));
      const maxOver15 = Math.max(...selected.map((c) => c.stats.pctOver15h));
      const maxMega = Math.max(...selected.map((c) => c.stats.megaCount));
      const showMedal = selected.length > 1;

      const tbody = document.getElementById('compare-table-body');
      tbody.innerHTML = '';

      for (const c of selected) {
        const s = c.stats;
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-900/60 transition';
        const medal = (cond) => (showMedal && cond ? ' <span class="text-amber-300">🏆</span>' : '');

        tr.innerHTML = `
          <td class="py-3 px-4 font-bold text-white">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${c.accent.css}; box-shadow:0 0 8px ${c.accent.css};"></span>
              <span>${escapeHtml(c.name)}</span>
            </div>
          </td>
          <td class="py-3 px-3 text-right font-mono ${showMedal && s.totalGames === maxGames ? 'text-cyan-300 font-bold' : 'text-slate-200'}">
            ${s.totalGames.toLocaleString('pt-BR')}${medal(s.totalGames === maxGames)}
          </td>
          <td class="py-3 px-3 text-right font-mono ${showMedal && s.totalPopulation === maxPopulation ? 'text-amber-300 font-bold' : 'text-slate-200'}">
            ${formatPopulation(s.totalPopulation)}${medal(s.totalPopulation === maxPopulation)}
          </td>
          <td class="py-3 px-3 text-right font-mono ${showMedal && s.totalHours === maxHours ? 'text-fuchsia-300 font-bold' : 'text-slate-200'}">
            ${Math.round(s.totalHours).toLocaleString('pt-BR')}h${medal(s.totalHours === maxHours)}
          </td>
          <td class="py-3 px-3 text-right font-mono ${showMedal && s.avgMinutes === maxAvg ? 'text-emerald-300 font-bold' : 'text-slate-300'}">
            ${formatHoursPrecise(s.avgMinutes)}${medal(s.avgMinutes === maxAvg)}
          </td>
          <td class="py-3 px-3 text-right font-mono ${showMedal && s.medianMinutes === maxMed ? 'text-emerald-300 font-bold' : 'text-slate-300'}">
            ${formatHoursPrecise(s.medianMinutes)}${medal(s.medianMinutes === maxMed)}
          </td>
          <td class="py-3 px-3 text-right font-mono ${showMedal && s.maxMinutes === maxTower ? 'text-amber-300 font-bold' : 'text-slate-200'}">
            ${formatHoursPrecise(s.maxMinutes)}${medal(s.maxMinutes === maxTower)}
          </td>
          <td class="py-3 px-3 text-right font-mono text-slate-300">
            ${s.pctUnder1h.toFixed(1)}%
          </td>
          <td class="py-3 px-3 text-right font-mono ${showMedal && s.pctOver15h === maxOver15 ? 'text-cyan-300 font-bold' : 'text-slate-300'}">
            ${s.pctOver15h.toFixed(1)}%${medal(s.pctOver15h === maxOver15)}
          </td>
          <td class="py-3 px-4 text-right font-mono ${s.megaCount > 0 ? 'text-amber-300 font-extrabold' : 'text-slate-500'}">
            ${s.megaCount}${medal(s.megaCount > 0 && s.megaCount === maxMega)}
          </td>
        `;
        tbody.appendChild(tr);
      }

      // Legenda compacta das faixas
      const legendEl = document.getElementById('compare-tier-legend');
      legendEl.innerHTML = TIERS.map((t) => `
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-300">
          <span class="w-2 h-2 rounded-full" style="background:${t.color};"></span>
          <span>F${t.id} (${t.rangeLabel.replace(' (Exclusiva)', '')})</span>
        </span>
      `).join('');

      // Botões de modo do gráfico
      const btnPct = document.getElementById('btn-chart-pct');
      const btnAbs = document.getElementById('btn-chart-abs');
      if (state.compareChartMode === 'pct') {
        btnPct.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500/25 text-cyan-200 transition';
        btnAbs.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white transition';
      } else {
        btnAbs.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500/25 text-cyan-200 transition';
        btnPct.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white transition';
      }

      // Renderização do gráfico comparativo
      const chartArea = document.getElementById('compare-chart-area');
      chartArea.innerHTML = '';

      if (state.compareChartMode === 'pct') {
        // Barras empilhadas 100% por cidade
        for (const c of selected) {
          const total = Math.max(1, c.stats.totalGames);
          const segments = TIERS.map((t) => {
            const count = c.stats.tierCounts[t.id - 1];
            const pct = (count / total) * 100;
            if (count === 0) return '';
            return `
              <div title="${escapeHtml(c.name)} • F${t.id} (${t.name}): ${count} jogos (${pct.toFixed(1)}%)"
                   style="width:${pct}%; background:${t.color};"
                   class="h-full first:rounded-l-lg last:rounded-r-lg transition-all duration-300 hover:brightness-125 relative group flex items-center justify-center overflow-hidden">
                ${pct >= 7 ? `<span class="text-[10px] font-mono font-bold text-slate-950/90 drop-shadow">${Math.round(pct)}%</span>` : ''}
              </div>
            `;
          }).join('');

          const row = document.createElement('div');
          row.className = 'space-y-1';
          row.innerHTML = `
            <div class="flex items-center justify-between text-xs">
              <span class="font-bold text-slate-100 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full" style="background:${c.accent.css};"></span>
                ${escapeHtml(c.name)}
              </span>
              <span class="font-mono text-[11px] text-slate-400">${c.stats.totalGames} jogos • ${Math.round(c.stats.totalHours).toLocaleString('pt-BR')}h</span>
            </div>
            <div class="w-full h-7 rounded-lg bg-slate-900 border border-slate-800 flex overflow-hidden p-0.5 gap-[1px]">
              ${segments}
            </div>
          `;
          chartArea.appendChild(row);
        }
      } else {
        // Barras agrupadas absolutas por Faixa (F1 a F10)
        const maxTierCount = Math.max(
          1,
          ...selected.flatMap((c) => c.stats.tierCounts)
        );
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-1 md:grid-cols-2 gap-3';

        TIERS.forEach((tier) => {
          const card = document.createElement('div');
          card.className = 'rounded-xl bg-slate-900/70 border border-slate-800 p-3 space-y-2';
          const barsHtml = selected.map((c) => {
            const count = c.stats.tierCounts[tier.id - 1];
            const wPct = (count / maxTierCount) * 100;
            return `
              <div class="flex items-center gap-2 text-[11px]">
                <span class="w-28 truncate text-slate-300">${escapeHtml(c.name)}</span>
                <div class="flex-1 h-3.5 rounded bg-slate-950 overflow-hidden">
                  <div class="h-full rounded transition-all duration-300" style="width:${wPct}%; background:${c.accent.css};"></div>
                </div>
                <span class="w-8 text-right font-mono font-bold text-slate-200">${count}</span>
              </div>
            `;
          }).join('');

          card.innerHTML = `
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-white flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full" style="background:${tier.color};"></span>
                F${tier.id} • ${tier.name}
              </span>
              <span class="text-[10px] font-mono text-slate-400">${tier.rangeLabel.replace(' (Exclusiva)', '')}</span>
            </div>
            <div class="space-y-1.5">${barsHtml}</div>
          `;
          grid.appendChild(card);
        });
        chartArea.appendChild(grid);
      }
    }

    // =========================================================================
    // 17. RAYCASTING (HOVER TOOLTIP + CLIQUE NO CARTÃO DETALHADO)
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const tooltip = document.getElementById('building-tooltip');
    const selectedCard = document.getElementById('selected-building-card');

    function inspectPointer(clientX, clientY, isClick = false) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);

      if (hits.length > 0) {
        const meta = hits[0].object.userData;
        if (meta && meta.tier) {
          renderer.domElement.style.cursor = 'pointer';

          // Atualiza Tooltip
          const ttColor = document.getElementById('tt-color');
          ttColor.style.backgroundColor = meta.tier.color;
          ttColor.style.boxShadow = `0 0 10px ${meta.tier.color}`;
          document.getElementById('tt-tier').textContent = `Faixa ${meta.tier.id} (${meta.tier.rangeLabel.replace(' (Exclusiva)', '')})`;
          document.getElementById('tt-city').textContent = meta.cityName;
          document.getElementById('tt-category').textContent = meta.tier.name;
          document.getElementById('tt-arch').textContent = meta.arch || meta.tier.arch;
          document.getElementById('tt-time').textContent = meta.formattedTime;
          document.getElementById('tt-population').textContent = formatPopulation(meta.population);

          let left = clientX + 16;
          let top = clientY - 14;
          if (left + 275 > window.innerWidth) left = clientX - 285;
          if (top + 110 > window.innerHeight) top = window.innerHeight - 120;
          if (top < 12) top = 12;
          tooltip.style.left = `${left}px`;
          tooltip.style.top = `${top}px`;
          tooltip.classList.remove('hidden');

          highlightRing.position.set(meta.worldPos.x, 0.14, meta.worldPos.z);
          highlightRing.material.color.setHex(meta.tier.glowHex);
          highlightRing.visible = true;

          // Se clicou, abre o cartão detalhado
          if (isClick) {
            const selDot = document.getElementById('sel-dot');
            selDot.style.backgroundColor = meta.tier.color;
            selDot.style.boxShadow = `0 0 10px ${meta.tier.color}`;
            document.getElementById('sel-tier').textContent = `Faixa ${meta.tier.id} • ${meta.tier.rangeLabel}`;
            document.getElementById('sel-category').textContent = meta.tier.name;
            document.getElementById('sel-city').textContent = meta.cityName;
            document.getElementById('sel-time').textContent = meta.formattedTime;
            document.getElementById('sel-arch').textContent = meta.arch || meta.tier.arch;
            document.getElementById('sel-height').textContent = `${meta.height.toFixed(1)} u`;
            document.getElementById('sel-population').textContent = formatPopulation(meta.population);
            selectedCard.classList.remove('hidden');
          }
          return;
        }
      }

      renderer.domElement.style.cursor = 'grab';
      if (!isClick) {
        tooltip.classList.add('hidden');
        highlightRing.visible = false;
      }
    }

    let downPos = { x: 0, y: 0 };
    renderer.domElement.addEventListener('pointerdown', (e) => {
      downPos = { x: e.clientX, y: e.clientY };
      cameraAnim = null;
    });
    renderer.domElement.addEventListener('pointermove', (e) => {
      if (e.buttons > 0) {
        tooltip.classList.add('hidden');
        return;
      }
      inspectPointer(e.clientX, e.clientY, false);
    });
    renderer.domElement.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 6) {
        inspectPointer(e.clientX, e.clientY, true);
      }
    });

    // =========================================================================
    // 18. EVENTOS DE INTERFACE, UPLOAD MÚLTIPLO, DRAG & DROP E MODO CINEMA
    // =========================================================================
    let toastTimer = null;
    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
    }

    // Toggle do painel lateral
    const hudPanel = document.getElementById('hud-panel');
    let hudOpen = window.innerWidth >= 768;
    const syncHudVisibility = () => {
      hudPanel.classList.toggle('-translate-x-[120%]', !hudOpen);
    };
    syncHudVisibility();

    document.getElementById('btn-toggle-hud').addEventListener('click', () => {
      hudOpen = !hudOpen;
      syncHudVisibility();
    });
    document.getElementById('btn-close-hud').addEventListener('click', () => {
      hudOpen = false;
      syncHudVisibility();
    });

    // Modo Cinematográfico (esconde toda a UI)
    let cinemaMode = false;
    const topBar = document.getElementById('top-bar');
    const bottomControls = document.getElementById('bottom-controls');
    const btnExitCinema = document.getElementById('btn-exit-cinema');

    function setCinemaMode(enabled) {
      cinemaMode = enabled;
      topBar.classList.toggle('-translate-y-24', enabled);
      topBar.classList.toggle('opacity-0', enabled);
      bottomControls.classList.toggle('translate-y-24', enabled);
      hudPanel.classList.toggle('-translate-x-[120%]', enabled || !hudOpen);
      if (enabled) selectedCard.classList.add('hidden');
      btnExitCinema.classList.toggle('hidden', !enabled);
      btnExitCinema.classList.toggle('flex', enabled);
    }
    document.getElementById('btn-cinema').addEventListener('click', () => setCinemaMode(true));
    btnExitCinema.addEventListener('click', () => setCinemaMode(false));

    // Fechar cartão de prédio selecionado
    document.getElementById('btn-close-selected').addEventListener('click', () => {
      selectedCard.classList.add('hidden');
    });

    // Modos Multi-Cidades vs Foco Único
    document.getElementById('btn-mode-multi').addEventListener('click', () => {
      if (state.viewMode === 'multi') return;
      state.viewMode = 'multi';
      rebuildWorld(true);
      showToast('Modo Arquipélago Multi-Cidades ativado');
    });
    document.getElementById('btn-mode-single').addEventListener('click', () => {
      if (state.viewMode === 'single') return;
      state.viewMode = 'single';
      rebuildWorld(true);
      showToast('Modo Foco Único ativado');
    });

    // Ver Todas
    document.getElementById('btn-view-all').addEventListener('click', () => {
      if (state.viewMode !== 'multi' && state.cities.length > 1) {
        state.viewMode = 'multi';
        rebuildWorld(true);
      } else {
        frameAllCitiesSkyline();
      }
      showToast('Enquadrando todas as cidades no horizonte');
    });

    // Slider de Espalhamento / Raio
    const spreadSlider = document.getElementById('spread-slider');
    const spreadLabel = document.getElementById('spread-label');
    spreadSlider.addEventListener('input', () => {
      state.spreadLevel = parseInt(spreadSlider.value, 10);
      spreadLabel.textContent = SPREAD_CONFIG[state.spreadLevel].label;
      rebuildWorld(false);
    });

    // Toggle Bloom
    const btnToggleBloom = document.getElementById('btn-toggle-bloom');
    btnToggleBloom.addEventListener('click', () => {
      if (!composer) {
        showToast('Bloom não suportado neste dispositivo.');
        return;
      }
      state.bloomEnabled = !state.bloomEnabled;
      btnToggleBloom.textContent = state.bloomEnabled ? 'ON' : 'OFF';
      btnToggleBloom.className = state.bloomEnabled
        ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 hover:bg-cyan-500/35 transition'
        : 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 border border-slate-700 text-slate-400 hover:text-white transition';
    });

    // Auto-girar e Resetar Câmera
    document.getElementById('btn-autorotate').addEventListener('click', () => {
      controls.autoRotate = !controls.autoRotate;
      document.getElementById('label-autorotate').textContent = `Auto-girar: ${controls.autoRotate ? 'ON' : 'OFF'}`;
    });
    document.getElementById('btn-reset-cam').addEventListener('click', () => {
      if (state.viewMode === 'multi' && state.cities.length > 1) frameAllCitiesSkyline();
      else {
        const active = getActiveCity();
        if (active) focusCityCamera(active, 900);
      }
    });

    // Simular megatorres e carregar cidades de demonstração.
    document.getElementById('btn-inject-1000').addEventListener('click', injectMegaTowersIntoActiveCity);
    document.getElementById('btn-load-samples').addEventListener('click', loadSampleCities);

    // Upload de múltiplos arquivos .txt
    async function handleFilesUpload(fileList) {
      const files = Array.from(fileList || []).filter((f) => f.size > 0);
      if (files.length === 0) return;

      let addedCount = 0;
      for (const file of files) {
        const text = await file.text();
        const cleanName = file.name.replace(/\.txt$/i, '').trim() || 'Jogador';
        const added = addCityFromLog(text, cleanName, { select: true, rebuild: false, autoFrame: false });
        if (added) addedCount++;
      }

      if (addedCount > 0) {
        state.viewMode = 'multi';
        rebuildWorld(true);
        showToast(addedCount === 1 ? 'Nova cidade adicionada!' : `${addedCount} novas cidades adicionadas!`);
      }
    }

    const fileInput = document.getElementById('file-input');
    fileInput.addEventListener('change', (e) => {
      handleFilesUpload(e.target.files);
      fileInput.value = '';
    });

    // Drag & Drop de um ou vários arquivos .txt
    const dropOverlay = document.getElementById('drop-overlay');
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragDepth++;
      dropOverlay.classList.remove('hidden');
      dropOverlay.classList.add('flex');
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('dragleave', () => {
      dragDepth--;
      if (dragDepth <= 0) {
        dragDepth = 0;
        dropOverlay.classList.add('hidden');
        dropOverlay.classList.remove('flex');
      }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      dropOverlay.classList.add('hidden');
      dropOverlay.classList.remove('flex');
      handleFilesUpload(e.dataTransfer?.files);
    });

    // Modal: Colar Log
    const pasteModal = document.getElementById('paste-modal');
    const pasteNameInput = document.getElementById('paste-player-name');
    const pasteTextarea = document.getElementById('paste-textarea');

    const closePasteModal = () => {
      pasteModal.classList.add('hidden');
      pasteModal.classList.remove('flex');
    };
    document.getElementById('btn-paste-log').addEventListener('click', () => {
      pasteNameInput.value = '';
      pasteTextarea.value = '';
      pasteModal.classList.remove('hidden');
      pasteModal.classList.add('flex');
    });
    document.getElementById('btn-close-paste').addEventListener('click', closePasteModal);
    document.getElementById('btn-cancel-paste').addEventListener('click', closePasteModal);
    document.getElementById('btn-confirm-paste').addEventListener('click', () => {
      const text = pasteTextarea.value.trim();
      if (!text) {
        showToast('Cole algum log antes de adicionar.');
        return;
      }
      const fallback = pasteNameInput.value.trim() || `Jogador ${nextCityId}`;
      const city = addCityFromLog(text, fallback, { select: true, rebuild: false, autoFrame: false });
      if (city) {
        // Se o usuário digitou explicitamente um nome e o log não tinha Player:, já foi aplicado;
        // se digitou nome customizado, garante o nome digitado caso queira sobrescrever
        if (pasteNameInput.value.trim()) city.name = pasteNameInput.value.trim();
        state.viewMode = 'multi';
        rebuildWorld(true);
        closePasteModal();
        showToast(`Cidade "${city.name}" construída!`);
      }
    });

    // Modal: Comparar Cidades
    document.getElementById('btn-open-compare').addEventListener('click', openCompareModal);
    document.getElementById('btn-close-compare').addEventListener('click', closeCompareModal);
    document.getElementById('btn-chart-pct').addEventListener('click', () => {
      state.compareChartMode = 'pct';
      renderCompareDashboard();
    });
    document.getElementById('btn-chart-abs').addEventListener('click', () => {
      state.compareChartMode = 'abs';
      renderCompareDashboard();
    });
    document.getElementById('btn-compare-add-samples').addEventListener('click', () => {
      loadSampleCities();
      renderCompareDashboard();
    });
    document.getElementById('btn-compare-3d').addEventListener('click', () => {
      closeCompareModal();
      state.viewMode = 'multi';
      rebuildWorld(true);
      showToast('Vista panorâmica 3D de comparação de alturas!');
    });

    // =========================================================================
    // 19. LOOP DE ANIMAÇÃO (TRÁFEGO, BEACONS, ANÉIS, BLOOM E LABELS 3D)
    // =========================================================================
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
    });

    const clock = new THREE.Clock();
    const carDummy = new THREE.Object3D();

    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // 1) Transição suave de câmera
      if (cameraAnim) {
        const t = Math.min(1, (performance.now() - cameraAnim.startTime) / cameraAnim.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        camera.position.lerpVectors(cameraAnim.fromPos, cameraAnim.toPos, ease);
        controls.target.lerpVectors(cameraAnim.fromTarget, cameraAnim.toTarget, ease);
        if (t >= 1) cameraAnim = null;
      }

      // 2) Beacons pulsantes nas Faixas 9 e 10
      for (const b of animatedBeacons) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.0 + b.phase);
        b.mesh.material.emissiveIntensity = 0.12 + pulse * b.baseIntensity;
      }

      // 3) Anéis holográficos flutuantes girando nas Megastruturas (Faixa 10)
      for (const r of animatedRings) {
        r.mesh.rotation.z = elapsed * r.speedY;
        r.mesh.rotation.x = Math.PI / 2 + Math.sin(elapsed * 0.9 + r.phase) * 0.14;
        r.mesh.position.y = r.baseY + Math.sin(elapsed * 1.4 + r.phase) * 1.0;
      }

      // 4) Tráfego neon animado pelas avenidas e ruas vazias
      for (const sys of trafficSystems) {
        const { mesh, vehicles } = sys;
        for (let i = 0; i < vehicles.length; i++) {
          const v = vehicles[i];
          v.pos += v.speed * v.dir * dt;
          if (v.pos > v.maxTravel) v.pos = -v.maxTravel;
          if (v.pos < -v.maxTravel) v.pos = v.maxTravel;

          if (v.axis === 'x') {
            carDummy.position.set(v.pos, 0.22, v.laneOffset);
            carDummy.rotation.set(0, Math.PI / 2, 0);
          } else {
            carDummy.position.set(v.laneOffset, 0.22, v.pos);
            carDummy.rotation.set(0, 0, 0);
          }
          carDummy.updateMatrix();
          mesh.setMatrixAt(i, carDummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }

      controls.update();

      // Renderiza com Bloom ou direto
      if (state.bloomEnabled && composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      // Atualiza placas flutuantes 3D das cidades
      updateCityLabelsPosition();
    }

    // =========================================================================
    // 20. INICIALIZAÇÃO COM A CIDADE DO SILVERIO
    // =========================================================================
    window.onload = () => {
      addCityFromLog(SILVERIO_LOG, 'Silverio', { select: true, rebuild: true, autoFrame: true });
      animate();
    };
