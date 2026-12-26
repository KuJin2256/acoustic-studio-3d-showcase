import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const generateMode = process.argv.includes('--generate');

const EXCLUDED_DIRS = new Set(['node_modules', 'dist', '.git']);
const EXCLUDED_FILES = new Set(['manifest.sha256']);

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function collectFiles(dir, relBase = '') {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      results.push(...collectFiles(fullPath, relPath));
    } else if (entry.isFile()) {
      if (EXCLUDED_FILES.has(relPath)) continue;
      if (relPath.startsWith('04_rubric/evidence/')) continue;
      results.push({ relPath, fullPath });
    }
  }
  return results;
}

// 1. 校验 metadata.json 绑定单号与场景归属
const metaPath = path.join(repoRoot, 'metadata.json');
if (!fs.existsSync(metaPath)) {
  console.error('[FAIL] Missing metadata.json');
  process.exit(1);
}
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
const scopeChecks = [
  ['order_id === 12809', meta.order_id === 12809],
  ['track === "B1 Visual Coding"', meta.track === 'B1 Visual Coding'],
  ['domain === "3D 场景"', meta.domain === '3D 场景'],
  ['scenario === "产品展示"', meta.scenario === '产品展示'],
  ['difficulty === "medium"', meta.difficulty === 'medium'],
  ['rights_cover_ai_training_and_modification === true', meta.rights_cover_ai_training_and_modification === true]
];

let failed = false;
for (const [label, ok] of scopeChecks) {
  console.log(`[${ok ? 'PASS' : 'FAIL'}] metadata: ${label}`);
  if (!ok) failed = true;
}

// 2. 检查四件套与合规必备文件是否存在
const requiredFiles = [
  'README.md',
  'LICENSE',
  'ATTRIBUTION_AND_RIGHTS.md',
  'THIRD_PARTY_NOTICES.md',
  'UNIQUENESS_AND_SCOPE_CHECK.md',
  '01_prompt/prompt.md',
  '02_inputs/ui_spec.svg',
  '02_inputs/product_specs.json',
  '03_reference_solution/package.json',
  '03_reference_solution/index.html',
  '03_reference_solution/src/main.js',
  '04_rubric/rubric.json',
  '04_rubric/rubric.md',
  '04_rubric/verify_rubric.mjs',
  '04_rubric/verify_ui.mjs'
];
for (const rel of requiredFiles) {
  const exists = fs.existsSync(path.join(repoRoot, rel));
  if (!exists) {
    console.error(`[FAIL] Missing required deliverable file: ${rel}`);
    failed = true;
  }
}
console.log(`[${failed ? 'FAIL' : 'PASS'}] required_files: ${requiredFiles.length} core deliverables verified`);

const manifestPath = path.join(repoRoot, 'manifest.sha256');
const currentFiles = collectFiles(repoRoot);

if (generateMode) {
  const lines = currentFiles.map(({ relPath, fullPath }) => `${sha256File(fullPath)}  ${relPath}`);
  fs.writeFileSync(manifestPath, `${lines.join('\n')}\n`, 'utf8');
  console.log(`[GENERATED] manifest.sha256 with ${lines.length} files`);
  process.exit(failed ? 1 : 0);
}

// 3. 校验 manifest.sha256 哈希一致性
if (!fs.existsSync(manifestPath)) {
  console.error('[FAIL] Missing manifest.sha256 (run with --generate first)');
  process.exit(1);
}

const manifestLines = fs
  .readFileSync(manifestPath, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean);

let matched = 0;
let mismatched = 0;
const manifestMap = new Map();

for (const line of manifestLines) {
  const match = line.match(/^([a-f0-9]{64})\s+(.+)$/);
  if (!match) {
    console.error(`[FAIL] Invalid manifest line: ${line}`);
    mismatched++;
    continue;
  }
  const [, expectedHash, relPath] = match;
  manifestMap.set(relPath, expectedHash);
  const fullPath = path.join(repoRoot, relPath);
  if (!fs.existsSync(fullPath)) {
    console.error(`[FAIL] File listed in manifest missing: ${relPath}`);
    mismatched++;
    continue;
  }
  const actualHash = sha256File(fullPath);
  if (actualHash !== expectedHash) {
    console.error(`[FAIL] Hash mismatch for ${relPath}: expected=${expectedHash} actual=${actualHash}`);
    mismatched++;
  } else {
    matched++;
  }
}

for (const { relPath } of currentFiles) {
  if (!manifestMap.has(relPath)) {
    console.error(`[FAIL] Untracked file not listed in manifest.sha256: ${relPath}`);
    mismatched++;
  }
}

if (mismatched > 0 || failed) {
  console.error(`[FAIL] Scope & manifest check failed (matched=${matched}, mismatched=${mismatched})`);
  process.exit(1);
}

console.log(`[PASS] manifest.sha256 verified: ${matched}/${manifestLines.length} files exact match (mismatched=0)`);
console.log('[PASS] Scope & uniqueness check PASSED for order #12809');
