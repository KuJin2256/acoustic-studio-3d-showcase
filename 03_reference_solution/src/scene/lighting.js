import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * 构建 3 套影棚布光系统、环境反射与柔和阴影展台地面
 */
export function createLightingSystem(scene, renderer, lightingSpecs) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.72;

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.35);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 22;
  const d = 5.5;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;

  const fillLight = new THREE.DirectionalLight(0x88aaff, 0.9);
  const rimLight = new THREE.DirectionalLight(0x4bd4ff, 2.1);

  scene.add(ambientLight, hemiLight, keyLight, fillLight, rimLight);

  // 展台柔和阴影地面 + 精致环形声学底座标线
  const floorGeo = new THREE.CircleGeometry(14, 72);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x111620,
    roughness: 0.86,
    metalness: 0.08
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = -1.835;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // 极简精密底座刻环
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24
  });
  const plinthRing = new THREE.Mesh(new THREE.RingGeometry(1.75, 1.785, 72), ringMat);
  plinthRing.rotation.x = -Math.PI / 2;
  plinthRing.position.y = -1.83;
  scene.add(plinthRing);

  const specById = Object.fromEntries(lightingSpecs.map((l) => [l.id, l]));
  let currentLightingId = lightingSpecs[0].id;

  function applyLighting(lightingId) {
    const cfg = specById[lightingId];
    if (!cfg) return false;
    currentLightingId = lightingId;

    const bgColor = new THREE.Color(cfg.background);
    scene.background = bgColor;
    scene.fog = new THREE.Fog(bgColor, 11, 24);

    floorMat.color.set(cfg.floor_color);
    keyLight.color.set(cfg.key.color);
    keyLight.intensity = cfg.key.intensity;
    keyLight.position.set(...cfg.key.position);

    fillLight.color.set(cfg.fill.color);
    fillLight.intensity = cfg.fill.intensity;
    fillLight.position.set(...cfg.fill.position);

    rimLight.color.set(cfg.rim.color);
    rimLight.intensity = cfg.rim.intensity;
    rimLight.position.set(...cfg.rim.position);

    ambientLight.color.set(cfg.ambient.color);
    ambientLight.intensity = cfg.ambient.intensity;

    renderer.toneMappingExposure = cfg.exposure;

    const isLightBg = lightingId === 'soft_daylight';
    scene.environmentIntensity = isLightBg ? 0.92 : 0.72;
    ringMat.color.set(isLightBg ? 0x0284c7 : 0x38bdf8);
    ringMat.opacity = isLightBg ? 0.28 : 0.22;
    document.body.setAttribute('data-theme', isLightBg ? 'light' : 'dark');
    return true;
  }

  applyLighting(currentLightingId);

  return {
    applyLighting,
    getLightingId: () => currentLightingId,
    dispose: () => {
      pmrem.dispose();
      envTex.dispose();
    }
  };
}
