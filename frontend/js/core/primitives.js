import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function normalizeGeo(raw) {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== "position" && attr !== "normal" && attr !== "uv") {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

export function mergeParts(parts) {
  const norm = parts.map(normalizeGeo);
  const merged = mergeGeometries(norm, false);
  norm.forEach((g) => g.dispose());
  parts.forEach((g) => g.dispose());
  return merged;
}

export function box(w, h, d, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (x || y || z) g.translate(x, y, z);
  return g;
}

export function cyl(rt, rb, h, segs, x = 0, y = 0, z = 0, rotY = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rotY) g.rotateY(rotY);
  if (x || y || z) g.translate(x, y, z);
  return g;
}

export function ico(r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.IcosahedronGeometry(r, 0);
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  if (x || y || z) g.translate(x, y, z);
  return g;
}

export function makeButtress(thickness, h, projBot, projTop = 0.025) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -h / 2);
  shape.lineTo(projBot, -h / 2);
  shape.lineTo(projTop, h / 2);
  shape.lineTo(0, h / 2);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  g.translate(0, 0, -thickness / 2);
  return g;
}

export function placeWallButtresses(parts, halfSpan, offsets, thickness, h, projBot, projTop, cy = 0) {
  for (const off of offsets) {
    const bPosX = makeButtress(thickness, h, projBot, projTop);
    bPosX.translate(halfSpan, cy, off);
    parts.push(bPosX);

    const bNegX = makeButtress(thickness, h, projBot, projTop);
    bNegX.rotateY(Math.PI);
    bNegX.translate(-halfSpan, cy, off);
    parts.push(bNegX);

    const bPosZ = makeButtress(thickness, h, projBot, projTop);
    bPosZ.rotateY(-Math.PI / 2);
    bPosZ.translate(off, cy, halfSpan);
    parts.push(bPosZ);

    const bNegZ = makeButtress(thickness, h, projBot, projTop);
    bNegZ.rotateY(Math.PI / 2);
    bNegZ.translate(off, cy, -halfSpan);
    parts.push(bNegZ);
  }
}

export function makePitchedRoof(width = 1, height = 1, depth = 1) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, -height / 2);
  shape.lineTo(width / 2, -height / 2);
  shape.lineTo(0, height / 2);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function makeSlantedBlock(w = 1, h = 1, d = 1, slopeTop = 0.45) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, -h / 2 + h * slopeTop);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}
