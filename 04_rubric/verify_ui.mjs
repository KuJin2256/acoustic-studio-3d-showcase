import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const distDir = path.join(repoRoot, '03_reference_solution/dist');
const specs = JSON.parse(fs.readFileSync(path.join(repoRoot, '02_inputs/product_specs.json'), 'utf8'));
const evidenceDir = path.join(__dirname, 'evidence');
const shotsDir = path.join(evidenceDir, 'screenshots');
fs.mkdirSync(shotsDir, { recursive: true });

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[FAIL] Missing 03_reference_solution/dist/index.html — run npm run build first.');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png'
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      const safePath = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
      const filePath = path.join(rootDir, safePath);
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function launchBrowser() {
  const args = [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist'
  ];
  try {
    return await chromium.launch({ headless: true, args });
  } catch (err) {
    // 兼容本机未单独下载 Playwright Chromium 但已安装 Microsoft Edge 的离线环境
    const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
    if (fs.existsSync(edgePath)) {
      return await chromium.launch({ headless: true, executablePath: edgePath, args });
    }
    throw err;
  }
}

function dist3(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

const checks = [];
function record(id, desc, passed, detail) {
  checks.push({ id, desc, passed: Boolean(passed), detail });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${id} - ${desc}: ${JSON.stringify(detail)}`);
}

const { server, url } = await startStaticServer(distDir);
const browser = await launchBrowser();

const consoleErrors = [];
const pageErrors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__PRODUCT_3D__ && window.__PRODUCT_3D__.getState().ready), {
    timeout: 15000
  });
  await page.waitForTimeout(350);

  const initialState = await page.evaluate(() => window.__PRODUCT_3D__.getState());
  record(
    'QUANT-04-INIT',
    'window.__PRODUCT_3D__ 初始化就绪并暴露 6 部件世界坐标',
    initialState.ready === true && Object.keys(initialState.parts).length === 6,
    {
      ready: initialState.ready,
      partsCount: Object.keys(initialState.parts).length,
      canvasSize: initialState.canvasSize
    }
  );

  // 检验 WebGL Canvas 渲染非空白（计算中央区域采样像素标准差）
  const canvasStats = await page.evaluate(() => {
    const canvas = document.querySelector('#canvas-container canvas');
    const tmp = document.createElement('canvas');
    tmp.width = 160;
    tmp.height = 90;
    const ctx = tmp.getContext('2d');
    ctx.drawImage(canvas, 0, 0, 160, 90);
    const data = ctx.getImageData(40, 10, 80, 70).data;
    let sum = 0;
    let sumSq = 0;
    const n = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sum += lum;
      sumSq += lum * lum;
    }
    const mean = sum / n;
    const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
    return { mean: Number(mean.toFixed(2)), std: Number(std.toFixed(2)) };
  });
  record('VIS-01-NONBLANK', '3D WebGL 主画布非空白且具备有效明暗层次', canvasStats.std > 12, canvasStats);

  // 截图 1：默认暗室轮廓光 + 曜石哑光黑 + 组装态
  await page.screenshot({ path: path.join(shotsDir, '01_default_matte_dark.png') });

  // 校验 4 套工业涂装点击切换
  const matResults = [];
  for (const mat of specs.materials) {
    await page.click(`button[data-material-id="${mat.id}"]`);
    await page.waitForTimeout(120);
    const cur = await page.evaluate(() => window.__PRODUCT_3D__.getState().materialId);
    matResults.push({ expected: mat.id, actual: cur, ok: cur === mat.id });
  }
  record('FUNC-03-MATERIALS', '4 套工业涂装材质点击切换全部生效', matResults.every((r) => r.ok), matResults);

  // 校验 3 套影棚灯光点击切换与浅色主题联动
  const lightResults = [];
  for (const l of specs.lightings) {
    await page.click(`button[data-lighting-id="${l.id}"]`);
    await page.waitForTimeout(140);
    const res = await page.evaluate(() => ({
      lightingId: window.__PRODUCT_3D__.getState().lightingId,
      theme: document.body.getAttribute('data-theme')
    }));
    const expectedTheme = l.id === 'soft_daylight' ? 'light' : 'dark';
    lightResults.push({ expected: l.id, actual: res.lightingId, theme: res.theme, ok: res.lightingId === l.id && res.theme === expectedTheme });
  }
  record('FUNC-04-LIGHTINGS', '3 套影棚灯光切换及日光浅色主题适配生效', lightResults.every((r) => r.ok), lightResults);

  // 截图 3：阳极钛银金属 + 柔和日光棚（组装态）
  await page.click('button[data-material-id="titanium_silver"]');
  await page.click('button[data-lighting-id="soft_daylight"]');
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(shotsDir, '03_titanium_daylight.png') });

  // 校验爆炸拆解：0% -> 100% -> 0% 定量位移、按钮高亮切换与复位精度
  await page.click('#btn-assemble');
  await page.evaluate(() => window.__PRODUCT_3D__.setExplode(0, true));
  const stateAt0 = await page.evaluate(() => ({
    ...window.__PRODUCT_3D__.getState(),
    assembleActive: document.getElementById('btn-assemble').classList.contains('active'),
    explodeActive: document.getElementById('btn-explode-full').classList.contains('active')
  }));
  await page.click('#btn-explode-full');
  await page.evaluate(() => window.__PRODUCT_3D__.setExplode(1, true));
  const stateAt1 = await page.evaluate(() => ({
    ...window.__PRODUCT_3D__.getState(),
    assembleActive: document.getElementById('btn-assemble').classList.contains('active'),
    explodeActive: document.getElementById('btn-explode-full').classList.contains('active')
  }));

  let allExpanded = Boolean(stateAt0.assembleActive && !stateAt0.explodeActive && !stateAt1.assembleActive && stateAt1.explodeActive);
  const expandDeltas = {
    btnToggleOk: allExpanded
  };
  for (const part of specs.parts) {
    if (part.id === 'cabinet') continue;
    const d0 = stateAt0.partDistancesFromCabinet[part.id];
    const d1 = stateAt1.partDistancesFromCabinet[part.id];
    if (!(d1 > d0 + 0.5)) allExpanded = false;
    expandDeltas[part.id] = { d0, d1, delta: Number((d1 - d0).toFixed(4)) };
  }
  record('QUANT-01-UI-EXPLODE', '浏览器端爆炸拆解 0→1 所有 5 个可动部件距离显著增大且组装/拆解按钮高亮联动', allExpanded, expandDeltas);

  // 截图 2：北美胡桃木纹 + 暖色展厅 + 100% 爆炸拆解态
  await page.click('button[data-material-id="walnut_wood"]');
  await page.click('button[data-lighting-id="warm_gallery"]');
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(shotsDir, '02_exploded_walnut_warm.png') });

  // 归零复位校验（误差 < 1e-4）
  await page.evaluate(() => window.__PRODUCT_3D__.setExplode(0, true));
  const stateReset0 = await page.evaluate(() => window.__PRODUCT_3D__.getState());
  let maxResetErr = 0;
  for (const part of specs.parts) {
    const err = dist3(stateReset0.parts[part.id], part.base_position);
    if (err > maxResetErr) maxResetErr = err;
  }
  record('QUANT-02-UI-RESET', '爆炸归零后全部 6 部件世界坐标复位误差 < 1e-4', maxResetErr < 1e-4, {
    max_reset_error: Number(maxResetErr.toFixed(6))
  });

  // 校验 4 个热点聚焦（参数卡片显现 + 相机精准到达目标机位）
  await page.click('button[data-lighting-id="studio_dark"]');
  await page.click('button[data-material-id="matte_black"]');
  const hotspotResults = [];
  for (const hs of specs.hotspots) {
    await page.evaluate((id) => window.__PRODUCT_3D__.focusHotspot(id, true), hs.id);
    await page.waitForTimeout(160);
    const info = await page.evaluate(() => {
      const card = document.getElementById('hotspot-card');
      return {
        state: window.__PRODUCT_3D__.getState(),
        cardVisible: !card.classList.contains('hidden'),
        cardTitle: document.getElementById('card-title').textContent
      };
    });
    const camErr = dist3(info.state.camera.position, hs.camera_position);
    const ok = info.state.activeHotspotId === hs.id && info.cardVisible && info.cardTitle === hs.title_zh && camErr < 0.05;
    hotspotResults.push({ id: hs.id, camErr: Number(camErr.toFixed(4)), cardVisible: info.cardVisible, ok });

    if (hs.id === 'crossover_focus') {
      await page.screenshot({ path: path.join(shotsDir, '04_hotspot_crossover.png') });
    } else if (hs.id === 'tweeter_focus') {
      await page.screenshot({ path: path.join(shotsDir, '05_hotspot_tweeter_silk.png') });
    } else if (hs.id === 'woofer_focus') {
      await page.screenshot({ path: path.join(shotsDir, '06_hotspot_woofer_kevlar.png') });
    }
  }
  record('FUNC-05-HOTSPOTS', '4 个热点聚焦相机到位误差 < 0.05 且正确展示声学参数卡', hotspotResults.every((r) => r.ok), hotspotResults);

  // 校验关闭卡片、自动旋转与复位视角
  await page.click('#btn-close-card');
  await page.click('#btn-auto-rotate');
  await page.evaluate(() => window.__PRODUCT_3D__.resetCamera(true));
  const defCam = specs.default_camera.position;
  const afterReset = await page.evaluate((camPos) => ({
    cardHidden: document.getElementById('hotspot-card').classList.contains('hidden'),
    autoRotate: window.__PRODUCT_3D__.getState().autoRotate,
    camErr: Math.hypot(
      window.__PRODUCT_3D__.getState().camera.position[0] - camPos[0],
      window.__PRODUCT_3D__.getState().camera.position[1] - camPos[1],
      window.__PRODUCT_3D__.getState().camera.position[2] - camPos[2]
    )
  }), defCam);
  record(
    'FUNC-01-CONTROLS',
    '关闭参数卡、自动旋转开关与复位视角回归初始机位有效',
    afterReset.cardHidden && afterReset.autoRotate && afterReset.camErr < 0.05,
    afterReset
  );

  // 零报错校验
  record(
    'QUANT-03-ZERO-ERRORS',
    '无头 WebGL 渲染与全套交互过程零 console.error 与零 pageerror',
    consoleErrors.length === 0 && pageErrors.length === 0,
    { consoleErrors, pageErrors }
  );

  const allPassed = checks.every((c) => c.passed);
  const uiReport = {
    order_id: 12809,
    timestamp: new Date().toISOString(),
    node_version: process.version,
    viewport: { width: 1280, height: 720 },
    screenshots: [
      '04_rubric/evidence/screenshots/01_default_matte_dark.png',
      '04_rubric/evidence/screenshots/02_exploded_walnut_warm.png',
      '04_rubric/evidence/screenshots/03_titanium_daylight.png',
      '04_rubric/evidence/screenshots/04_hotspot_crossover.png',
      '04_rubric/evidence/screenshots/05_hotspot_tweeter_silk.png',
      '04_rubric/evidence/screenshots/06_hotspot_woofer_kevlar.png'
    ],
    all_passed: allPassed,
    checks
  };

  const reportPath = path.join(evidenceDir, 'ui_report.json');
  fs.writeFileSync(reportPath, `${JSON.stringify(uiReport, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(evidenceDir, 'console_errors.log'), consoleErrors.join('\n'), 'utf8');
  console.log(`Saved UI report to: ${reportPath}`);

  if (!allPassed) {
    process.exitCode = 1;
  } else {
    console.log('[PASS] All Playwright SwiftShader WebGL UI checks PASSED');
  }
} finally {
  await browser.close();
  server.close();
}
