/* Isolated-world DOM driver. Package JavaScript cannot access its native report channel. */
(() => {
  const { input, pickedInput, project, messages } = __SMOKE_CONFIG__;
  const checks = [];
  const pending = new Map();
  let nextId = 0;
  let finished = false;
  let startupFileBeforeReady = false;
  const report = (value) => window.webkit.messageHandlers.driverReport.postMessage(value);
  const fail = (error) => {
    if (finished) return;
    finished = true;
    report({ phase: 'error', message: String(error), checks });
  };
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
    checks.push(message);
    report({ phase: 'progress', check: message });
  };
  const rpc = (method) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    document.dispatchEvent(new CustomEvent('concat-smoke-rpc', { detail: { id, method } }));
  });
  window.addEventListener('concat-smoke-startup-file', (event) => { startupFileBeforeReady = Boolean(event.detail); });
  window.addEventListener('concat-smoke-rpc-result', (event) => {
    const { id, value, error } = event.detail ?? {};
    const call = pending.get(id);
    if (!call) return;
    pending.delete(id);
    error ? call.reject(new Error(error)) : call.resolve(value);
  });
  window.addEventListener('error', (event) => {
    const asset = event.target?.src || event.target?.href;
    fail(asset ? `asset load failed: ${new URL(asset).pathname}` : `JavaScript error: ${event.message}`);
  }, true);
  window.addEventListener('unhandledrejection', (event) => fail(event.reason));

  function waitFor(label, predicate) {
    report({ phase: 'progress', check: `waiting for ${label}` });
    return new Promise((resolve, reject) => {
      const observer = new MutationObserver(inspect);
      const timer = setTimeout(() => finish(new Error(`timed out waiting for ${label}`)), 12_000);
      function finish(error, value) {
        clearTimeout(timer);
        observer.disconnect();
        error ? reject(error) : resolve(value);
      }
      function inspect() {
        try {
          const value = predicate();
          if (value) finish(null, value);
        } catch (error) { finish(error); }
      }
      observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
      inspect();
    });
  }
  const button = (scope, text) => [...document.querySelectorAll(`${scope} button`)].find((node) => node.textContent.trim() === text);
  function click(scope, text) {
    const node = button(scope, text);
    if (!node || node.disabled) throw new Error(`missing/enabled button: ${text}`);
    node.click();
  }
  const mediaCount = () => document.querySelectorAll('.media-card').length;
  const clipCount = () => document.querySelectorAll('.timeline .clip').length;
  const savedToast = () => [...document.querySelectorAll('.toast')].some((node) => node.textContent === messages.saved);
  async function resetProject() {
    click('.topbar', messages.newProject);
    await waitFor('new project dialog', () => button('.dialog', messages.ok));
    click('.dialog', messages.ok);
    await waitFor('empty project', () => mediaCount() === 0 && clipCount() === 0);
  }
  async function run() {
    await waitFor('production UI mount', () => document.querySelector('.editor'));
    window.dispatchEvent(new CustomEvent('otools-locale-changed', { detail: { locale: 'en-US' } }));
    await waitFor('production UI health', () => {
      if (button('.topbar', messages.retry)) throw new Error('production UI health: media service failed');
      const exportButton = document.querySelector('.topbar button.primary');
      return exportButton && !exportButton.disabled;
    });
    check(true, 'production UI health');
    await waitFor('startup file import', () => mediaCount() === 1);
    check(startupFileBeforeReady, 'production startup file event before readiness');
    const importButton = document.querySelector('.library button.primary');
    await waitFor('import idle', () => importButton && !importButton.disabled);
    importButton.click();
    await waitFor('picked import started', () => importButton.disabled);
    await waitFor('picked import complete', () => !importButton.disabled && mediaCount() === 2);
    check(mediaCount() === 2 && [...document.querySelectorAll('.media-card')].some((card) => card.textContent.includes(pickedInput.split('/').pop())), 'production UI media import');
    const thumbnail = document.querySelector('.media-thumb');
    await new Promise((resolve, reject) => {
      if (thumbnail?.naturalWidth > 0) return resolve();
      const timer = setTimeout(() => reject(new Error('production thumbnail load timed out')), 12_000);
      thumbnail?.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
      thumbnail?.addEventListener('error', () => { clearTimeout(timer); reject(new Error('production thumbnail load failed')); }, { once: true });
    });
    check(thumbnail.naturalWidth > 0, 'production UI thumbnail / anonymous CORS');

    for (const revision of [1, 2]) {
      const add = document.querySelector('.media-actions button');
      if (!add) throw new Error('missing add-to-timeline button');
      add.click();
      await waitFor('timeline update', () => clipCount() === revision);
      await waitFor('previous save notification to clear', () => !savedToast());
      click('.topbar', messages.saveProject);
      await waitFor('saved project', savedToast);
      const saved = await rpc('savedProject');
      check(saved.version === 1 && saved.media.length === 2 && saved.media[0].path === input &&
        saved.media[0].info.kind === 'video' && saved.media[0].info.hasAudio && saved.clips.length === revision,
      `production UI project persisted ${revision}`);
      await resetProject();
      click('.topbar', messages.openProject);
      await waitFor('reopened project', () => mediaCount() === 2 && clipCount() === revision);
      check(true, `production UI project round trip ${revision}`);
    }
    finished = true;
    report({ phase: 'done', engine: 'WKWebView', origin: location.origin, checks });
  }
  window.addEventListener('DOMContentLoaded', () => void run().catch(fail), { once: true });
})();
