import * as THREE from "three";

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashInts(a, b, c = 0) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function adjustColor(hex, { hueShift = 0, satScale = 1, lightScale = 1, lightBias = 0 } = {}) {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  hsl.h = (hsl.h + hueShift + 10) % 1;
  hsl.s = clamp(hsl.s * satScale, 0.04, 0.95);
  hsl.l = clamp(hsl.l * lightScale + lightBias, 0.08, 0.88);
  c.setHSL(hsl.h, hsl.s, hsl.l);
  return c;
}