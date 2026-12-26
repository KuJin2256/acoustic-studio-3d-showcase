import * as THREE from 'three';
import {
  createCabinetMaterialLibrary,
  createKevlarTextures,
  createTweeterTextures,
  createGrillePerforationTextures,
  createCrossoverPcbTexture,
  createBackplateLabelTexture
} from './materials.js';

/**
 * 创建圆角矩形 2D Shape（供 ExtrudeGeometry 挤出工业圆角箱体与边框）
 */
function createRoundedRectShape(width, height, radius) {
  const s = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

/**
 * 纯几何计算辅助（亦供 Node 端定量检验导入验证）
 */
export function computePartPosition(partSpec, explodeFactor) {
  const t = Math.max(0, Math.min(1, Number(explodeFactor) || 0));
  return [
    partSpec.base_position[0] + partSpec.explode_offset[0] * t,
    partSpec.base_position[1] + partSpec.explode_offset[1] * t,
    partSpec.base_position[2] + partSpec.explode_offset[2] * t
  ];
}

/**
 * 构建 6 大程序化可拆解监听音箱部件
 */
export function buildSpeakerModel(specs) {
  const root = new THREE.Group();
  root.name = 'AT-M6-Root';

  const cabinetMaterials = createCabinetMaterialLibrary(specs.materials);
  const kevlarTex = createKevlarTextures();
  const tweeterTex = createTweeterTextures();
  const grilleTex = createGrillePerforationTextures();
  const pcbTex = createCrossoverPcbTexture();
  const backplateLabelTex = createBackplateLabelTexture();

  // 共用精密辅助材质
  const baffleMat = new THREE.MeshStandardMaterial({
    color: 0x14171d,
    roughness: 0.58,
    metalness: 0.18
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1b2029,
    roughness: 0.36,
    metalness: 0.84
  });
  const brushedAlumMat = new THREE.MeshStandardMaterial({
    color: 0xbac4d1,
    roughness: 0.28,
    metalness: 0.88
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xc97b3b,
    roughness: 0.28,
    metalness: 0.92
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe3b84f,
    roughness: 0.24,
    metalness: 0.94
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x121418,
    roughness: 0.82,
    metalness: 0.05
  });
  const cavityMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d12,
    roughness: 0.92,
    metalness: 0.05
  });

  const cabinetShellMeshes = [];
  const partsMap = {};

  function createPartContainer(partSpec) {
    const g = new THREE.Group();
    g.name = partSpec.id;
    g.userData = { partSpec };
    g.position.set(...partSpec.base_position);
    root.add(g);
    partsMap[partSpec.id] = g;
    return g;
  }

  const specById = Object.fromEntries(specs.parts.map((p) => [p.id, p]));

  // =========================================================================
  // 1. CABINET（圆角倒角主箱体 + 声学前障板 + 前置条形倒相管 + 减震脚垫）
  // =========================================================================
  const cabinetGroup = createPartContainer(specById.cabinet);
  const activeCabinetMat = cabinetMaterials[specs.materials[0].id];

  // 主箱体一体无缝中空圆角挤出外壳（宽 2.24, 高 3.48, 深 2.64；顶/侧/底浑然一体零接缝，内部真实中空）
  const bodyShape = createRoundedRectShape(2.14, 3.38, 0.22);
  const bodyInnerHole = createRoundedRectShape(1.94, 3.18, 0.14);
  bodyShape.holes.push(bodyInnerHole);
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 2.52,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 5,
    curveSegments: 16
  });
  bodyGeo.center();
  const bodyMesh = new THREE.Mesh(bodyGeo, activeCabinetMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  cabinetGroup.add(bodyMesh);
  cabinetShellMeshes.push(bodyMesh);

  // 箱体内部后壁暗腔封底（位于 z=-1.26，爆炸拆解后置功放背板时可见规整内腔，且不阻挡前方喇叭凹腔）
  const rearInnerSeal = new THREE.Mesh(new THREE.BoxGeometry(1.96, 3.20, 0.08), cavityMat);
  rearInnerSeal.position.set(0, 0, -1.24);
  cabinetGroup.add(rearInnerSeal);

  // 腔体内部吸音隔板（位于 z=1.06，安全在凯夫拉锥盆 z=1.14 后方）
  const innerCavityBack = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 3.18), cavityMat);
  innerCavityBack.position.set(0, 0, 1.06);
  cabinetGroup.add(innerCavityBack);

  // 前障板哑光防衍射声学面板（真实挖空高音 0.41 与低音 0.71 圆孔，绝不遮挡内凹振膜）
  const baffleShape = createRoundedRectShape(1.98, 3.22, 0.16);
  const tweeterCutout = new THREE.Path();
  tweeterCutout.absarc(0, 0.96, 0.41, 0, Math.PI * 2, true);
  baffleShape.holes.push(tweeterCutout);
  const wooferCutout = new THREE.Path();
  wooferCutout.absarc(0, -0.32, 0.71, 0, Math.PI * 2, true);
  baffleShape.holes.push(wooferCutout);

  const baffleGeo = new THREE.ExtrudeGeometry(baffleShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 3,
    curveSegments: 32
  });
  baffleGeo.center();
  const baffleMesh = new THREE.Mesh(baffleGeo, baffleMat);
  baffleMesh.position.set(0, 0, 1.30);
  baffleMesh.castShadow = true;
  baffleMesh.receiveShadow = true;
  cabinetGroup.add(baffleMesh);

  // 前置底部低湍流条形倒相管端口（带亮银倒角环）
  const portOuter = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, 0.22, 0.06),
    darkMetalMat
  );
  portOuter.position.set(0, -1.33, 1.325);
  cabinetGroup.add(portOuter);

  const portInner = new THREE.Mesh(
    new THREE.BoxGeometry(1.26, 0.13, 0.08),
    cavityMat
  );
  portInner.position.set(0, -1.33, 1.332);
  cabinetGroup.add(portInner);

  // 底部 4 个隔离减震脚垫（硅胶 + CNC 金属装饰环）
  const footOffsets = [
    [-0.78, -1.78, 0.88],
    [0.78, -1.78, 0.88],
    [-0.78, -1.78, -0.88],
    [0.78, -1.78, -0.88]
  ];
  for (const [fx, fy, fz] of footOffsets) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.09, 24), rubberMat);
    pad.position.set(fx, fy, fz);
    pad.castShadow = true;
    pad.receiveShadow = true;
    cabinetGroup.add(pad);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.025, 24), brushedAlumMat);
    ring.position.set(fx, fy + 0.04, fz);
    cabinetGroup.add(ring);
  }

  // 右侧声学检修透视窗（CNC 阳极铝压条框 + 四角六角螺丝 + 烟灰反光亚克力盖板）
  const sideFrameOuter = createRoundedRectShape(1.36, 1.50, 0.07);
  const sideFrameHole = createRoundedRectShape(1.22, 1.36, 0.04);
  sideFrameOuter.holes.push(sideFrameHole);
  const sideFrameGeo = new THREE.ExtrudeGeometry(sideFrameOuter, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2
  });
  sideFrameGeo.center();
  sideFrameGeo.rotateY(Math.PI / 2);
  const sideFrameMesh = new THREE.Mesh(sideFrameGeo, brushedAlumMat);
  sideFrameMesh.position.set(1.12, -0.05, -0.15);
  cabinetGroup.add(sideFrameMesh);

  const sideGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x151d28,
    roughness: 0.14,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.84
  });
  const sideSlot = new THREE.Mesh(new THREE.BoxGeometry(0.018, 1.36, 1.22), sideGlassMat);
  sideSlot.position.set(1.115, -0.05, -0.15);
  cabinetGroup.add(sideSlot);

  const sideScrewCoords = [
    [-0.64, 0.58],
    [0.64, 0.58],
    [-0.64, -0.58],
    [0.64, -0.58]
  ];
  for (const [sy, sz] of sideScrewCoords) {
    const sScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 6), darkMetalMat);
    sScrew.rotation.z = Math.PI / 2;
    sScrew.position.set(1.138, -0.05 + sy, -0.15 + sz);
    cabinetGroup.add(sScrew);
  }

  // 品牌细金属徽标条（面板底部倒相孔下方）
  const logoBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.02), brushedAlumMat);
  logoBar.position.set(0, -1.53, 1.36);
  cabinetGroup.add(logoBar);

  // =========================================================================
  // 2. GRILLE（磁吸微孔金属防尘网罩 + 四角钕铁硼磁柱）
  // =========================================================================
  const grilleGroup = createPartContainer(specById.grille);

  // 镂空外框（使用 Shape + Hole）
  const grilleOuter = createRoundedRectShape(1.94, 2.86, 0.14);
  const grilleHole = createRoundedRectShape(1.76, 2.68, 0.10);
  grilleOuter.holes.push(grilleHole);
  const grilleFrameGeo = new THREE.ExtrudeGeometry(grilleOuter, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2
  });
  grilleFrameGeo.center();
  const grilleFrame = new THREE.Mesh(grilleFrameGeo, darkMetalMat);
  grilleFrame.castShadow = true;
  grilleGroup.add(grilleFrame);

  // 微孔透声网面（极高声学通透度，组装态即可直视内部凯夫拉编织与丝膜球顶）
  const grilleMeshMat = new THREE.MeshStandardMaterial({
    color: 0x262e3d,
    roughness: 0.44,
    metalness: 0.78,
    alphaMap: grilleTex.alphaMap,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const grilleScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 2.70), grilleMeshMat);
  grilleScreen.position.set(0, 0, 0.025);
  grilleGroup.add(grilleScreen);

  // 四角隐藏磁吸定位柱
  const pinCoords = [
    [-0.86, 1.30],
    [0.86, 1.30],
    [-0.86, -1.30],
    [0.86, -1.30]
  ];
  for (const [px, py] of pinCoords) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 16), brushedAlumMat);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(px, py, -0.04);
    grilleGroup.add(pin);
  }

  // =========================================================================
  // 3. TWEETER（28mm 丝膜球顶高音 + 旋转车削 CNC 铝制导波盘 + 4 颗螺钉）
  // =========================================================================
  const tweeterGroup = createPartContainer(specById.tweeter);

  // 浅指数声学导波盘（LatheGeometry 围绕 Y 轴生成后旋转面向 +Z）
  const wgPoints = [
    new THREE.Vector2(0.18, -0.06),
    new THREE.Vector2(0.24, -0.04),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.41, 0.032),
    new THREE.Vector2(0.46, 0.038),
    new THREE.Vector2(0.47, 0.0),
    new THREE.Vector2(0.44, -0.06)
  ];
  const wgGeo = new THREE.LatheGeometry(wgPoints, 48);
  wgGeo.rotateX(Math.PI / 2);
  const wgMat = new THREE.MeshPhysicalMaterial({
    map: tweeterTex.waveguideMap,
    bumpMap: tweeterTex.waveguideBump,
    bumpScale: 0.012,
    roughness: 0.24,
    metalness: 0.88,
    clearcoat: 0.18,
    side: THREE.DoubleSide
  });
  const wgMesh = new THREE.Mesh(wgGeo, wgMat);
  wgMesh.castShadow = true;
  wgMesh.receiveShadow = true;
  tweeterGroup.add(wgMesh);

  // 28mm 阻尼丝膜球顶（带清晰细织物凹凸与缎面涂胶光泽）
  const silkMat = new THREE.MeshPhysicalMaterial({
    map: tweeterTex.silkMap,
    bumpMap: tweeterTex.silkBump,
    bumpScale: 0.018,
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.12,
    clearcoat: 0.62,
    clearcoatRoughness: 0.22,
    sheen: 0.85,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(0x94a3b8)
  });
  const domeGeo = new THREE.SphereGeometry(0.185, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.54);
  domeGeo.rotateX(Math.PI / 2);
  const domeMesh = new THREE.Mesh(domeGeo, silkMat);
  domeMesh.position.set(0, 0, -0.015);
  tweeterGroup.add(domeMesh);

  // 球顶阻尼涂胶外环 + 金属防撞相位环 + 背后微型钕磁体
  const domeSurround = new THREE.Mesh(new THREE.TorusGeometry(0.186, 0.018, 14, 40), copperMat);
  domeSurround.position.set(0, 0, 0.002);
  tweeterGroup.add(domeSurround);

  const guardRing = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.012, 12, 40), brushedAlumMat);
  guardRing.position.set(0, 0, 0.016);
  tweeterGroup.add(guardRing);

  const tweeterMagnet = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.24, 32), darkMetalMat);
  tweeterMagnet.rotation.x = Math.PI / 2;
  tweeterMagnet.position.set(0, 0, -0.18);
  tweeterGroup.add(tweeterMagnet);

  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 6), darkMetalMat);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(Math.cos(ang) * 0.39, Math.sin(ang) * 0.39, 0.036);
    tweeterGroup.add(screw);
  }

  // =========================================================================
  // 4. WOOFER（6.5" 凯夫拉编织锥盆 + 橡胶折环 + 铝压铸盆架 + 背后磁钢）
  // =========================================================================
  const wooferGroup = createPartContainer(specById.woofer);

  // 铝合金压铸外盆架圈
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 18, 60), darkMetalMat);
  rimRing.position.set(0, 0, 0.02);
  rimRing.castShadow = true;
  wooferGroup.add(rimRing);

  // 亮银精密车削装饰细圈
  const trimRing = new THREE.Mesh(new THREE.TorusGeometry(0.81, 0.016, 12, 60), brushedAlumMat);
  trimRing.position.set(0, 0, 0.045);
  wooferGroup.add(trimRing);

  // 长冲程丁基橡胶折环悬边
  const surround = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.062, 18, 60), rubberMat);
  surround.scale.set(1, 1, 0.72);
  surround.position.set(0, 0, 0.015);
  wooferGroup.add(surround);

  // 凯夫拉编织低音锥盆（LatheGeometry 真实内凹指数曲面）
  const conePts = [
    new THREE.Vector2(0.18, -0.22),
    new THREE.Vector2(0.32, -0.16),
    new THREE.Vector2(0.48, -0.08),
    new THREE.Vector2(0.64, 0.01)
  ];
  const coneGeo = new THREE.LatheGeometry(conePts, 56);
  coneGeo.rotateX(Math.PI / 2);
  const kevlarMat = new THREE.MeshPhysicalMaterial({
    map: kevlarTex.map,
    bumpMap: kevlarTex.bumpMap,
    bumpScale: 0.042,
    roughness: 0.38,
    metalness: 0.16,
    clearcoat: 0.28,
    clearcoatRoughness: 0.32,
    side: THREE.DoubleSide
  });
  const coneMesh = new THREE.Mesh(coneGeo, kevlarMat);
  coneMesh.castShadow = true;
  coneMesh.receiveShadow = true;
  wooferGroup.add(coneMesh);

  // 中心哑光碳纤防尘帽（相控子弹头造型）
  const capMat = new THREE.MeshPhysicalMaterial({
    color: 0x151820,
    roughness: 0.36,
    metalness: 0.18,
    clearcoat: 0.42
  });
  const capGeo = new THREE.SphereGeometry(0.19, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  capGeo.rotateX(Math.PI / 2);
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.set(0, 0, -0.22);
  wooferGroup.add(capMesh);

  // 背后盆架支撑臂 + 铁氧体大磁钢（拆解时侧面立体观感极佳）
  const magnetMain = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.28, 36), darkMetalMat);
  magnetMain.rotation.x = Math.PI / 2;
  magnetMain.position.set(0, 0, -0.52);
  wooferGroup.add(magnetMain);

  const magnetPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.05, 36), brushedAlumMat);
  magnetPlate.rotation.x = Math.PI / 2;
  magnetPlate.position.set(0, 0, -0.37);
  wooferGroup.add(magnetPlate);

  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.025, 6), brushedAlumMat);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(Math.cos(ang) * 0.76, Math.sin(ang) * 0.76, 0.065);
    wooferGroup.add(screw);

    // 背后盆架支撑肋条
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.46), darkMetalMat);
    strut.position.set(Math.cos(ang) * 0.52, Math.sin(ang) * 0.52, -0.22);
    strut.lookAt(Math.cos(ang) * 0.34, Math.sin(ang) * 0.34, -0.45);
    wooferGroup.add(strut);
  }

  // =========================================================================
  // 5. CROSSOVER_PCB（内部双层分频器电路板 + 薄膜电容 + 空心电感 + 水泥电阻）
  // =========================================================================
  const pcbGroup = createPartContainer(specById.crossover_pcb);

  const pcbMat = new THREE.MeshStandardMaterial({
    map: pcbTex,
    roughness: 0.46,
    metalness: 0.22
  });
  const pcbBoard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.32, 1.18), pcbMat);
  pcbBoard.castShadow = true;
  pcbBoard.receiveShadow = true;
  pcbGroup.add(pcbBoard);

  // 3 颗聚丙烯音频薄膜电容（鲜红 + 金黄发烧级配色）
  const capMatRed = new THREE.MeshPhysicalMaterial({
    color: 0xd93829,
    roughness: 0.26,
    metalness: 0.08,
    clearcoat: 0.5
  });
  const capMatYellow = new THREE.MeshPhysicalMaterial({
    color: 0xe6a817,
    roughness: 0.30,
    metalness: 0.06,
    clearcoat: 0.45
  });
  const capDefs = [
    { pos: [0.15, 0.34, -0.24], r: 0.10, h: 0.34, mat: capMatRed },
    { pos: [0.15, 0.34, 0.04], r: 0.085, h: 0.28, mat: capMatRed },
    { pos: [0.14, 0.02, -0.28], r: 0.095, h: 0.32, mat: capMatYellow }
  ];
  for (const c of capDefs) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(c.r, c.r, c.h, 24), c.mat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(...c.pos);
    cap.castShadow = true;
    pcbGroup.add(cap);
  }

  // 2 组无氧铜空心电感线圈
  const coilPos = [
    [0.14, -0.34, 0.24],
    [0.14, 0.24, 0.34]
  ];
  for (const [cx, cy, cz] of coilPos) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.065, 16, 32), copperMat);
    coil.rotation.y = Math.PI / 2;
    coil.position.set(cx, cy, cz);
    coil.castShadow = true;
    pcbGroup.add(coil);

    const bobbin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 20), darkMetalMat);
    bobbin.rotation.z = Math.PI / 2;
    bobbin.position.set(cx, cy, cz);
    pcbGroup.add(bobbin);
  }

  // 2 颗白色无感水泥功率电阻
  const cementMat = new THREE.MeshStandardMaterial({
    color: 0xe8e6df,
    roughness: 0.85,
    metalness: 0.02
  });
  for (let i = 0; i < 2; i++) {
    const res = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.34), cementMat);
    res.position.set(0.11, -0.36 + i * 0.22, -0.24);
    pcbGroup.add(res);
  }

  // 镀金接线柱
  for (let i = 0; i < 4; i++) {
    const term = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.12, 16), goldMat);
    term.rotation.z = Math.PI / 2;
    term.position.set(0.09, -0.52 + i * 0.14, 0.46);
    pcbGroup.add(term);
  }

  // =========================================================================
  // 6. AMP_BACKPLATE（后置 CNC 散热鳍片功放背板 + XLR/TRS + 旋钮 + LED）
  // =========================================================================
  const ampGroup = createPartContainer(specById.amp_backplate);

  // CNC 阳极黑铝合金主背板
  const plateShape = createRoundedRectShape(1.88, 3.06, 0.12);
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2
  });
  plateGeo.center();
  const plateMesh = new THREE.Mesh(plateGeo, darkMetalMat);
  plateMesh.castShadow = true;
  plateMesh.receiveShadow = true;
  ampGroup.add(plateMesh);

  // 11 片立体 CNC 垂直散热鳍片（上半部散热区）
  for (let i = 0; i < 11; i++) {
    const x = -0.75 + i * 0.15;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.036, 1.18, 0.22), darkMetalMat);
    fin.position.set(x, 0.72, -0.14);
    fin.castShadow = true;
    ampGroup.add(fin);
  }

  // 激光丝印参数铭牌区（中段）
  const labelPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.56, 0.76),
    new THREE.MeshStandardMaterial({ map: backplateLabelTex, roughness: 0.55, metalness: 0.2 })
  );
  labelPlate.rotation.y = Math.PI;
  labelPlate.position.set(0, -0.22, -0.062);
  ampGroup.add(labelPlate);

  // 专业 XLR 平衡母座（左下）
  const xlrHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.10, 24), brushedAlumMat);
  xlrHousing.rotation.x = Math.PI / 2;
  xlrHousing.position.set(-0.48, -0.92, -0.08);
  ampGroup.add(xlrHousing);

  const xlrCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 20), cavityMat);
  xlrCore.rotation.x = Math.PI / 2;
  xlrCore.position.set(-0.48, -0.92, -0.09);
  ampGroup.add(xlrCore);

  // 6.35mm TRS 镀金平衡口
  const trsRing = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.10, 20), goldMat);
  trsRing.rotation.x = Math.PI / 2;
  trsRing.position.set(-0.08, -0.92, -0.08);
  ampGroup.add(trsRing);

  const trsHole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 16), cavityMat);
  trsHole.rotation.x = Math.PI / 2;
  trsHole.position.set(-0.08, -0.92, -0.09);
  ampGroup.add(trsHole);

  // 金属滚花输入增益旋钮（右下）
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.16, 28), brushedAlumMat);
  knob.rotation.x = Math.PI / 2;
  knob.position.set(0.46, -0.92, -0.11);
  ampGroup.add(knob);

  const knobDot = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.08, 0.02), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  knobDot.position.set(0.46, -0.84, -0.195);
  ampGroup.add(knobDot);

  // 翘板电源开关 + 青蓝色状态 LED
  const powerSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.12), rubberMat);
  powerSwitch.position.set(-0.48, -1.28, -0.09);
  ampGroup.add(powerSwitch);

  const acSocket = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.10), cavityMat);
  acSocket.position.set(0.34, -1.28, -0.08);
  ampGroup.add(acSocket);

  const ledGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  ledGlow.position.set(-0.16, -1.28, -0.08);
  ampGroup.add(ledGlow);

  // 内部功放铝屏蔽盒（爆炸拆开时从背面看结构饱满）
  const ampInnerBox = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.24, 0.24), brushedAlumMat);
  ampInnerBox.position.set(0, 0.05, 0.15);
  ampGroup.add(ampInnerBox);

  // =========================================================================
  // 对外控制方法
  // =========================================================================
  let currentExplode = 0;
  let currentMaterialId = specs.materials[0].id;

  function applyExplode(factor) {
    currentExplode = Math.max(0, Math.min(1, Number(factor) || 0));
    for (const partSpec of specs.parts) {
      const pos = computePartPosition(partSpec, currentExplode);
      partsMap[partSpec.id].position.set(pos[0], pos[1], pos[2]);
    }
    root.updateMatrixWorld(true);
    return currentExplode;
  }

  function applyMaterial(materialId) {
    const mat = cabinetMaterials[materialId];
    if (!mat) return false;
    currentMaterialId = materialId;
    for (const mesh of cabinetShellMeshes) {
      mesh.material = mat;
    }
    return true;
  }

  function getPartWorldPositions() {
    root.updateMatrixWorld(true);
    const out = {};
    const v = new THREE.Vector3();
    for (const partSpec of specs.parts) {
      partsMap[partSpec.id].getWorldPosition(v);
      out[partSpec.id] = [
        Number(v.x.toFixed(6)),
        Number(v.y.toFixed(6)),
        Number(v.z.toFixed(6))
      ];
    }
    return out;
  }

  function getHotspotWorldPosition(hotspotSpec) {
    const targetGroup = partsMap[hotspotSpec.part_id];
    if (!targetGroup) return new THREE.Vector3();
    const localVec = new THREE.Vector3(...hotspotSpec.anchor_local);
    targetGroup.updateMatrixWorld(true);
    return localVec.applyMatrix4(targetGroup.matrixWorld);
  }

  return {
    root,
    partsMap,
    applyExplode,
    applyMaterial,
    getExplode: () => currentExplode,
    getMaterialId: () => currentMaterialId,
    getPartWorldPositions,
    getHotspotWorldPosition
  };
}
