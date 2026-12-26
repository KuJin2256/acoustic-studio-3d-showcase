import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * 阻尼轨道相机控制器 + 平滑热点插值聚焦与复位
 */
export function createCameraRig(camera, domElement, defaultCameraSpec) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.78;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.65;
  controls.minDistance = 1.1;
  controls.maxDistance = 11.5;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minPolarAngle = 0.18;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 1.1;

  const defaultPos = new THREE.Vector3(...defaultCameraSpec.position);
  const defaultTarget = new THREE.Vector3(...defaultCameraSpec.target);

  camera.position.copy(defaultPos);
  controls.target.copy(defaultTarget);
  controls.update();

  let tween = null;

  // 用户手动拖拽时主动让位，取消正在进行的自动聚焦过渡
  controls.addEventListener('start', () => {
    tween = null;
  });

  function transitionTo(targetPosArr, targetLookArr, durationMs = 680, instant = false) {
    const endPos = new THREE.Vector3(...targetPosArr);
    const endTarget = new THREE.Vector3(...targetLookArr);

    if (instant || durationMs <= 0) {
      tween = null;
      camera.position.copy(endPos);
      controls.target.copy(endTarget);
      controls.update();
      return;
    }

    tween = {
      startTime: performance.now(),
      duration: durationMs,
      startPos: camera.position.clone(),
      startTarget: controls.target.clone(),
      endPos,
      endTarget
    };
  }

  function resetCamera(instant = false) {
    transitionTo(defaultCameraSpec.position, defaultCameraSpec.target, 650, instant);
  }

  function setAutoRotate(enabled) {
    controls.autoRotate = Boolean(enabled);
    return controls.autoRotate;
  }

  function update(nowMs) {
    if (tween) {
      const elapsed = nowMs - tween.startTime;
      const rawT = Math.min(1, Math.max(0, elapsed / tween.duration));
      const eased = easeInOutCubic(rawT);
      camera.position.lerpVectors(tween.startPos, tween.endPos, eased);
      controls.target.lerpVectors(tween.startTarget, tween.endTarget, eased);
      if (rawT >= 1) {
        tween = null;
      }
    }
    controls.update();
  }

  function projectToScreen(worldVec, width, height) {
    const projected = worldVec.clone().project(camera);
    const inFront = projected.z >= -1 && projected.z <= 1;
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;
    const visible = inFront && x >= 16 && x <= width - 16 && y >= 16 && y <= height - 16;
    return { x, y, visible };
  }

  function getCameraSnapshot() {
    return {
      position: [
        Number(camera.position.x.toFixed(4)),
        Number(camera.position.y.toFixed(4)),
        Number(camera.position.z.toFixed(4))
      ],
      target: [
        Number(controls.target.x.toFixed(4)),
        Number(controls.target.y.toFixed(4)),
        Number(controls.target.z.toFixed(4))
      ]
    };
  }

  return {
    controls,
    transitionTo,
    resetCamera,
    setAutoRotate,
    getAutoRotate: () => controls.autoRotate,
    update,
    projectToScreen,
    getCameraSnapshot
  };
}
