import * as THREE from 'three';
import specs from '@specs';
import './styles.css';
import { buildSpeakerModel } from './scene/speaker_model.js';
import { createLightingSystem } from './scene/lighting.js';
import { createCameraRig } from './scene/camera_rig.js';
import { createShowcaseUI } from './ui/panel.js';

const container = document.getElementById('canvas-container');

// 1. 初始化场景、相机与 WebGL 渲染器
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  specs.default_camera.fov,
  window.innerWidth / window.innerHeight,
  0.1,
  60
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// 2. 构建核心模块
const lighting = createLightingSystem(scene, renderer, specs.lightings);
const speaker = buildSpeakerModel(specs);
scene.add(speaker.root);

const cameraRig = createCameraRig(camera, renderer.domElement, specs.default_camera);

// 3. 交互状态管理
const hotspotById = Object.fromEntries(specs.hotspots.map((h) => [h.id, h]));
let targetExplode = 0;
let explodeAnim = null;
let activeHotspotId = null;

function setExplode(factor, instant = false) {
  const clamped = Math.max(0, Math.min(1, Number(factor) || 0));
  targetExplode = clamped;
  if (instant) {
    explodeAnim = null;
    speaker.applyExplode(clamped);
    ui.syncExplode(clamped);
    return clamped;
  }
  explodeAnim = {
    startTime: performance.now(),
    duration: 520,
    from: speaker.getExplode(),
    to: clamped
  };
  return clamped;
}

function setMaterial(materialId) {
  const ok = speaker.applyMaterial(materialId);
  if (ok) ui.syncMaterial(materialId);
  return ok;
}

function setLighting(lightingId) {
  const ok = lighting.applyLighting(lightingId);
  if (ok) ui.syncLighting(lightingId);
  return ok;
}

function focusHotspot(hotspotId, instant = false) {
  const hs = hotspotById[hotspotId];
  if (!hs) return false;
  activeHotspotId = hotspotId;
  cameraRig.setAutoRotate(false);
  ui.syncAutoRotate(false);
  ui.syncHotspot(hs);

  // 如果当前爆炸程度低于推荐值，自动拉开到便于观察该部件的爆炸度
  if (typeof hs.recommended_explode === 'number' && speaker.getExplode() < hs.recommended_explode) {
    setExplode(hs.recommended_explode, instant);
  }
  cameraRig.transitionTo(hs.camera_position, hs.camera_target, 700, instant);
  return true;
}

function clearHotspot() {
  activeHotspotId = null;
  ui.syncHotspot(null);
}

function resetCamera(instant = false) {
  clearHotspot();
  cameraRig.resetCamera(instant);
}

const ui = createShowcaseUI(specs, {
  onExplodeChange: (val) => setExplode(val, true),
  onExplodeTarget: (val) => setExplode(val, false),
  onMaterialSelect: (id) => setMaterial(id),
  onLightingSelect: (id) => setLighting(id),
  onHotspotSelect: (id) => focusHotspot(id, false),
  onCloseHotspot: () => clearHotspot(),
  onResetView: () => resetCamera(false),
  onToggleAutoRotate: () => {
    const next = cameraRig.setAutoRotate(!cameraRig.getAutoRotate());
    ui.syncAutoRotate(next);
  }
});

// 初始化默认 UI 高亮
ui.syncExplode(0);
ui.syncMaterial(speaker.getMaterialId());
ui.syncLighting(lighting.getLightingId());
ui.syncHotspot(null);
ui.syncAutoRotate(false);

// 4. 自适应视口大小
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener('resize', handleResize);

// 5. 渲染循环与 FPS 统计
let frameCount = 0;
let fpsWindowStart = performance.now();
let currentFps = 60;

function updateHotspotOverlays() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const projected = specs.hotspots.map((hs) => {
    const worldPos = speaker.getHotspotWorldPosition(hs);
    const p = cameraRig.projectToScreen(worldPos, w, h);
    return { id: hs.id, x: p.x, y: p.y, visible: p.visible };
  });
  ui.updateHotspotPinPositions(projected);
}

function renderOnce(nowMs = performance.now()) {
  if (explodeAnim) {
    const elapsed = nowMs - explodeAnim.startTime;
    const rawT = Math.min(1, Math.max(0, elapsed / explodeAnim.duration));
    const eased = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
    const v = explodeAnim.from + (explodeAnim.to - explodeAnim.from) * eased;
    speaker.applyExplode(v);
    ui.syncExplode(v);
    if (rawT >= 1) {
      speaker.applyExplode(explodeAnim.to);
      ui.syncExplode(explodeAnim.to);
      explodeAnim = null;
    }
  }

  cameraRig.update(nowMs);
  renderer.render(scene, camera);
  updateHotspotOverlays();
}

function animate(nowMs) {
  requestAnimationFrame(animate);
  renderOnce(nowMs);

  frameCount++;
  if (nowMs - fpsWindowStart >= 500) {
    currentFps = Math.round((frameCount * 1000) / (nowMs - fpsWindowStart));
    frameCount = 0;
    fpsWindowStart = nowMs;
  }
}

// 立即渲染首帧保证就绪
renderOnce(performance.now());
requestAnimationFrame(animate);

// 6. 暴露只读状态采样与确定性验证控制句柄（REQ-10）
function getState() {
  const partPositions = speaker.getPartWorldPositions();
  const cab = partPositions.cabinet;
  const partDistances = {};
  for (const [id, pos] of Object.entries(partPositions)) {
    const dx = pos[0] - cab[0];
    const dy = pos[1] - cab[1];
    const dz = pos[2] - cab[2];
    partDistances[id] = Number(Math.hypot(dx, dy, dz).toFixed(6));
  }
  return {
    ready: true,
    productId: specs.product.id,
    explode: Number(speaker.getExplode().toFixed(6)),
    targetExplode: Number(targetExplode.toFixed(6)),
    materialId: speaker.getMaterialId(),
    lightingId: lighting.getLightingId(),
    activeHotspotId,
    autoRotate: cameraRig.getAutoRotate(),
    fps: currentFps,
    canvasSize: {
      width: renderer.domElement.width,
      height: renderer.domElement.height
    },
    camera: cameraRig.getCameraSnapshot(),
    parts: partPositions,
    partDistancesFromCabinet: partDistances
  };
}

window.__PRODUCT_3D__ = Object.freeze({
  getState,
  setExplode: (val, instant = true) => {
    const res = setExplode(val, instant);
    renderOnce(performance.now());
    return res;
  },
  setMaterial: (id) => {
    const res = setMaterial(id);
    renderOnce(performance.now());
    return res;
  },
  setLighting: (id) => {
    const res = setLighting(id);
    renderOnce(performance.now());
    return res;
  },
  focusHotspot: (id, instant = true) => {
    const res = focusHotspot(id, instant);
    renderOnce(performance.now());
    return res;
  },
  clearHotspot: () => {
    clearHotspot();
    renderOnce(performance.now());
  },
  resetCamera: (instant = true) => {
    resetCamera(instant);
    renderOnce(performance.now());
  },
  setAutoRotate: (enabled) => {
    const res = cameraRig.setAutoRotate(enabled);
    ui.syncAutoRotate(res);
    return res;
  },
  renderNow: () => renderOnce(performance.now())
});
