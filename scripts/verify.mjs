import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const skipE2e = args.has('--fast') || args.has('--skip-e2e');

function runStep(label, kind, cmdArgs) {
  console.log(`==> ${label}`);
  let res;
  if (kind === 'node') {
    res = spawnSync(process.execPath, cmdArgs, { stdio: 'inherit', cwd: rootDir });
  } else if (process.platform === 'win32') {
    const comspec = process.env.ComSpec || 'cmd.exe';
    res = spawnSync(comspec, ['/d', '/s', '/c', `npm ${cmdArgs.join(' ')}`], {
      stdio: 'inherit',
      cwd: rootDir,
    });
  } else {
    res = spawnSync('npm', cmdArgs, { stdio: 'inherit', cwd: rootDir });
  }

  if (res.error) {
    console.error(`Failed to launch step (${label}): ${res.error.message}`);
    process.exit(1);
  }
  if (res.status !== 0) {
    console.error(`Step failed (${label}) with exit code ${res.status ?? 1}`);
    process.exit(res.status ?? 1);
  }
}

const started = performance.now();

runStep('[1/5] UI copy guard & guard self-tests (1/2)', 'node', ['app/scripts/check-ui-copy.mjs']);
runStep('[1/5] UI copy guard & guard self-tests (2/2)', 'node', ['--test', 'app/scripts/check-ui-copy.test.mjs']);
runStep('[2/5] Frontend unit tests (Vitest)', 'npm', ['--prefix', 'app', 'run', 'test']);
runStep('[3/5] Electron, security & master-data unit tests (node:test)', 'node', [
  '--test',
  'app/electron/harukiUpload.test.mjs',
  'scripts/test-prepare-master.cjs',
  'scripts/test-build-catalog-jp.cjs',
  'scripts/security-hardening.test.mjs',
]);
if (args.has('--tests-only')) {
  console.log('==> [4-5/5] Build & browser E2E skipped via --tests-only');
} else {
  runStep('[4/5] Type-check & web bundle build', 'npm', ['--prefix', 'app', 'run', 'build']);
  if (skipE2e) {
    console.log('==> [5/5] Headless browser E2E (skipped via --fast / --skip-e2e)');
  } else {
    runStep('[5/5] Headless browser E2E (verify-app-v2.cjs)', 'node', ['scripts/verify-app-v2.cjs']);
  }
}

const elapsedSec = ((performance.now() - started) / 1000).toFixed(2);
console.log(`ALL CHECKS PASSED (${elapsedSec}s)`);
