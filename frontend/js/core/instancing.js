import * as THREE from "three";

export const GROUND_TOP_Y = 0.15;

export function shapeCityHeight(rawH, buildingClass = "tower") {
  const minH =
    buildingClass === "house"
      ? 1.05
      : buildingClass === "rowhouse"
        ? 1.45
        : buildingClass === "compound"
          ? 1.85
          : 1.8;
  const h = Math.max(minH, Number(rawH || 2.0));
  if (h <= 10.0) return h;
  return 10.0 + Math.log1p((h - 10.0) * 0.14) * 9.0;
}

export function makeLocalPlacer(placePart, wx, wz, rotY) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  return function placeLocal(
    geoKey,
    matKey,
    mat,
    lx,
    cy,
    lz,
    sx,
    sy,
    sz,
    localRotY,
    color,
    pickIndex = -1
  ) {
    const rx = lx * cosR + lz * sinR;
    const rz = -lx * sinR + lz * cosR;
    placePart(
      geoKey,
      matKey,
      mat,
      wx + rx,
      cy,
      wz + rz,
      sx,
      sy,
      sz,
      rotY + localRotY,
      color,
      pickIndex
    );
  };
}

export function createInstanceCollector(lib) {
  const buckets = new Map();
  const dummy = new THREE.Object3D();
  const fallbackColor = new THREE.Color("#ffffff");

  function pushInstance(geoKey, matKey, mat, matrix, color) {
    const key = `${geoKey}::${matKey}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { geo: lib[geoKey] || lib.box, mat, matrices: [], colors: [] };
      buckets.set(key, bucket);
    }
    bucket.matrices.push(matrix.clone());
    bucket.colors.push(color ? color.clone() : fallbackColor.clone());
  }

  function placePart(geoKey, matKey, mat, wx, cy, wz, sx, sy, sz, rotY, color) {
    dummy.position.set(wx, cy, wz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    pushInstance(geoKey, matKey, mat, dummy.matrix, color);
  }

  function flushToGroup(group) {
    for (const bucket of buckets.values()) {
      const count = bucket.matrices.length;
      if (!count) continue;

      const inst = new THREE.InstancedMesh(bucket.geo, bucket.mat, count);
      inst.castShadow = true;
      inst.receiveShadow = true;

      for (let i = 0; i < count; i++) {
        inst.setMatrixAt(i, bucket.matrices[i]);
        inst.setColorAt(i, bucket.colors[i]);
      }

      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      group.add(inst);
    }
  }

  return { placePart, flushToGroup };
}

export function buildPickingProxyMesh(boxGeo, proxyEntries) {
  const count = proxyEntries.length;
  if (!count) return null;

  // Material invisível para raycast O(N) em 1 único InstancedMesh
  const proxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const proxyMesh = new THREE.InstancedMesh(boxGeo, proxyMat, count);
  proxyMesh.castShadow = false;
  proxyMesh.receiveShadow = false;
  proxyMesh.userData.isPickingProxy = true;

  const dummy = new THREE.Object3D();
  const pickIndices = new Array(count);

  for (let i = 0; i < count; i++) {
    const e = proxyEntries[i];
    dummy.position.set(e.wx, GROUND_TOP_Y + e.height / 2, e.wz);
    dummy.rotation.set(0, e.rotY || 0, 0);
    dummy.scale.set(e.width, Math.max(0.5, e.height), e.depth);
    dummy.updateMatrix();
    proxyMesh.setMatrixAt(i, dummy.matrix);
    pickIndices[i] = e.metaIndex;
  }

  proxyMesh.instanceMatrix.needsUpdate = true;
  proxyMesh.computeBoundingSphere();
  proxyMesh.userData.pickIndices = pickIndices;
  return proxyMesh;
}
