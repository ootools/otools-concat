/** Exercise a target package's real dist assets in native WKWebView (macOS only).
 * --root selects the repository or an installed/extracted package with an executable sidecar.
 * --keep retains diagnostics; concatd itself prepares its bundled media-tool permissions.
 * Source-client transport regressions belong to service-client.test.mjs, not this smoke.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let root = repo;
let keep = false;
for (let index = 2; index < process.argv.length; index++) {
  const arg = process.argv[index];
  if (arg === '--root' && process.argv[index + 1] && !process.argv[index + 1].startsWith('--')) root = path.resolve(process.argv[++index]);
  else if (arg === '--keep') keep = true;
  else throw new Error(`Unsupported or incomplete option: ${arg}. Use --root <package> and/or --keep; source substitution is not package verification.`);
}
if (process.platform !== 'darwin') {
  console.log('SKIP: native WKWebView package smoke requires macOS');
  process.exit(0);
}
assert.ok(fs.existsSync(path.join(root, 'dist/index.html')), `Missing target frontend: ${root}/dist/index.html. Build or extract the package first.`);
const workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'concat webview 测试-'));
const env = { ...process.env };
delete env.FFMPEG_PATH;
delete env.FFPROBE_PATH;
function run(command, args, timeout = 30_000) {
  try {
    return execFileSync(command, args, { encoding: 'utf8', env, timeout, maxBuffer: 1024 * 1024 });
  } catch (error) {
    const wrapped = new Error(`${path.basename(command)} failed (${error.status ?? error.code}):\n${error.stdout ?? ''}\n${error.stderr ?? ''}`);
    wrapped.status = error.status;
    wrapped.stdout = String(error.stdout ?? '');
    wrapped.stderr = String(error.stderr ?? '');
    throw wrapped;
  }
}
try {
  const input = path.join(workdir, '素材 video.mp4');
  const pickedInput = path.join(workdir, '另一个素材 picked.mov');
  const project = path.join(workdir, '工程 project.concatproj');
  const hostBridge = fs.readFileSync(path.join(repo, 'scripts/fixtures/webview-host-bridge.js'), 'utf8')
    .replace('__SMOKE_HOST_CONFIG__', JSON.stringify({ input, pickedInput, project }));
  const driver = fs.readFileSync(path.join(repo, 'scripts/fixtures/webview-package.js'), 'utf8')
    .replace('__SMOKE_CONFIG__', JSON.stringify({ input, pickedInput, project, messages: JSON.parse(fs.readFileSync(path.join(repo, 'i18n/en-US.json'), 'utf8')) }));
  const hostFile = path.join(workdir, 'host-bridge.js');
  const scriptFile = path.join(workdir, 'driver.js');
  fs.writeFileSync(hostFile, hostBridge);
  const harness = path.join(workdir, 'webview-smoke');
  fs.writeFileSync(scriptFile, driver);
  run('xcrun', ['swiftc', '-swift-version', '5', path.join(repo, 'scripts/fixtures/webview-smoke.swift'), '-o', harness], 60_000);
  let result;
  let harnessStatus = 0;
  try {
    const log = run(harness, [root, hostFile, scriptFile, project, input, pickedInput], 75_000);
    result = JSON.parse(log.trim().split('\n').at(-1));
  } catch (error) {
    let payload;
    try { payload = JSON.parse(error.stdout); } catch {}
    if (!payload || typeof payload.phase !== 'string') throw error;
    result = payload;
    harnessStatus = error.status || 1;
  }
  if (result.phase === 'error') {
    console.log(JSON.stringify(result));
    process.exitCode = harnessStatus || 1;
  } else {
    assert.equal(result.phase, 'done');
    assert.equal(result.mode, 'package');
    for (const check of ['production UI health', 'production UI media import', 'production UI project round trip 1', 'production UI project round trip 2']) {
      assert.ok(result.checks.includes(check), `Missing package check: ${check}`);
    }
    assert.ok(result.assets.some((asset) => /\/assets\/.*\.js$/.test(asset)), 'No target JavaScript bundle was loaded');
    console.log(JSON.stringify(result, null, 2));
  }
} finally {
  if (keep) console.log(`Retained diagnostics: ${workdir}`);
  else fs.rmSync(workdir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
