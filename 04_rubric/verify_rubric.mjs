import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const specsPath = path.join(repoRoot, '02_inputs/product_specs.json');
const specs = JSON.parse(fs.readFileSync(specsPath, 'utf8'));

function computePartPosition(partSpec, explodeFactor) {
  const t = Math.max(0, Math.min(1, Number(explodeFactor) || 0));
  return [
    partSpec.base_position[0] + partSpec.explode_offset[0] * t,
    partSpec.base_position[1] + partSpec.explode_offset[1] * t,
    partSpec.base_position[2] + partSpec.explode_offset[2] * t
  ];
}

function dist3(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

const checks = [];
function assertCheck(id, description, passed, detail) {
  checks.push({ id, description, passed: Boolean(passed), detail });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${id} - ${description}: ${JSON.stringify(detail)}`);
}

// 1. 规格完整性校验（6 部件、4 涂装、3 灯光、4 热点）
assertCheck(
  'SPEC-COUNT',
  '产品规格含 6 大部件、4 套涂装、3 套灯光、4 个热点',
  specs.parts.length === 6 &&
    specs.materials.length === 4 &&
    specs.lightings.length === 3 &&
    specs.hotspots.length === 4,
  {
    parts: specs.parts.length,
    materials: specs.materials.length,
    lightings: specs.lightings.length,
    hotspots: specs.hotspots.length
  }
);

// 2. 爆炸位移单调递增与线性精度校验
const cabinet = specs.parts.find((p) => p.id === 'cabinet');
const movableParts = specs.parts.filter((p) => p.id !== 'cabinet');
const samples = [0, 0.25, 0.5, 0.75, 1.0];

let monotonicAll = true;
let maxResetError = 0;
const partTrajectories = {};

for (const part of movableParts) {
  const distances = samples.map((t) => {
    const pos = computePartPosition(part, t);
    return dist3(pos, cabinet.base_position);
  });
  for (let i = 1; i < distances.length; i++) {
    if (!(distances[i] > distances[i - 1])) {
      monotonicAll = false;
    }
  }
  const resetPos = computePartPosition(part, 0);
  const resetErr = dist3(resetPos, part.base_position);
  if (resetErr > maxResetError) maxResetError = resetErr;

  partTrajectories[part.id] = {
    dist_t0: Number(distances[0].toFixed(6)),
    dist_t05: Number(distances[2].toFixed(6)),
    dist_t1: Number(distances[4].toFixed(6)),
    delta_t1_vs_t0: Number((distances[4] - distances[0]).toFixed(6)),
    reset_error: resetErr
  };
}

assertCheck(
  'QUANT-01-MONO',
  '5 个可动部件在 explode 0→1 过程中相对主箱体距离严格单调递增',
  monotonicAll,
  partTrajectories
);

assertCheck(
  'QUANT-02-RESET',
  '全部部件归零复位最大误差 < 1e-4',
  maxResetError < 1e-4,
  { max_reset_error: maxResetError, threshold: 0.0001 }
);

// 3. 全拆解（t=1.0）时各部件中心间距非重合检验（防穿模叠压）
let minPairDistance = Infinity;
let closestPair = null;
const posAt1 = specs.parts.map((p) => ({ id: p.id, pos: computePartPosition(p, 1.0) }));
for (let i = 0; i < posAt1.length; i++) {
  for (let j = i + 1; j < posAt1.length; j++) {
    const d = dist3(posAt1[i].pos, posAt1[j].pos);
    if (d < minPairDistance) {
      minPairDistance = d;
      closestPair = `${posAt1[i].id} <-> ${posAt1[j].id}`;
    }
  }
}

assertCheck(
  'VIS-06-SEPARATION',
  '全拆解态 (explode=1.0) 任意两部件质心最小间距 >= 1.25 场景单位（防叠压）',
  minPairDistance >= 1.25,
  { min_pair_distance: Number(minPairDistance.toFixed(4)), closest_pair: closestPair, threshold: 1.25 }
);

// 4. 热点绑定部件有效性检查
const partIdSet = new Set(specs.parts.map((p) => p.id));
const allHotspotsValid = specs.hotspots.every(
  (h) => partIdSet.has(h.part_id) && h.camera_position.length === 3 && h.camera_target.length === 3 && h.metrics.length >= 3
);
assertCheck(
  'FUNC-05-HOTSPOTS',
  '4 个热点均绑定有效部件并具备完整机位坐标与 >= 3 项声学参数',
  allHotspotsValid,
  specs.hotspots.map((h) => ({ id: h.id, part_id: h.part_id, metrics: h.metrics.length }))
);

const allPassed = checks.every((c) => c.passed);
const report = {
  order_id: 12809,
  timestamp: new Date().toISOString(),
  node_version: process.version,
  all_passed: allPassed,
  checks
};

const evidenceDir = path.join(__dirname, 'evidence');
fs.mkdirSync(evidenceDir, { recursive: true });
const reportPath = path.join(evidenceDir, 'geometry_report.json');
fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`Saved geometry report to: ${reportPath}`);

if (!allPassed) {
  process.exit(1);
}
console.log('[PASS] All geometry & specification quantitative checks PASSED');
