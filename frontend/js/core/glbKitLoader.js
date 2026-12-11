import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/**
 * Mapeamento dos kits GLB disponíveis por distrito.
 * Resolvido relativo a este módulo (frontend/js/core/glbKitLoader.js -> frontend/assets/models/*),
 * funcionando tanto sob /static/ (FastAPI) quanto em servidor estático na raiz de frontend/.
 */
const DISTRICT_KIT_URLS = {
  simulacao: new URL("../../assets/models/simulacao_kit.glb", import.meta.url).href,
};

const kitLoadCache = new Map();
const gltfLoader = new GLTFLoader();

function disposeMaterialResources(material) {
  if (!material) return;
  for (const value of Object.values(material)) {
    if (value && typeof value === "object" && value.isTexture) {
      value.dispose();
    }
  }
  if (typeof material.dispose === "function") {
    material.dispose();
  }
}

function disposeGltfScene(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === "function") {
      obj.geometry.dispose();
    }
    if (Array.isArray(obj.material)) {
      obj.material.forEach(disposeMaterialResources);
    } else if (obj.material) {
      disposeMaterialResources(obj.material);
    }
  });
}

function ensurePlanarBoxUVs(geo) {
  if (geo.attributes.uv) return geo;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  if (!pos) return geo;

  const uvs = new Float32Array(pos.count * 2);
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();

  for (let i = 0; i + 2 < pos.count; i += 3) {
    p0.fromBufferAttribute(pos, i);
    p1.fromBufferAttribute(pos, i + 1);
    p2.fromBufferAttribute(pos, i + 2);
    e1.subVectors(p1, p0);
    e2.subVectors(p2, p0);
    fn.crossVectors(e1, e2);

    if (fn.lengthSq() < 1e-10 && norm) {
      fn.fromBufferAttribute(norm, i);
    }

    const ax = Math.abs(fn.x);
    const ay = Math.abs(fn.y);
    const az = Math.abs(fn.z);

    for (let k = 0; k < 3; k++) {
      const vi = i + k;
      const x = pos.getX(vi);
      const y = pos.getY(vi);
      const z = pos.getZ(vi);

      let u;
      let v;
      if (ay > ax && ay > az) {
        u = x + 0.5;
        v = z + 0.5;
      } else if (ax >= az) {
        u = z + 0.5;
        v = y + 0.5;
      } else {
        u = x + 0.5;
        v = y + 0.5;
      }

      uvs[vi * 2] = Math.min(1, Math.max(0, u));
      uvs[vi * 2 + 1] = Math.min(1, Math.max(0, v));
    }
  }

  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function normalizeGeometryToUnitCube(geo) {
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  if (!box || box.isEmpty()) return geo;

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  geo.translate(-center.x, -center.y, -center.z);
  geo.scale(
    size.x > 1e-6 ? 1 / size.x : 1,
    size.y > 1e-6 ? 1 / size.y : 1,
    size.z > 1e-6 ? 1 / size.z : 1
  );
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function extractGeometriesFromGltf(gltf) {
  const extracted = {};
  if (!gltf?.scene) return extracted;

  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.name) return;

    let geo = obj.geometry.clone();
    geo.applyMatrix4(obj.matrixWorld);

    if (geo.index) {
      const nonIndexed = geo.toNonIndexed();
      geo.dispose();
      geo = nonIndexed;
    }

    geo.computeVertexNormals();
    normalizeGeometryToUnitCube(geo);
    ensurePlanarBoxUVs(geo);
    extracted[obj.name] = geo;
  });

  disposeGltfScene(gltf.scene);
  return extracted;
}

/**
 * Carrega um arquivo .glb de kit arquitetônico via GLTFLoader com cache em memória,
 * extrai e normaliza cada Mesh nomeada para [-0.5, 0.5]^3 e popula targetLib.
 * Falhas de rede/404 são capturadas silenciosamente para manter fallback procedural.
 */
export async function loadDistrictKit(url, targetLib = null) {
  if (!url) return {};

  let loadPromise = kitLoadCache.get(url);
  if (!loadPromise) {
    loadPromise = gltfLoader
      .loadAsync(url)
      .then((gltf) => extractGeometriesFromGltf(gltf))
      .catch(() => ({}));
    kitLoadCache.set(url, loadPromise);
  }

  const geos = await loadPromise;
  if (targetLib && geos) {
    Object.assign(targetLib, geos);
  }
  return geos;
}

/**
 * Carrega em paralelo os kits .glb disponíveis para os distritos ativos na cidade.
 */
export async function ensureDistrictKits(activeDistrictKeys = null, lib = null) {
  const keys =
    Array.isArray(activeDistrictKeys) && activeDistrictKeys.length
      ? activeDistrictKeys
      : Object.keys(DISTRICT_KIT_URLS);

  const uniqueUrls = [
    ...new Set(keys.map((key) => DISTRICT_KIT_URLS[key]).filter(Boolean)),
  ];

  if (!uniqueUrls.length) return lib;

  await Promise.all(uniqueUrls.map((url) => loadDistrictKit(url, lib)));
  return lib;
}
