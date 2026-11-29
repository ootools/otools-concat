import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));

async function fixture(t) {
  const server = await createServer({
    appType: 'custom',
    server: { middlewareMode: true },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  const store = await server.ssrLoadModule('/src/editor/store.ts');
  const originalFetch = globalThis.fetch;
  const health = deferred();
  let currentHealth = health.promise;
  const requests = [];
  const probes = [];
  let connects = 0;
  let disposes = 0;
  let probe = async (path) => Response.json({
    mediaId: path,
    info: { kind: 'video', duration: 1, hasAudio: true, name: path.split('/').pop() },
    previewMode: 'browser',
  });
  globalThis.fetch = async (url, options) => {
    const request = new URL(url);
    requests.push(request.pathname);
    if (request.pathname === '/api/status') return currentHealth;
    if (request.pathname === '/api/probe') {
      const probePath = JSON.parse(options.body).path;
      probes.push(probePath);
      return probe(probePath);
    }
    throw new Error(`Unexpected request: ${request.pathname}`);
  };
  store.adapter.connect = async () => {
    connects++;
    return { origin: 'http://127.0.0.1:43210', token: 'test-only', async dispose() { disposes++; } };
  };
  t.after(async () => {
    health.resolve(Response.json({ ok: true }));
    await tick();
    globalThis.fetch = originalFetch;
    await server.close();
  });
  return { store, health, requests, probes, setHealth(promise) { currentHealth = promise; }, setProbe(fn) { probe = fn; }, get connects() { return connects; }, get disposes() { return disposes; } };
}

test('startup import waits for health without publishing the client or losing the paths', async (t) => {
  const { store, health, requests } = await fixture(t);
  const connection = store.connectService();
  await tick();
  let imported = false;
  const pending = store.importPaths(['/素材 sample.mp4']).then(() => { imported = true; });
  await tick();
  assert.equal(store.client.value, null);
  assert.equal(imported, false, 'an import arriving during health must remain pending');
  assert.equal(store.importState.value, 'importing');
  assert.deepEqual(requests, ['/api/status']);
  health.resolve(Response.json({ ok: true }));
  await Promise.all([connection, pending]);
  assert.equal(store.serviceState.value, 'ready');
  assert.deepEqual(store.project.media.map((asset) => asset.path), ['/素材 sample.mp4']);
  assert.deepEqual(requests, ['/api/status', '/api/probe']);
  assert.equal(store.importState.value, 'idle');
  assert.equal(store.toast.value, null);
});

test('concurrent startup imports share a connection and run batches serially through the last probe', async (t) => {
  const fx = await fixture(t);
  const { store, health } = fx;
  const firstProbe = deferred();
  const secondProbe = deferred();
  const seen = [];
  fx.setProbe(async (path) => {
    seen.push(path);
    if (path === '/first.mp4') await firstProbe.promise;
    if (path === '/second.mp4') await secondProbe.promise;
    return Response.json({ mediaId: path, info: { kind: 'video', duration: 1, name: path }, previewMode: 'browser' });
  });
  const connections = [store.connectService(), store.connectService()];
  const paths = ['/first.mp4'];
  const imports = [store.importPaths(paths), store.importPaths(['/second.mp4', '/first.mp4'])];
  paths[0] = '/mutated.mp4';
  health.resolve(Response.json({ ok: true }));
  await Promise.all(connections);
  await tick();
  assert.equal(fx.connects, 1, 'connection retries while connecting must share the same attempt');
  assert.deepEqual(seen, ['/first.mp4']);
  assert.equal(store.importState.value, 'importing');
  firstProbe.resolve();
  await imports[0];
  await tick();
  assert.equal(store.importState.value, 'importing', 'later queued probes must keep the busy indicator active');
  secondProbe.resolve();
  await Promise.all(imports);
  await store.connectService();
  assert.equal(fx.connects, 1, 'connecting an already ready service is a no-op');
  assert.deepEqual(seen, ['/first.mp4', '/second.mp4', '/first.mp4']);
  assert.deepEqual(store.project.media.map((asset) => asset.path), ['/first.mp4', '/second.mp4']);
  assert.equal(store.importState.value, 'idle');
});

test('failed health settles queued imports, releases its client and allows a clean retry', async (t) => {
  const fx = await fixture(t);
  const { store, health, requests } = fx;
  const connection = store.connectService();
  const imports = [store.importPaths(['/first.mp4']), store.importPaths(['/second.mp4'])];
  await tick();
  health.resolve(Response.json({ error: 'unavailable' }, { status: 503 }));
  await Promise.all([connection, ...imports]);
  assert.equal(store.serviceState.value, 'error');
  assert.equal(store.client.value, null);
  assert.equal(fx.disposes, 1);
  assert.deepEqual(requests, ['/api/status']);
  assert.equal(store.importState.value, 'idle');
  assert.ok(store.toast.value, 'failed queued imports must report the service error');
  globalThis.fetch = async (url) => url.endsWith('/api/status') ? Response.json({ ok: true }) :
    Response.json({ mediaId: 'retry', info: { kind: 'video', duration: 1, name: 'retry.mp4' }, previewMode: 'browser' });
  await store.connectService();
  await store.importPaths(['/retry.mp4']);
  assert.equal(store.serviceState.value, 'ready');
  assert.deepEqual(store.project.media.map((asset) => asset.path), ['/retry.mp4']);
  assert.equal(fx.connects, 2);
});


test('imports from a failed connection do not borrow the client from a subsequent retry', async (t) => {
  const fx = await fixture(t);
  const { store, health, probes } = fx;
  const firstConnection = store.connectService();
  await tick();
  const failedImports = Array.from({ length: 8 }, (_, index) => store.importPaths([`/failed-${index}.mp4`]));
  await tick();

  const retryHealth = deferred();
  fx.setHealth(retryHealth.promise);
  health.resolve(Response.json({ error: 'unavailable' }, { status: 503 }));
  const retry = firstConnection.then(async () => {
    const secondConnection = store.connectService();
    retryHealth.resolve(Response.json({ ok: true }));
    await secondConnection;
  });
  await Promise.all([retry, ...failedImports]);

  assert.equal(fx.connects, 2);
  assert.equal(store.serviceState.value, 'ready');
  assert.deepEqual(probes, [], 'failed attempt batches must settle without using the retry client');
  await store.importPaths(['/after-retry.mp4']);
  assert.deepEqual(probes, ['/after-retry.mp4']);
});

test('probe failure does not poison later queued imports; empty imports do not connect', async (t) => {
  const fx = await fixture(t);
  const { store, health } = fx;
  await store.importPaths([]);
  assert.equal(fx.connects, 0);
  fx.setProbe(async (path) => path === '/bad.mp4' ? Response.json({ error: 'broken media' }, { status: 400 }) :
    Response.json({ mediaId: path, info: { kind: 'video', duration: 1, name: path }, previewMode: 'browser' }));
  const connection = store.connectService();
  const imports = [store.importPaths(['/bad.mp4']), store.importPaths(['/good.mp4'])];
  health.resolve(Response.json({ ok: true }));
  await Promise.all([connection, ...imports]);
  assert.deepEqual(store.project.media.map((asset) => asset.path), ['/good.mp4']);
  assert.equal(store.importState.value, 'idle');
  assert.match(store.toast.value, /broken media/);
});


test('an import before the mounted connection starts initiates and waits for readiness', async (t) => {
  const { store, health } = await fixture(t);
  const pending = store.importPaths(['/early.mp4']);
  await tick();
  assert.equal(store.client.value, null);
  health.resolve(Response.json({ ok: true }));
  await pending;
  assert.equal(store.serviceState.value, 'ready');
  assert.deepEqual(store.project.media.map((asset) => asset.path), ['/early.mp4']);
});

test('adapter startup failure settles pending imports without probe requests', async (t) => {
  const { store, requests } = await fixture(t);
  store.adapter.connect = async () => { throw new Error('startup failed'); };
  await Promise.all([store.connectService(), store.importPaths(['/early.mp4'])]);
  assert.equal(store.serviceState.value, 'error');
  assert.equal(store.importState.value, 'idle');
  assert.equal(store.client.value, null);
  assert.deepEqual(requests, []);
  assert.ok(store.toast.value);
});

test('readiness and published client share the same unproxied service instance', async (t) => {
  const { store, health } = await fixture(t);
  const first = store.connectService();
  assert.equal(store.connectService(), first, 'in-flight callers share one readiness promise');
  health.resolve(Response.json({ ok: true }));
  const readyClient = await first;
  assert.equal(store.client.value, readyClient, 'service clients must not be wrapped in a reactive proxy');
  assert.equal(await store.connectService(), readyClient, 'already-ready callers receive the same instance');
});
