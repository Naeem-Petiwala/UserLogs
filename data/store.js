// Admin edits live in this browser (localStorage). This file runs after the data files and, if an edit exists,
// swaps it in before the page scripts read the data. Later this is where the Firebase database plugs in.
(function () {
  const KEY = 'ul-admin-v1', C = window.LOG_CONFIG;
  const LOG_KEYS = ['clients', 'storages', 'localEnvs', 'buttons', 'rules'];
  const clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
  const snap = () => ({
    logs: C ? Object.fromEntries(LOG_KEYS.map(k => [k, clone(C[k])])) : undefined,
    nativeLog: C ? clone(C.nativeLog) : undefined,
    links: clone(window.LINKS_DATA),
    builds: clone(window.BUILDS_DATA)
  });
  const defaults = snap();
  function read() { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function apply(o) {
    try {
      if (o.logs && C && Array.isArray(o.logs.buttons)) Object.assign(C, clone(o.logs));   // older saved shapes are ignored
      if (o.nativeLog && C) C.nativeLog = clone(o.nativeLog);
      if (Array.isArray(o.links)) window.LINKS_DATA = clone(o.links);
      if (Array.isArray(o.builds)) window.BUILDS_DATA = clone(o.builds);
    } catch (e) { console.error('Saved admin data ignored', e); }
  }
  apply(read());
  window.ULStore = {
    defaults: () => clone(defaults),
    effective: snap,                       // what the pages are using right now
    saved: read,                           // only the parts that were edited
    save(o) { localStorage.setItem(KEY, JSON.stringify(o)); },
    clear(group) { if (!group) return localStorage.removeItem(KEY); const o = read(); delete o[group]; localStorage.setItem(KEY, JSON.stringify(o)); }
  };
})();
