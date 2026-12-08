import * as THREE from "three";
import { clamp, lerp } from "./utils.js";

function createSkyDome() {
  const geo = new THREE.SphereGeometry(1, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color("#071124") },
      uHorizonColor: { value: new THREE.Color("#14243e") },
      uBottomColor: { value: new THREE.Color("#060b14") },
      uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.4).normalize() },
      uSunColor: { value: new THREE.Color("#fde68a") },
      uSunGlow: { value: 0.35 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunGlow;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;
        vec3 col = h >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(uHorizonColor, uBottomColor, pow(clamp(-h, 0.0, 1.0), 0.7));
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 16.0) * 0.28 * uSunGlow;
        col += uSunColor * pow(sunAmt, 240.0) * 0.9 * uSunGlow;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(500);
  mesh.renderOrder = -1;
  return mesh;
}

export function createEnvironment(scene) {
  const skyDome = createSkyDome();
  scene.add(skyDome);

  const hemiLight = new THREE.HemisphereLight("#bae6fd", "#1e293b", 1.0);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight("#ffffff", 1.8);
  dirLight.position.set(60, 85, 45);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.bias = -0.0005;
  dirLight.shadow.normalBias = 0.04;
  scene.add(dirLight);

  const rimLight = new THREE.DirectionalLight("#7dd3fc", 0.55);
  rimLight.position.set(-55, 38, -50);
  scene.add(rimLight);

  const waterUniforms = {
    uTime: { value: 0 },
    uIslandRadius: { value: 35 },
    uShallowColor: { value: new THREE.Color("#155e75") },
  };

  const waterGeo = new THREE.PlaneGeometry(1, 1);
  const waterMat = new THREE.MeshStandardMaterial({
    color: "#0b2239",
    roughness: 0.24,
    metalness: 0.56,
  });
  waterMat.customProgramCacheKey = () => "steamcity-ocean-v2";
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uIslandRadius = waterUniforms.uIslandRadius;
    shader.uniforms.uShallowColor = waterUniforms.uShallowColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vWaterWorld;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vWaterWorld = (modelMatrix * vec4(position, 1.0)).xz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime;
        uniform float uIslandRadius;
        uniform vec3 uShallowColor;
        varying vec2 vWaterWorld;`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float distCenter = length(vWaterWorld);
        float coastalShelf = 1.0 - smoothstep(uIslandRadius * 0.65, uIslandRadius * 1.45, distCenter);
        float wA = sin(vWaterWorld.x * 0.92 + vWaterWorld.y * 0.68 + uTime * 1.05);
        float wB = cos(vWaterWorld.x * 0.58 - vWaterWorld.y * 1.04 - uTime * 0.78);
        float ripple = (wA + wB) * 0.5;
        diffuseColor.rgb = mix(diffuseColor.rgb, uShallowColor, coastalShelf * 0.34);
        diffuseColor.rgb += vec3(0.03, 0.055, 0.07) * max(0.0, ripple) * (0.35 + coastalShelf * 0.65);`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        {
          float rw = sin(vWaterWorld.x * 0.92 + vWaterWorld.y * 0.68 + uTime * 1.05);
          roughnessFactor = clamp(roughnessFactor - rw * 0.06, 0.12, 0.46);
        }`
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          float nw1 = cos(vWaterWorld.x * 1.15 + vWaterWorld.y * 0.75 + uTime * 1.15) * 0.032;
          float nw2 = sin(vWaterWorld.x * 0.72 - vWaterWorld.y * 1.22 - uTime * 0.88) * 0.032;
          normal = normalize(normal + vec3(nw1, 0.0, nw2));
        }`
      );
  };

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.14;
  waterMesh.receiveShadow = true;
  waterMesh.scale.set(600, 600, 1);
  scene.add(waterMesh);

  scene.fog = new THREE.FogExp2("#0d1b2e", 0.003);

  return {
    skyDome,
    hemiLight,
    dirLight,
    rimLight,
    waterMesh,
    waterUniforms,
    updateWater(timeSec) {
      waterUniforms.uTime.value = timeSec;
    },
  };
}

export function computeClimateState(bp, mode = "auto") {
  const temp = bp?.visual_paleta_temperatura ?? 0.5;
  let lum = bp?.dna_luminosidade ?? 0.5;
  if (mode === "night") lum = 0.14;
  else if (mode === "dusk") lum = 0.48;
  else if (mode === "day") lum = 0.88;

  const nightTop = new THREE.Color("#060b18");
  const nightHor = new THREE.Color().lerpColors(new THREE.Color("#0f2038"), new THREE.Color("#221230"), temp);

  const duskTop = new THREE.Color().lerpColors(new THREE.Color("#172554"), new THREE.Color("#3b1d4a"), temp);
  const duskHor = new THREE.Color().lerpColors(new THREE.Color("#38bdf8"), new THREE.Color("#f97316"), clamp(temp * 1.1, 0, 1));

  const dayTop = new THREE.Color().lerpColors(new THREE.Color("#1d4ed8"), new THREE.Color("#2563eb"), temp);
  const dayHor = new THREE.Color().lerpColors(new THREE.Color("#bae6fd"), new THREE.Color("#fde68a"), temp * 0.55);

  const topColor = new THREE.Color();
  const horizonColor = new THREE.Color();
  const sunColor = new THREE.Color();
  const waterColor = new THREE.Color();

  let elevAngle;
  let dirIntensity;
  let hemiIntensity;
  let windowEmissive;
  let accentEmissive;
  let exposure;
  let sunGlow;

  if (lum < 0.5) {
    const t = lum / 0.5;
    topColor.lerpColors(nightTop, duskTop, t);
    horizonColor.lerpColors(nightHor, duskHor, t);
    sunColor.lerpColors(new THREE.Color("#93c5fd"), new THREE.Color("#fdba74"), t);
    waterColor.lerpColors(new THREE.Color("#071526"), new THREE.Color("#132b47"), t);

    elevAngle = lerp(0.55, 0.32, t);
    dirIntensity = lerp(0.85, 1.85, t);
    hemiIntensity = lerp(0.65, 0.95, t);
    windowEmissive = lerp(1.55, 0.85, t);
    accentEmissive = lerp(1.65, 1.1, t);
    exposure = lerp(1.02, 1.08, t);
    sunGlow = lerp(0.35, 1.0, t);
  } else {
    const t = (lum - 0.5) / 0.5;
    topColor.lerpColors(duskTop, dayTop, t);
    horizonColor.lerpColors(duskHor, dayHor, t);
    sunColor.lerpColors(new THREE.Color("#fdba74"), new THREE.Color("#fffbeb"), t);
    waterColor.lerpColors(new THREE.Color("#132b47"), new THREE.Color("#0e4a6f"), t);

    elevAngle = lerp(0.32, 0.95, t);
    dirIntensity = lerp(1.85, 2.55, t);
    hemiIntensity = lerp(0.95, 1.25, t);
    windowEmissive = lerp(0.85, 0.16, t);
    accentEmissive = lerp(1.1, 0.42, t);
    exposure = lerp(1.08, 1.12, t);
    sunGlow = lerp(1.0, 0.72, t);
  }

  return {
    lum,
    temp,
    topColor,
    horizonColor,
    sunColor,
    waterColor,
    elevAngle,
    dirIntensity,
    hemiIntensity,
    windowEmissive,
    accentEmissive,
    exposure,
    sunGlow,
  };
}

export function applyEnvironment(scene, renderer, env, bp, radius, mode = "auto") {
  const state = computeClimateState(bp, mode);
  const r = Math.max(18, Number(radius || 35));

  const u = env.skyDome.material.uniforms;
  u.uTopColor.value.copy(state.topColor);
  u.uHorizonColor.value.copy(state.horizonColor);
  u.uBottomColor.value.copy(state.waterColor).multiplyScalar(0.5);
  u.uSunColor.value.copy(state.sunColor);
  u.uSunGlow.value = state.sunGlow;

  const azim = lerp(0.65, 1.15, state.temp);
  const dist = r * 2.4;
  const sunDir = new THREE.Vector3(
    Math.cos(state.elevAngle) * Math.cos(azim),
    Math.sin(state.elevAngle),
    Math.cos(state.elevAngle) * Math.sin(azim)
  ).normalize();
  u.uSunDir.value.copy(sunDir);

  env.dirLight.position.copy(sunDir).multiplyScalar(dist);
  env.dirLight.color.copy(state.sunColor);
  env.dirLight.intensity = state.dirIntensity;

  const dCam = r * 1.45;
  env.dirLight.shadow.camera.left = -dCam;
  env.dirLight.shadow.camera.right = dCam;
  env.dirLight.shadow.camera.top = dCam;
  env.dirLight.shadow.camera.bottom = -dCam;
  env.dirLight.shadow.camera.near = Math.max(5, dist * 0.15);
  env.dirLight.shadow.camera.far = dist * 3.2;
  env.dirLight.shadow.camera.updateProjectionMatrix();

  env.hemiLight.color.copy(state.horizonColor).lerp(new THREE.Color("#ffffff"), 0.35);
  env.hemiLight.groundColor.copy(state.waterColor);
  env.hemiLight.intensity = state.hemiIntensity;

  env.rimLight.color.copy(state.lum < 0.45 ? new THREE.Color("#38bdf8") : state.horizonColor);
  env.rimLight.intensity = state.lum < 0.45 ? 0.72 : 0.45;
  env.rimLight.position.set(-sunDir.x * dist * 0.8, dist * 0.55, -sunDir.z * dist * 0.8);

  env.waterMesh.material.color.copy(state.waterColor);
  if (env.waterUniforms) {
    env.waterUniforms.uIslandRadius.value = r;
    env.waterUniforms.uShallowColor.value
      .copy(state.waterColor)
      .lerp(new THREE.Color(state.lum < 0.45 ? "#0ea5e9" : "#22d3ee"), 0.36);
  }
  const waterSpan = Math.max(480, r * 14);
  env.waterMesh.scale.set(waterSpan, waterSpan, 1);
  env.skyDome.scale.setScalar(Math.max(420, r * 10));

  scene.background = state.horizonColor.clone();
  scene.fog.color.copy(state.horizonColor);
  scene.fog.density = clamp(0.085 / Math.max(26, r), 0.0008, 0.0032);

  renderer.toneMappingExposure = state.exposure;

  return state;
}

export function fitCameraToCity(camera, controls, radius, gridSize) {
  const r = Math.max(18, Number(radius || gridSize * 0.42 || 35));
  camera.far = Math.max(700, r * 18);
  camera.updateProjectionMatrix();

  controls.minDistance = Math.max(8, r * 0.25);
  controls.maxDistance = Math.max(180, r * 5.2);
  controls.target.set(0, Math.min(8, r * 0.12), 0);
  camera.position.set(r * 1.32, r * 1.02, r * 1.32);
  controls.update();
}