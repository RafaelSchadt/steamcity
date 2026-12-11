/**
 * Indie e Casual — casas aconchegantes estilo "Townscaper".
 * Este módulo é plug-and-play: fornece estilo (paletas + posição da porta) e o atlas de fachadas de casa.
 * O registry anexa estas duas peças ao distrito; as torres seguem pelo builder genérico.
 */

export const HOUSE_CELL = 256;
export const HOUSE_CELL_COUNT = 5; // 4 frentes (0..3) + 1 parede lateral lisa (4)

export const INDIE_HOUSE_STYLE = {
  bodyPalette: ["#f6c9a0", "#eea39a", "#b7dcc8", "#f6e08f", "#bcd0ec", "#e8b9d6", "#f0b886"],
  roofColors: ["#b8553d", "#cc6b4a", "#8f4b3b", "#6f8b6a", "#4e6e86", "#a8654a"],
  accents: ["#e76f51", "#2a9d8f", "#f4a261", "#e9c46a", "#5d8a7a", "#b56576", "#6a8caf"],
  bloomColors: ["#f472b6", "#fbbf24", "#fb7185", "#f8fafc", "#c084fc"],
  // posição horizontal da porta (fração da largura da fachada, 0 = centro) em cada frente 0..3
  doorDx: [-0.26, 0.0, 0.26, 0.24],
};

const S = HOUSE_CELL;
const DOOR_COLORS = ["#2f6f62", "#b8503a", "#d99a2b", "#3a6595"];
const SHUTTER_COLORS = ["#5f8f82", "#c97b5a", "#7a93b8", "#b9a05a"];
const BLOOMS = ["#f472b6", "#fbbf24", "#fb7185", "#ffffff", "#c084fc"];

function drawFlowerBox(a, rng, x, y, w) {
  a.fillStyle = "#7a5a3c";
  a.fillRect(x, y, w, 12);
  a.fillStyle = "#4f8a4a";
  a.fillRect(x + 2, y - 5, w - 4, 7);
  const n = Math.max(3, Math.floor(w / 9));
  for (let i = 0; i < n; i++) {
    a.fillStyle = BLOOMS[Math.floor(rng() * BLOOMS.length)];
    a.beginPath();
    a.arc(x + 6 + i * 9 + rng() * 3, y - 6 - rng() * 3, 3.2, 0, Math.PI * 2);
    a.fill();
  }
}

function drawWindow(a, e, r, rng, x, y, w, h, o = {}) {
  if (o.shutter) {
    const sw = w * 0.34;
    a.fillStyle = o.shutter;
    a.fillRect(x - sw - 5, y - 4, sw, h + 8);
    a.fillRect(x + w + 5, y - 4, sw, h + 8);
    a.fillStyle = "rgba(0,0,0,0.20)";
    for (let sy = y; sy < y + h; sy += 8) {
      a.fillRect(x - sw - 5, sy, sw, 1.5);
      a.fillRect(x + w + 5, sy, sw, 1.5);
    }
  }
  a.fillStyle = "#fffaf0";
  a.fillRect(x - 5, y - 5, w + 10, h + 10);

  const g = a.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, "#6b8aa3");
  g.addColorStop(0.55, "#33495e");
  g.addColorStop(1, "#1f2e3d");
  a.fillStyle = g;
  a.fillRect(x, y, w, h);
  r.fillStyle = "rgb(36,36,36)";
  r.fillRect(x, y, w, h);

  a.fillStyle = "rgba(255,255,255,0.13)";
  a.beginPath();
  a.moveTo(x + w * 0.12, y);
  a.lineTo(x + w * 0.52, y);
  a.lineTo(x + w * 0.22, y + h);
  a.lineTo(x, y + h);
  a.closePath();
  a.fill();

  a.fillStyle = "#fffaf0";
  a.fillRect(x + w / 2 - 1.5, y, 3, h);
  a.fillRect(x, y + h * 0.46, w, 3);

  a.fillStyle = "#eadfcb";
  a.fillRect(x - 8, y + h + 5, w + 16, 6);
  a.fillStyle = "rgba(60,45,35,0.28)";
  a.fillRect(x - 7, y + h + 11, w + 14, 4);

  if (o.flowers) drawFlowerBox(a, rng, x - 4, y + h + 11, w + 8);

  if (o.lit) {
    e.fillStyle = "#ffd27a";
    e.globalAlpha = 0.8 + rng() * 0.2;
    e.fillRect(x + 2, y + 2, w - 4, h - 4);
    e.globalAlpha = 1;
    e.fillStyle = "#000000";
    e.fillRect(x + w / 2 - 1.5, y, 3, h);
    e.fillRect(x, y + h * 0.46, w, 3);
  }
}

function drawDoor(a, e, r, rng, cx, color, arched) {
  const w = 46;
  const x = cx - w / 2;
  const y0 = 138;
  const y1 = 218;

  a.fillStyle = "#fffaf0";
  a.fillRect(x - 5, y0 - 5, w + 10, y1 - y0 + 5);

  a.fillStyle = color;
  if (arched) {
    a.beginPath();
    a.moveTo(x, y1);
    a.lineTo(x, y0 + w / 2);
    a.arc(cx, y0 + w / 2, w / 2, Math.PI, 0);
    a.lineTo(x + w, y1);
    a.closePath();
    a.fill();
  } else {
    a.fillRect(x, y0, w, y1 - y0);
  }
  a.fillStyle = "rgba(0,0,0,0.18)";
  a.fillRect(x + 6, y0 + 28, w - 12, 18);
  a.fillRect(x + 6, y0 + 52, w - 12, y1 - y0 - 58);

  a.fillStyle = "#3b5873";
  a.fillRect(x + 9, y0 + 8, w - 18, 14);
  if (rng() < 0.65) {
    e.fillStyle = "#ffd27a";
    e.globalAlpha = 0.9;
    e.fillRect(x + 9, y0 + 8, w - 18, 14);
    e.globalAlpha = 1;
  }
  r.fillStyle = "rgb(60,60,60)";
  r.fillRect(x + 9, y0 + 8, w - 18, 14);

  a.fillStyle = "#e8c36a";
  a.beginPath();
  a.arc(x + w - 8, y0 + (y1 - y0) * 0.58, 3, 0, Math.PI * 2);
  a.fill();

  a.fillStyle = "#d9d0c2";
  a.fillRect(x - 8, y1, w + 16, 6);
}

function drawSiding(a, rng, cell) {
  if (cell === 1) {
    // reboco
    for (let i = 0; i < 160; i++) {
      a.fillStyle = rng() < 0.5 ? "rgba(90,70,50,0.05)" : "rgba(255,255,255,0.28)";
      a.fillRect(rng() * S, 20 + rng() * 200, 2 + rng() * 5, 1 + rng() * 3);
    }
  } else if (cell === 2) {
    // tábuas e ripas verticais
    for (let x = 0; x < S; x += 22) {
      a.fillStyle = "rgba(90,70,50,0.13)";
      a.fillRect(x, 20, 3, 198);
      a.fillStyle = "rgba(255,255,255,0.30)";
      a.fillRect(x + 3, 20, 1.5, 198);
    }
  } else {
    // tábuas horizontais (clapboard)
    const step = cell === 3 ? 18 : 13;
    for (let y = 26; y < 218; y += step) {
      a.fillStyle = "rgba(120,95,70,0.12)";
      a.fillRect(0, y, S, 2);
      a.fillStyle = "rgba(255,255,255,0.34)";
      a.fillRect(0, y + 2, S, 1);
    }
  }
}

function drawCell(a, e, r, cell, rng, det) {
  for (const c of [a, e, r]) {
    c.save();
    c.translate(cell * S, 0);
    c.beginPath();
    c.rect(0, 0, S, S);
    c.clip();
  }

  a.fillStyle = "#f6f0e4";
  a.fillRect(0, 0, S, S);
  drawSiding(a, rng, cell);

  // faixa intermediária entre pavimentos
  a.fillStyle = "#fffaf0";
  a.fillRect(0, 118, S, 7);
  a.fillStyle = "rgba(70,55,40,0.22)";
  a.fillRect(0, 125, S, 5);

  // embasamento de pedra
  a.fillStyle = "#b3a79a";
  a.fillRect(0, 218, S, S - 218);
  a.fillStyle = "rgba(60,48,38,0.28)";
  for (let x = 0; x < S; x += 28) a.fillRect(x, 218, 2, S - 218);
  a.fillRect(0, 236, S, 2);
  r.fillStyle = "rgb(250,250,250)";
  r.fillRect(0, 218, S, S - 218);

  const lit = () => rng() < 0.62;
  const doorCx = (i) => S * (0.5 + INDIE_HOUSE_STYLE.doorDx[i]);

  if (cell === 0) {
    drawWindow(a, e, r, rng, 56, 44, 40, 58, { shutter: SHUTTER_COLORS[0], lit: lit() });
    drawWindow(a, e, r, rng, 160, 44, 40, 58, { shutter: SHUTTER_COLORS[0], lit: lit() });
    drawDoor(a, e, r, rng, doorCx(0), DOOR_COLORS[0], false);
    drawWindow(a, e, r, rng, 150, 142, 46, 52, { flowers: true, lit: lit() });
  } else if (cell === 1) {
    drawWindow(a, e, r, rng, 52, 44, 42, 58, { lit: lit() });
    drawWindow(a, e, r, rng, 162, 44, 42, 58, { lit: lit() });
    drawDoor(a, e, r, rng, doorCx(1), DOOR_COLORS[1], true);
    drawWindow(a, e, r, rng, 30, 144, 34, 50, { flowers: true, lit: lit() });
    drawWindow(a, e, r, rng, 192, 144, 34, 50, { flowers: true, lit: lit() });
  } else if (cell === 2) {
    drawWindow(a, e, r, rng, 94, 42, 68, 60, { lit: lit() });
    drawDoor(a, e, r, rng, doorCx(2), DOOR_COLORS[2], false);
    drawWindow(a, e, r, rng, 52, 142, 46, 52, { shutter: SHUTTER_COLORS[1], lit: lit() });
  } else if (cell === 3) {
    drawWindow(a, e, r, rng, 44, 44, 40, 58, { lit: lit() });
    drawWindow(a, e, r, rng, 128, 44, 40, 58, { lit: lit() });
    drawDoor(a, e, r, rng, doorCx(3), DOOR_COLORS[3], false);
    // vitrine larga de ateliê/loja
    a.fillStyle = "#fffaf0";
    a.fillRect(18, 140, 132, 74);
    const g = a.createLinearGradient(0, 146, 0, 210);
    g.addColorStop(0, "#7ea0b8");
    g.addColorStop(1, "#243546");
    a.fillStyle = g;
    a.fillRect(24, 146, 120, 62);
    r.fillStyle = "rgb(36,36,36)";
    r.fillRect(24, 146, 120, 62);
    a.fillStyle = "#fffaf0";
    a.fillRect(82, 146, 4, 62);
    a.fillStyle = "rgba(0,0,0,0.30)";
    a.fillRect(24, 146, 120, 10);
    e.fillStyle = "#ffcf7a";
    e.globalAlpha = 0.9;
    e.fillRect(24, 158, 120, 50);
    e.globalAlpha = 1;
    e.fillStyle = "#000000";
    e.fillRect(82, 146, 4, 62);
  } else {
    drawWindow(a, e, r, rng, 106, 46, 44, 56, { lit: lit() });
    drawWindow(a, e, r, rng, 106, 142, 44, 52, { lit: lit() });
  }

  // sombra do beiral no topo da fachada
  const eave = a.createLinearGradient(0, 0, 0, 30);
  eave.addColorStop(0, "rgba(55,38,28,0.34)");
  eave.addColorStop(1, "rgba(55,38,28,0)");
  a.fillStyle = eave;
  a.fillRect(0, 0, S, 30);

  // envelhecimento ligado ao DNA de deterioração
  if (det > 0.22) {
    const n = Math.floor(det * 14);
    for (let i = 0; i < n; i++) {
      a.fillStyle = `rgba(60,50,40,${0.05 + rng() * 0.08})`;
      a.fillRect(rng() * S, 30 + rng() * 150, 3 + rng() * 6, 18 + rng() * 44);
    }
  }

  for (const c of [a, e, r]) c.restore();
}

export function generateIndieHouseFacade(palette, bp, rng, aCtx, eCtx, rCtx) {
  const det = bp?.dna_deterioracao ?? 0.2;
  for (let cell = 0; cell < HOUSE_CELL_COUNT; cell++) {
    drawCell(aCtx, eCtx, rCtx, cell, rng, det);
  }
}
