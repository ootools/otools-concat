/** Opt-in native integration: npm run test:webview. Requires the macOS media runtime. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { build } from 'vite';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const available = process.platform === 'darwin' &&
  fs.existsSync(path.join(repo, 'bin/concatd-macos')) && fs.existsSync(path.join(repo, 'resources/ffmpeg/macos/ffmpeg'));

test('WKWebView verifies the selected package frontend, not a workspace source substitute', {
  skip: available ? false : 'requires macOS, Xcode Command Line Tools and packaged concatd/FFmpeg',
  timeout: 360_000,
}, async (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'concat-package-regression-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const good = path.join(temp, 'good');
  const bad = path.join(temp, 'unbound-fetch');
  const broken = path.join(temp, 'broken-assets');
  const externalDist = path.join(temp, 'external-dist');
  for (const root of [good, bad, broken, externalDist]) {
    fs.mkdirSync(root);
    for (const dir of ['bin', 'resources']) fs.symlinkSync(path.join(repo, dir), path.join(root, dir), 'dir');
  }
  await build({ root: repo, logLevel: 'silent', build: { outDir: path.join(good, 'dist') } });
  let mutations = 0;
  await build({
    root: repo,
    logLevel: 'silent',
    build: { outDir: path.join(bad, 'dist') },
    plugins: [{
      name: 'regression-unbound-fetch',
      enforce: 'pre',
      transform(source, id) {
        if (!id.endsWith('/src/host/service.ts')) return;
        assert.ok(source.includes('globalThis.fetch.bind(globalThis)'));
        mutations++;
        return { code: source.replace('globalThis.fetch.bind(globalThis)', 'globalThis.fetch'), map: null };
      },
    }],
  });
  assert.equal(mutations, 1, 'the negative package must contain the known WebKit receiver regression');
  fs.cpSync(path.join(good, 'dist'), path.join(broken, 'dist'), { recursive: true });
  fs.rmSync(path.join(broken, 'dist/assets'), { recursive: true });
  fs.rmSync(path.join(externalDist, 'dist'), { recursive: true, force: true });
  fs.symlinkSync(path.join(good, 'dist'), path.join(externalDist, 'dist'), 'dir');

  function smoke(root, extra = []) {
    const result = spawnSync(process.execPath, ['scripts/smoke-webview.mjs', '--root', root, ...extra], {
      cwd: repo, encoding: 'utf8', timeout: 110_000, maxBuffer: 1024 * 1024,
    });
    assert.ifError(result.error);
    let payload = null;
    const output = `${result.stdout}\n${result.stderr}`;
    for (const line of output.split(/\r?\n/).reverse()) {
      const candidate = line.trim();
      if (!candidate.startsWith('{')) continue;
      try {
        const parsed = JSON.parse(candidate);
        if (parsed && typeof parsed.phase === 'string') { payload = parsed; break; }
      } catch {}
    }
    return { ...result, payload, log: output };
  }

  await t.test('old receiver bug in the target dist is rejected', () => {
    const result = smoke(bad);
    assert.notEqual(result.status, 0, `a broken target frontend was falsely accepted:\n${result.log}`);
    assert.equal(result.payload?.phase, 'error', result.log);
    assert.match(result.payload?.message ?? '', /production UI health|media service failed/i);
  });
  await t.test('missing target bundle assets are rejected', () => {
    const result = smoke(broken);
    assert.notEqual(result.status, 0, `a package without frontend assets was falsely accepted:\n${result.log}`);
    assert.equal(result.payload?.phase, 'error', result.log);
    assert.match(result.payload?.message ?? '', /asset load failed: .*\.js$/i);
  });
  await t.test('dist symlink cannot escape the selected package root', () => {
    const result = smoke(externalDist);
    assert.notEqual(result.status, 0, `a package with external dist was falsely accepted:\n${result.log}`);
    assert.equal(result.payload?.phase, 'error', result.log);
    assert.match(result.payload?.message ?? '', /dist.*outside|outside.*dist/i);
  });
  await t.test('fresh installation prepares media tool permissions before generating fixtures', () => {
    const root = path.join(temp, 'fresh-install');
    fs.mkdirSync(path.join(root, 'bin'), { recursive: true });
    fs.mkdirSync(path.join(root, 'resources/ffmpeg/macos'), { recursive: true });
    fs.cpSync(path.join(good, 'dist'), path.join(root, 'dist'), { recursive: true });
    fs.copyFileSync(path.join(repo, 'bin/concatd-macos'), path.join(root, 'bin/concatd-macos'));
    // Match the host installer: only declared sidecars get execute permission.
    fs.chmodSync(path.join(root, 'bin/concatd-macos'), 0o755);
    for (const tool of ['ffmpeg', 'ffprobe']) {
      const output = path.join(root, 'resources/ffmpeg/macos', tool);
      fs.copyFileSync(path.join(repo, 'resources/ffmpeg/macos', tool), output);
      fs.chmodSync(output, 0o644);
    }
    const result = smoke(root);
    assert.equal(result.status, 0, result.log);
    assert.equal(JSON.parse(result.stdout).phase, 'done');
    for (const tool of ['ffmpeg', 'ffprobe']) {
      assert.ok(fs.statSync(path.join(root, 'resources/ffmpeg/macos', tool)).mode & 0o100,
        'the actual installed sidecar must prepare its bundled tools');
    }
  });
  await t.test('working target bundle completes real UI import and Unicode project round trips', () => {
    const result = smoke(good);
    assert.equal(result.status, 0, result.log);
    const json = JSON.parse(result.stdout);
    assert.equal(json.mode, 'package');
    assert.equal(json.root, good);
    assert.ok(json.assets.some((asset) => /\/assets\/.*\.js$/.test(asset)), 'must load the target JavaScript bundle');
    assert.ok(json.checks.includes('production UI health'));
    assert.ok(json.checks.includes('production UI media import'));
    assert.ok(json.checks.includes('production UI project round trip 2'));
  });
});
