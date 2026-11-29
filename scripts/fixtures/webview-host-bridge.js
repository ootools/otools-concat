/* Minimal page-world OTools bridge for the package WebView smoke. */
(() => {
  const { input, pickedInput, project } = __SMOKE_HOST_CONFIG__;
  const listeners = new Set();
  const pending = new Map();
  let nextId = 0;
  let readySeen = false;
  const host = (value) => window.webkit.messageHandlers.host.postMessage(value);
  const rpc = (method, args = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    host({ phase: 'rpc', id, method, args });
  });

  window.__smokeReply = (id, value, error) => {
    const call = pending.get(id);
    if (!call) return;
    pending.delete(id);
    error ? call.reject(new Error(error)) : call.resolve(value);
  };
  window.__smokeSidecarEvent = (event) => {
    if (event.event === 'output' && event.data.includes('"ready"')) readySeen = true;
    for (const listener of listeners) listener(event);
  };
  document.addEventListener('concat-smoke-rpc', (event) => {
    const { id, method } = event.detail ?? {};
    if (!Number.isSafeInteger(id) || method !== 'savedProject') return;
    rpc('savedProject').then(
      (value) => window.dispatchEvent(new CustomEvent('concat-smoke-rpc-result', { detail: { id, value } })),
      (error) => window.dispatchEvent(new CustomEvent('concat-smoke-rpc-result', { detail: { id, error: String(error) } })),
    );
  });

  // Only the public SDK host surface is emulated; the production app owns the
  // handshake, token generation, HTTP calls, state, and media/project flows.
  window.__TAURI_INTERNALS__ = {};
  window.otools = {
    sidecar: {
      async onEvent(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      spawn: (name, args, options) => rpc('spawn', { name, args, options }),
      writeStdin: (handle, data) => rpc('writeStdin', { handle, data }),
      kill: (handle) => rpc('kill', { handle }),
    },
    async onOtoolsOpenFile(listener) {
      queueMicrotask(() => {
        const beforeReady = !readySeen;
        window.dispatchEvent(new CustomEvent('concat-smoke-startup-file', { detail: beforeReady }));
        listener([{ path: input }]);
      });
      return () => {};
    },
    async pickFiles(options) { return [options.multiple ? pickedInput : project]; },
    dialog: { async save() { return project; } },
  };
})();
