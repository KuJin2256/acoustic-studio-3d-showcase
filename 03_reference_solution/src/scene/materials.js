import * as THREE from 'three';

/**
 * 确定性伪随机生成器（Mulberry32），确保程序化纹理在任何环境下渲染一致
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function configureTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 程序化北美胡桃木纹（严格 2π 整数周期数学无缝平铺 + 实木导管质感）
 */
function createWalnutTextures() {
  const w = 512;
  const h = 512;
  const colorCanvas = makeCanvas(w, h);
  const bumpCanvas = makeCanvas(w, h);
  const cctx = colorCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');
  const rng = mulberry32(128091);

  const imgColor = cctx.createImageData(w, h);
  const imgBump = bctx.createImageData(w, h);
  const TAU = Math.PI * 2.0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;

      // 所有周期项严格为 TAU * 整数，保证 u=0/1 与 v=0/1 处数值与斜率 100% 无缝衔接
      const warp =
        Math.sin(v * TAU * 1.0 + Math.sin(u * TAU * 1.0) * 0.65) * 0.045 +
        Math.sin(v * TAU * 2.0 - u * TAU * 1.0 + 1.1) * 0.016;
      const coord = u + warp;

      const cathedral = Math.sin(coord * TAU * 5.0) * 0.5 + 0.5;
      const fineRing = Math.sin(coord * TAU * 13.0 + Math.sin(v * TAU * 1.0) * 0.4) * 0.5 + 0.5;
      const microFiber = Math.sin(coord * TAU * 54.0 + v * TAU * 2.0) * 0.055;
      const macroShade = Math.sin(u * TAU * 1.0 + 0.4) * 0.08 + Math.sin(v * TAU * 1.0 - 0.5) * 0.04;
      const pore = rng() > 0.986 ? -0.13 : (rng() - 0.5) * 0.025;

      const tone = Math.max(
        0,
        Math.min(1, 0.18 + cathedral * 0.44 + fineRing * 0.24 + microFiber + macroShade + pore)
      );

      // 沉稳高级北美黑胡桃实木色域（深棕导管到温润焦糖木心）
      const r = Math.round(64 + tone * 72);
      const g = Math.round(38 + tone * 47);
      const b = Math.round(23 + tone * 28);
      const bump = Math.round(Math.max(0, Math.min(255, 122 + (tone - 0.5) * 64 + pore * 100)));

      const idx = (y * w + x) * 4;
      imgColor.data[idx] = r;
      imgColor.data[idx + 1] = g;
      imgColor.data[idx + 2] = b;
      imgColor.data[idx + 3] = 255;

      imgBump.data[idx] = bump;
      imgBump.data[idx + 1] = bump;
      imgBump.data[idx + 2] = bump;
      imgBump.data[idx + 3] = 255;
    }
  }

  cctx.putImageData(imgColor, 0, 0);
  bctx.putImageData(imgBump, 0, 0);

  return {
    map: configureTexture(colorCanvas, { repeatX: 0.42, repeatY: 0.42, srgb: true }),
    bumpMap: configureTexture(bumpCanvas, { repeatX: 0.42, repeatY: 0.42, srgb: false })
  };
}

/**
 * 程序化阳极拉丝金属纹理
 */
function createBrushedMetalTextures() {
  const w = 512;
  const h = 512;
  const colorCanvas = makeCanvas(w, h);
  const bumpCanvas = makeCanvas(w, h);
  const cctx = colorCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');
  const rng = mulberry32(128092);

  cctx.fillStyle = '#aeb6c0';
  cctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y++) {
    const shade = Math.round(162 + (rng() - 0.5) * 28);
    cctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
    cctx.fillRect(0, y, w, 1);

    const bShade = Math.round(128 + (rng() - 0.5) * 70);
    bctx.fillStyle = `rgb(${bShade}, ${bShade}, ${bShade})`;
    bctx.fillRect(0, y, w, 1);
  }

  return {
    map: configureTexture(colorCanvas, { repeatX: 2, repeatY: 2, srgb: true }),
    bumpMap: configureTexture(bumpCanvas, { repeatX: 2, repeatY: 2, srgb: false })
  };
}

/**
 * 程序化精细喷砂微粒（用于哑光黑与陶瓷奶油白）
 */
function createFineGrainBump(seed) {
  const w = 256;
  const h = 256;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const rng = mulberry32(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.round(112 + rng() * 32);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(canvas, { repeatX: 4, repeatY: 5, srgb: false });
}

/**
 * 程序化 6.5" 凯夫拉斜纹编织低音振膜贴图（高对比芳纶交叉织格，远近均清晰可见）
 */
export function createKevlarTextures() {
  const size = 256;
  const colorCanvas = makeCanvas(size, size);
  const bumpCanvas = makeCanvas(size, size);
  const cctx = colorCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');

  // 2x2 斜纹编织单元（每格 16px，形成极具辨识度的金黑芳纶织纹）
  const cell = 16;
  const cols = size / cell;
  for (let row = 0; row < cols; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cell;
      const y = row * cell;
      const phase = (col + row) % 4;
      const isWarp = phase < 2;

      const grad = isWarp
        ? cctx.createLinearGradient(x, y, x + cell, y)
        : cctx.createLinearGradient(x, y, x, y + cell);

      if (isWarp) {
        grad.addColorStop(0, '#78550e');
        grad.addColorStop(0.32, '#eab938');
        grad.addColorStop(0.55, '#ffd866');
        grad.addColorStop(0.82, '#c8911e');
        grad.addColorStop(1, '#4c3406');
      } else {
        grad.addColorStop(0, '#2a1d05');
        grad.addColorStop(0.35, '#8a6213');
        grad.addColorStop(0.55, '#b8851d');
        grad.addColorStop(0.85, '#593e09');
        grad.addColorStop(1, '#1d1303');
      }

      cctx.fillStyle = grad;
      cctx.fillRect(x, y, cell, cell);

      // 纤维丝束内部细槽
      cctx.strokeStyle = 'rgba(18, 12, 2, 0.45)';
      cctx.lineWidth = 1.2;
      cctx.strokeRect(x + 0.6, y + 0.6, cell - 1.2, cell - 1.2);

      // 对应的强立体凹凸高度图
      const bGrad = isWarp
        ? bctx.createLinearGradient(x, y, x + cell, y)
        : bctx.createLinearGradient(x, y, x, y + cell);
      bGrad.addColorStop(0, '#303030');
      bGrad.addColorStop(0.5, isWarp ? '#f2f2f2' : '#969696');
      bGrad.addColorStop(1, '#262626');
      bctx.fillStyle = bGrad;
      bctx.fillRect(x, y, cell, cell);
    }
  }

  return {
    map: configureTexture(colorCanvas, { repeatX: 5.0, repeatY: 2.2, srgb: true }),
    bumpMap: configureTexture(bumpCanvas, { repeatX: 5.0, repeatY: 2.2, srgb: false })
  };
}

/**
 * 程序化 28mm 阻尼丝膜球顶细织物纹理与 CNC 导波盘同心车削纹
 */
export function createTweeterTextures() {
  // 1. 阻尼丝膜微织物纹理（带丝绸光泽编织网点）
  const sSize = 256;
  const silkColor = makeCanvas(sSize, sSize);
  const silkBump = makeCanvas(sSize, sSize);
  const sc = silkColor.getContext('2d');
  const sb = silkBump.getContext('2d');

  sc.fillStyle = '#252b36';
  sc.fillRect(0, 0, sSize, sSize);
  sb.fillStyle = '#707070';
  sb.fillRect(0, 0, sSize, sSize);

  const step = 8;
  for (let y = 0; y < sSize; y += step) {
    for (let x = 0; x < sSize; x += step) {
      const alt = ((x / step + y / step) & 1) === 0;
      sc.fillStyle = alt ? '#3a4454' : '#1b2029';
      sc.fillRect(x + 1, y + 1, step - 2, step - 2);
      sc.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      sc.lineWidth = 0.8;
      sc.strokeRect(x + 0.5, y + 0.5, step - 1, step - 1);

      sb.fillStyle = alt ? '#dcdcdc' : '#4a4a4a';
      sb.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }

  // 2. CNC 铝制浅指数导波盘同心车削纹理
  const wSize = 256;
  const wgColor = makeCanvas(wSize, wSize);
  const wgBump = makeCanvas(wSize, wSize);
  const wc = wgColor.getContext('2d');
  const wb = wgBump.getContext('2d');
  const rng = mulberry32(128095);

  for (let y = 0; y < wSize; y++) {
    const shade = Math.round(182 + Math.sin(y * 0.9) * 14 + (rng() - 0.5) * 18);
    wc.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
    wc.fillRect(0, y, wSize, 1);

    const b = Math.round(128 + Math.sin(y * 1.4) * 52 + (rng() - 0.5) * 24);
    wb.fillStyle = `rgb(${b}, ${b}, ${b})`;
    wb.fillRect(0, y, wSize, 1);
  }

  return {
    silkMap: configureTexture(silkColor, { repeatX: 5, repeatY: 3, srgb: true }),
    silkBump: configureTexture(silkBump, { repeatX: 5, repeatY: 3, srgb: false }),
    waveguideMap: configureTexture(wgColor, { repeatX: 1, repeatY: 2, srgb: true }),
    waveguideBump: configureTexture(wgBump, { repeatX: 1, repeatY: 2, srgb: false })
  };
}

/**
 * 程序化微孔金属防尘网罩透明贴图
 */
export function createGrillePerforationTextures() {
  const size = 128;
  const alphaCanvas = makeCanvas(size, size);
  const actx = alphaCanvas.getContext('2d');
  actx.fillStyle = '#ffffff';
  actx.fillRect(0, 0, size, size);

  const spacing = 16;
  const radius = 5.4;
  actx.fillStyle = '#181818';
  for (let row = 0; row < size / spacing + 1; row++) {
    for (let col = 0; col < size / spacing + 1; col++) {
      const cx = col * spacing + (row % 2 === 1 ? spacing / 2 : 0);
      const cy = row * spacing;
      actx.beginPath();
      actx.arc(cx, cy, radius, 0, Math.PI * 2);
      actx.fill();
    }
  }

  return {
    alphaMap: configureTexture(alphaCanvas, { repeatX: 9, repeatY: 13, srgb: false })
  };
}

/**
 * 程序化双层分频器 PCB 铜箔走线与丝印贴图
 */
export function createCrossoverPcbTexture() {
  const w = 512;
  const h = 512;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0d4a35';
  ctx.fillRect(0, 0, w, h);

  // 细微玻璃纤维网格底纹
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let i = 0; i < w; i += 12) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(w, i);
    ctx.stroke();
  }

  // 沉金宽电流铜箔走线
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const traces = [
    [[48, 86], [160, 86], [200, 130], [340, 130], [380, 180], [456, 180]],
    [[48, 220], [130, 220], [170, 260], [310, 260], [350, 310], [456, 310]],
    [[48, 390], [210, 390], [250, 340], [410, 340], [456, 390]],
    [[140, 86], [140, 220]],
    [[310, 130], [310, 260]],
    [[230, 260], [230, 390]]
  ];
  for (const pts of traces) {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();
  }

  // 焊盘过孔
  const pads = [
    [48, 86], [48, 220], [48, 390],
    [456, 180], [456, 310], [456, 390],
    [160, 86], [340, 130], [170, 260], [310, 260], [250, 340], [410, 340]
  ];
  for (const [px, py] of pads) {
    ctx.fillStyle = '#f5d26b';
    ctx.beginPath();
    ctx.arc(px, py, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#072a1e';
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 丝印标识文字
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('AT-M6 XO v2.4 · 2150Hz LR4', 38, 54);
  ctx.font = '14px monospace';
  ctx.fillText('LF-OUT  C1/C2/C3  L1/L2  HF-OUT', 38, 474);

  return configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
}

/**
 * 后置功放背板激光丝印铭牌纹理
 */
export function createBackplateLabelTexture() {
  const w = 512;
  const h = 256;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#141820';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('ACOUSTIC STUDIO · AT-M6', 30, 56);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('BI-AMPLIFIED REFERENCE MONITOR · 100W LF + 60W HF', 30, 88);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px monospace';
  ctx.fillText('FREQ RESP: 38Hz - 28kHz (+/-1.5dB)  CROSSOVER: 2.15kHz', 30, 128);
  ctx.fillText('BALANCED INPUT: XLR / 6.35mm TRS    SNR: 104dB (A)', 30, 158);
  ctx.fillText('AC INPUT: 100-240V~ 50/60Hz 180W    CE / RoHS', 30, 188);
  ctx.fillText('DESIGNED FOR STUDIO PRECISION · ORDER #12809', 30, 224);

  return configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
}

/**
 * 构建 4 套箱体工业涂装 PBR 材质表
 */
export function createCabinetMaterialLibrary(materialSpecs) {
  const walnutTex = createWalnutTextures();
  const metalTex = createBrushedMetalTextures();
  const matteBump = createFineGrainBump(128093);
  const ceramicBump = createFineGrainBump(128094);

  const library = {};
  for (const spec of materialSpecs) {
    const params = {
      color: new THREE.Color(spec.color),
      roughness: spec.roughness,
      metalness: spec.metalness,
      clearcoat: spec.clearcoat ?? 0.1,
      clearcoatRoughness: Math.max(0.12, spec.roughness * 0.55)
    };

    if (spec.texture_type === 'walnut_wood') {
      params.color = new THREE.Color('#ffffff');
      params.map = walnutTex.map;
      params.bumpMap = walnutTex.bumpMap;
      params.bumpScale = 0.018;
    } else if (spec.texture_type === 'brushed_metal') {
      params.color = new THREE.Color('#ffffff');
      params.map = metalTex.map;
      params.bumpMap = metalTex.bumpMap;
      params.bumpScale = 0.008;
    } else if (spec.texture_type === 'matte_grain') {
      params.bumpMap = matteBump;
      params.bumpScale = 0.005;
    } else if (spec.texture_type === 'ceramic_satin') {
      params.bumpMap = ceramicBump;
      params.bumpScale = 0.003;
    }

    library[spec.id] = new THREE.MeshPhysicalMaterial(params);
  }
  return library;
}
