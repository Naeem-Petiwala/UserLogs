// Admin: edit the data every page uses. Changes are kept in this browser (localStorage) until Firebase is added.
// Flow: effective data -> draft (editable copy) -> Save validates it and writes it with ULStore.save().
(function () {
  'use strict';
  const S = window.ULStore, $ = id => document.getElementById(id);
  const clone = o => JSON.parse(JSON.stringify(o));
  const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const set = (o, p, v) => { const ks = p.split('.'), last = ks.pop(); let t = o; ks.forEach(k => { t = t[k] = t[k] || {}; }); t[last] = v; };
  const slug = s => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag); attrs = attrs || {};
    for (const k in attrs) {
      const v = attrs[k]; if (v == null || v === false || k === 'value' || k === 'checked') continue;
      if (k === 'class') e.className = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
    if ('value' in attrs) e.value = attrs.value ?? '';
    if ('checked' in attrs) e.checked = !!attrs.checked;
    return e;
  }
  function toast(msg, ok) { const t = $('alert'); t.textContent = msg; t.classList.toggle('ok', !!ok); t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => (t.style.display = 'none'), 3200); }

  // ---------- data <-> draft ----------
  function toDraft(e) {
    const L = e.logs, N = e.nativeLog;
    return {
      live: L.clients.live.map(([id, name]) => ({ id, name })),
      local: L.clients.local.map(([id, name]) => ({ id, name })),
      storages: Object.entries(L.storages).map(([key, url]) => ({ key, url })),
      envs: L.localEnvs.map(x => ({ value: x.value, text: x.text, direct: !!x.direct })),
      buttons: L.buttons.map(b => ({ id: b.id, kind: b.kind === 'multi' ? 'multi' : 'file', label: b.label, group: b.group || '', show: b.show || 'both', path: b.path || '',
        direct: !!b.direct, opens: [...(b.opens || [])], storage: { ...(b.storage || {}) } })),
      rules: (L.rules || []).map(r => ({ name: r.name || '', clients: [...(r.clients || [])], on: r.on || 'both', buttons: [...(r.buttons || [])], storage: r.storage || '', skipCheck: !!r.skipCheck })),
      native: { liveSearch: N.api.live.search, liveModule: N.api.live.module, localSearch: N.api.local.search, localModule: N.api.local.module,
        maxPages: N.maxPages, types: N.types.map(t => ({ ...t })) },
      links: e.links.map(s => ({ id: s.id, title: s.title, kind: s.kind, items: s.items.map(i => ({ name: i.name, note: i.note || '', url: i.url || '' })) })),
      builds: e.builds.map(a => ({ id: a.id, name: a.name, bundleId: a.bundleId || '', description: a.description || '', icon: a.icon || '',
        environments: (a.environments || []).map(v => ({ name: v.name,
          ios: { version: '', url: '', updated: '', description: [], ...(v.ios || {}) }, android: { version: '', url: '', updated: '', description: [], ...(v.android || {}) } })) }))
    };
  }
  const tr = s => String(s == null ? '' : s).trim();
  // one button, cleaned for saving (storage kept only for the places it shows)
  function cleanButton(b, envVals) {
    const o = { id: tr(b.id), kind: b.kind, label: tr(b.label), group: tr(b.group), show: b.show };
    if (b.kind === 'multi') { o.opens = [...b.opens]; return o; }
    o.path = tr(b.path); if (b.direct) o.direct = true;
    const keys = []; if (b.show !== 'local') keys.push('live'); if (b.show !== 'live') envVals.forEach(v => keys.push(v));
    o.storage = {}; keys.forEach(k => { if (b.storage[k]) o.storage[k] = b.storage[k]; });
    return o;
  }
  function logsOf(d) {
    const envVals = d.envs.map(x => tr(x.value)).filter(Boolean);
    return {
      clients: { live: d.live.map(c => [tr(c.id), tr(c.name)]), local: d.local.map(c => [tr(c.id), tr(c.name)]) },
      storages: Object.fromEntries(d.storages.map(s => [tr(s.key), tr(s.url).replace(/\/+$/, '')])),
      localEnvs: d.envs.map(x => { const o = { value: tr(x.value), text: tr(x.text) }; if (x.direct) o.direct = true; return o; }),
      buttons: d.buttons.map(b => cleanButton(b, envVals)),
      rules: d.rules.map(r => ({ name: tr(r.name), clients: r.clients.map(tr).filter(Boolean), on: r.on, buttons: [...r.buttons], storage: r.storage || '', skipCheck: !!r.skipCheck }))
    };
  }
  function fromDraft(d) {
    return {
      logs: logsOf(d),
      nativeLog: {
        api: { live: { search: tr(d.native.liveSearch), module: tr(d.native.liveModule) }, local: { search: tr(d.native.localSearch), module: tr(d.native.localModule) } },
        types: d.native.types.map(t => ({ value: tr(t.value), label: tr(t.label), range: t.range })), maxPages: Number(d.native.maxPages)
      },
      links: d.links.map(s => ({ id: tr(s.id) || slug(s.title), title: tr(s.title), kind: s.kind, items: s.items.map(i => ({ name: tr(i.name), note: tr(i.note), url: tr(i.url) || null })) })),
      builds: d.builds.map(a => ({ id: tr(a.id), name: tr(a.name), bundleId: tr(a.bundleId), description: tr(a.description), icon: tr(a.icon),
        environments: a.environments.map(v => ({ name: tr(v.name),
          ios: { version: tr(v.ios.version), url: tr(v.ios.url), updated: v.ios.updated || '', description: v.ios.description.map(tr).filter(Boolean) },
          android: { version: tr(v.android.version), url: tr(v.android.url), updated: v.android.updated || '', description: v.android.description.map(tr).filter(Boolean) } })) }))
    };
  }
  function parseMap(text) { const o = {}; String(text || '').split('\n').forEach(l => { const i = l.indexOf('='); if (i > 0) o[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }); return o; }

  // ---------- state ----------
  let draft, baseline, dirty = false, tabId = (location.hash || '').slice(1) || 'clients', errs = [], errMap = new Map();
  const fieldEls = [], refreshers = [];
  const snapshot = () => JSON.stringify(draft);
  const effective = () => { const d = S.defaults(), s = S.saved(); return { logs: s.logs && Array.isArray(s.logs.buttons) ? s.logs : d.logs, nativeLog: s.nativeLog || d.nativeLog, links: s.links || d.links, builds: s.builds || d.builds }; };
  const load = () => { draft = toDraft(effective()); baseline = snapshot(); dirty = false; };

  // ---------- validation ----------
  const URL_OK = /^(https?|itms-services):\/\/\S+$/i, ID_OK = /^[A-Za-z0-9_.-]+$/;
  const TOKENS = { client: 'client', CLIENT: 'client', date: 'date', ymd: 'date', rep: 'rep' };
  function check() {
    const E = []; const add = (tab, item, k, msg) => E.push({ tab, item, k, msg });
    const req = (tab, list, k, msg) => list.forEach(it => { if (!tr(it[k])) add(tab, it, k, msg || 'Required'); });
    const uniq = (tab, list, k, what) => { const seen = {}; list.forEach(it => { const v = tr(it[k]).toLowerCase(); if (!v) return; if (seen[v]) add(tab, it, k, `Duplicate ${what}`); seen[v] = 1; }); };
    const ids = (tab, list, k) => list.forEach(it => { if (tr(it[k]) && !ID_OK.test(tr(it[k]))) add(tab, it, k, 'Use letters, numbers, - _ . only'); });
    const urls = (tab, list, k, needed) => list.forEach(it => { const v = tr(it[k]); if (!v) { if (needed) add(tab, it, k, 'Required'); } else if (!URL_OK.test(v)) add(tab, it, k, 'Must start with https:// (or http://, itms-services://)'); });
    const D = draft;
    req('clients', D.live, 'id'); req('clients', D.live, 'name'); uniq('clients', D.live, 'id', 'client ID'); ids('clients', D.live, 'id');
    req('clients', D.local, 'id'); req('clients', D.local, 'name'); uniq('clients', D.local, 'id', 'client ID'); ids('clients', D.local, 'id');
    req('storages', D.storages, 'key'); uniq('storages', D.storages, 'key', 'name'); ids('storages', D.storages, 'key'); urls('storages', D.storages, 'url', true);
    const skeys = D.storages.map(s => tr(s.key));
    // environments, buttons
    req('buttons', D.envs, 'value'); req('buttons', D.envs, 'text'); uniq('buttons', D.envs, 'value', 'value'); ids('buttons', D.envs, 'value');
    D.envs.forEach(x => { if (tr(x.value).toLowerCase() === 'live') add('buttons', x, 'value', '“live” is reserved'); });
    if (!D.envs.length) add('buttons', D.envs, 'value', 'Add at least one environment');
    req('buttons', D.buttons, 'label'); req('buttons', D.buttons, 'id'); uniq('buttons', D.buttons, 'id', 'ID'); ids('buttons', D.buttons, 'id');
    const envVals = D.envs.map(x => tr(x.value)).filter(Boolean);
    D.buttons.forEach(b => {
      if (b.kind === 'multi') {
        const good = b.opens.filter(id => D.buttons.some(c => c.kind !== 'multi' && tr(c.id) === id));
        if (!b.opens.length) add('buttons', b, 'opens', 'Pick at least one button'); else if (good.length !== b.opens.length) add('buttons', b, 'opens', 'A chosen button no longer exists');
        return;
      }
      if (!tr(b.path)) add('buttons', b, 'path', 'Required');
      const bad = [...String(b.path).matchAll(/\{(\w+)\}/g)].map(m => m[1]).filter(x => !(x in LogURL.NEED)); if (bad.length) add('buttons', b, 'path', `Unknown token {${bad[0]}}`);
      const keys = []; if (b.show !== 'local') keys.push('live'); if (b.show !== 'live') envVals.forEach(v => keys.push(v));
      keys.forEach(k => { if (!skeys.includes(b.storage[k])) add('buttons', b.storage, k, 'Choose a storage'); });
    });
    req('rules', D.rules, 'name');
    D.rules.forEach(r => {
      if (!r.clients.map(tr).filter(Boolean).length) add('rules', r, 'clients', 'Add at least one client ID');
      if (r.storage && !skeys.includes(r.storage)) add('rules', r, 'storage', 'Unknown storage');
      if (!r.storage && !r.skipCheck) add('rules', r, 'skipCheck', 'Choose a storage, or tick “Skip the file check”');
    });
    const N = D.native;
    urls('native', [N], 'liveSearch', true); urls('native', [N], 'liveModule', true); urls('native', [N], 'localSearch', true); urls('native', [N], 'localModule', true);
    if (!(Number(N.maxPages) >= 1 && Number(N.maxPages) <= 5000 && Number.isInteger(Number(N.maxPages)))) add('native', N, 'maxPages', 'Whole number from 1 to 5000');
    req('native', N.types, 'value'); req('native', N.types, 'label'); uniq('native', N.types, 'value', 'value');
    req('links', D.links, 'title'); D.links.forEach(s => { s.id = s.id || ''; }); uniq('links', D.links, 'id', 'section ID'); ids('links', D.links, 'id');
    D.links.forEach(s => { req('links', s.items, 'name'); urls('links', s.items, 'url'); });
    req('builds', D.builds, 'id'); req('builds', D.builds, 'name'); uniq('builds', D.builds, 'id', 'app ID');
    D.builds.forEach(a => {
      if (tr(a.id) && !/^[a-z0-9-]+$/.test(tr(a.id))) add('builds', a, 'id', 'Lowercase letters, numbers and - only');
      req('builds', a.environments, 'name'); uniq('builds', a.environments, 'name', 'environment');
      a.environments.forEach(v => ['ios', 'android'].forEach(pl => { const u = tr(v[pl].url); if (u && !URL_OK.test(u)) add('builds', v, pl + '.url', 'Must start with https:// (or itms-services://)'); }));
    });
    errs = E; errMap = new Map(); E.forEach(e => { const m = errMap.get(e.item) || {}; if (!m[e.k]) m[e.k] = e.msg; errMap.set(e.item, m); });
  }
  function paint() {
    for (let i = fieldEls.length - 1; i >= 0; i--) {
      const f = fieldEls[i]; if (!f.el.isConnected) { fieldEls.splice(i, 1); continue; }
      if (f.el.dataset && f.el.dataset.sync && document.activeElement !== f.el) { const cur = String(get(f.item, f.k) ?? ''); if (f.el.value !== cur) f.el.value = cur; }
      const m = (errMap.get(f.item) || {})[f.k];
      if (m) { f.el.setAttribute('aria-invalid', 'true'); f.el.title = m; } else { f.el.removeAttribute('aria-invalid'); f.el.removeAttribute('title'); }
    }
    refreshers.forEach(r => r());
    document.querySelectorAll('.tab').forEach(t => { const n = errs.filter(e => e.tab === t.dataset.tab).length, b = t.querySelector('.err'); if (b) { b.hidden = !n; b.textContent = n; } });
    const bar = $('savebar'), st = $('state');
    bar.classList.toggle('dirty', dirty); bar.classList.toggle('bad', !!errs.length);
    $('gotoBtn').hidden = !errs.length;
    st.textContent = errs.length ? `${errs.length} problem${errs.length > 1 ? 's' : ''} to fix: ${errs[0].msg}` : dirty ? 'Unsaved changes' : (Object.keys(S.saved()).length ? 'Saved in this browser' : 'Using built-in defaults');
    $('saveBtn').disabled = !dirty; $('discardBtn').disabled = !dirty;
  }
  // jump to the first problem: switch tab, open the cards around it, scroll and focus
  function reveal() {
    const e = errs[0]; if (!e) return;
    if (e.tab !== tabId) go(e.tab);
    const f = fieldEls.find(x => x.item === e.item && x.k === e.k && x.el.isConnected); if (!f) return;
    for (let n = f.el.parentElement; n; n = n.parentElement) if (n.tagName === 'DETAILS') n.open = true;
    setTimeout(() => { f.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); const i = f.el.matches('input,select,textarea') ? f.el : f.el.querySelector('input,select,textarea'); i && i.focus({ preventScroll: true }); }, 60);
  }
  function changed() { ver++; dirty = snapshot() !== baseline; check(); paint(); }

  // ---------- generic field + list editors ----------
  // field: {k, label, type: text|select|check|lines|checks|number, w, ph, mono, opts(), list(), hint, on(item,new,old)}
  function control(item, f) {
    const v = get(item, f.k), ph = f.ph || '';
    let el;
    const apply = (nv) => { if (f.type === 'number') nv = nv === '' ? '' : Number(nv); const old = get(item, f.k); set(item, f.k, nv); if (f.on) f.on(item, nv, old); if (f.touch) f.touch(item); changed(); };
    if (f.type === 'check') {
      const i = h('input', { type: 'checkbox', checked: v, onchange: e => apply(e.target.checked) });
      el = h('label', { class: 'chk' }, i, f.text || ''); fieldEls.push({ item, k: f.k, el: i }); return el;
    }
    if (f.type === 'checks') {
      const wrap = h('div', { class: 'checks' });
      f.opts().forEach(([val, lab]) => wrap.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: (v || []).includes(val),
        onchange: e => { const cur = new Set(get(item, f.k)); e.target.checked ? cur.add(val) : cur.delete(val); apply(f.opts().map(o => o[0]).filter(x => cur.has(x))); } }), lab)));
      fieldEls.push({ item, k: f.k, el: wrap }); return wrap;
    }
    if (f.type === 'select') {
      el = h('select', { onchange: e => apply(e.target.value) }, f.opts().map(([val, lab]) => h('option', { value: val }, lab)));
      if (!f.opts().some(o => o[0] === v)) el.prepend(h('option', { value: v ?? '' }, v ? v + ' (missing)' : 'Choose…'));
      el.value = v ?? '';
    } else if (f.type === 'lines') {
      el = h('textarea', { rows: f.rows || 3, placeholder: ph, class: f.mono ? 'mono' : '', value: (v || []).join('\n'), oninput: e => apply(e.target.value.split('\n')) });
    } else if (f.type === 'text' && f.area) {
      el = h('textarea', { rows: 3, placeholder: ph, class: f.mono ? 'mono' : '', value: v, oninput: e => apply(e.target.value) });
    } else {
      const lid = f.list ? 'dl-' + f.k + Math.random().toString(36).slice(2, 6) : null;
      if (f.type === 'csv') { el = h('input', { type: 'text', placeholder: ph, class: f.mono ? 'mono' : '', autocomplete: 'off', spellcheck: 'false', value: (v || []).join(', '), oninput: e => apply(e.target.value.split(',').map(s => s.trim()).filter(Boolean)) }); fieldEls.push({ item, k: f.k, el }); return el; }
      el = h('input', { 'data-sync': 1, type: f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text', placeholder: ph, class: f.mono ? 'mono' : '', autocomplete: 'off', spellcheck: 'false', list: lid, value: v, oninput: e => apply(e.target.value) });
      if (lid) { const dl = h('datalist', { id: lid }, f.list().map(x => h('option', { value: x }))); el = h('span', { style: 'display:contents' }, el, dl); fieldEls.push({ item, k: f.k, el: el.firstChild }); return el; }
    }
    fieldEls.push({ item, k: f.k, el }); return el;
  }
  const ic = (txt, title, cls, fn, dis) => h('button', { type: 'button', class: 'ib ' + (cls || ''), title, 'aria-label': title, disabled: dis, onclick: e => { e.preventDefault(); e.stopPropagation(); fn(); } }, txt);

  const vals = it => Object.keys(it).filter(k => k[0] !== '_').map(k => (it[k] && typeof it[k] === 'object' ? JSON.stringify(it[k]) : String(it[k]))).join(' ').toLowerCase();   // values only, not field names
  // o: {items, fields, layout:'row'|'card', blank(), noun, cols (row grid), title(item), sub(item), body(item)->node, filter}
  function listEditor(o) {
    const wrap = h('div', { class: 'list' }); let q = '';
    const items = o.items, fire = o.onList || (() => {});
    function move(i, d) { const j = i + d; if (j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; fire(); render(); changed(); }
    function remove(i) { items.splice(i, 1); fire(); render(); changed(); }
    const bar = o.filter ? h('div', { class: 'lbar' }, h('input', { type: 'search', placeholder: `Filter ${o.noun}s…`, oninput: e => { q = e.target.value.toLowerCase(); render(); } }), h('span', { class: 'count' }, `${items.length} total`)) : null;
    const box = h('div', { class: o.scroll ? 'scrollbox' : '' }), addBtn = h('button', { type: 'button', class: 'btn sm add', onclick: () => { if (bar) { q = ''; bar.querySelector('input').value = ''; } items.push(o.blank()); fire(); render(true); changed(); box.scrollTop = box.scrollHeight; } }, `+ Add ${o.noun}`);
    if (bar) wrap.append(bar); wrap.append(box, addBtn);
    function render(focusLast) {
      box.textContent = '';
      if (bar) bar.querySelector('.count').textContent = `${items.length} total`;
      const match = it => !q || vals(it).includes(q);
      if (o.layout === 'card') {
        items.forEach((it, i) => { if (match(it)) box.append(card(it, i)); });
      } else {
        if (items.length) box.append(h('div', { class: 'lrow lhead', style: `grid-template-columns:${o.cols} 96px` }, o.fields.map(f => h('span', {}, f.label)), h('span')));
        items.forEach((it, i) => { if (match(it)) box.append(h('div', { class: 'lrow', style: `grid-template-columns:${o.cols} 96px` },
          o.fields.map(f => control(it, f)), h('div', { class: 'acts' }, ic('↑', 'Move up', '', () => move(i, -1), i === 0), ic('↓', 'Move down', '', () => move(i, 1), i === items.length - 1), ic('✕', 'Delete', 'del', () => remove(i))))); });
      }
      if (!items.length) box.append(h('div', { class: 'empty' }, `No ${o.noun}s yet.`));
      if (q && !box.querySelector('.lrow:not(.lhead),details')) box.append(h('div', { class: 'empty' }, `Nothing matches “${q}”.`));
      if (focusLast) { const last = [...box.querySelectorAll(o.layout === 'card' ? ':scope > details' : '.lrow:not(.lhead)')].pop(); if (last) { if (last.tagName === 'DETAILS') last.open = true; const f = last.querySelector('input,select,textarea'); f && f.focus(); } }
    }
    function card(it, i) {
      const t = h('span', { class: 'ttl' }), s = h('span', { class: 'sub' });
      const upd = () => { t.textContent = o.title(it) || `(new ${o.noun})`; s.textContent = o.sub ? o.sub(it) : ''; };
      refreshers.push(upd); upd();
      const grid = h('div', { class: 'grid' }, o.fields.map(f => h('div', { class: 'f', style: `grid-column:span ${f.w || 6}` }, h('label', {}, f.label), control(it, f), f.hint ? h('span', { class: 'hint' }, f.hint) : null)));
      const d = h('details', { class: 'item', open: o.openFirst && i === 0 && items.length <= 1 },
        h('summary', {}, t, s, ic('↑', 'Move up', '', () => move(i, -1), i === 0), ic('↓', 'Move down', '', () => move(i, 1), i === items.length - 1), ic('✕', 'Delete', 'del', () => remove(i))),
        h('div', { class: 'body' }, grid, o.body ? o.body(it) : null));
      d.addEventListener('toggle', () => { if (d.open) [...d.parentElement.children].forEach(s => { if (s !== d && s.matches('details.item') && s.open) s.open = false; }); });
      return d;
    }
    render(); return wrap;
  }
  const cardBox = (title, help, ...kids) => h('section', { class: 'card' }, h('div', { class: 'card-title' }, title), help ? h('p', { class: 'help' }, help) : null, ...kids);
  const form = (obj, fields) => h('div', { class: 'grid' }, fields.map(f => h('div', { class: 'f', style: `grid-column:span ${f.w || 6}` }, h('label', {}, f.label), control(obj, f), f.hint ? h('span', { class: 'hint' }, f.hint) : null)));
  const NEEDS = () => [['client', 'Client'], ['date', 'Date'], ['rep', 'Rep code']];
  const storageOpts = () => draft.storages.filter(s => tr(s.key)).map(s => [tr(s.key), tr(s.key)]);

  // ---------- the Log buttons tab ----------
  const sample = { client: 'hul', date: (() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; })(), rep: 'D0037' };
  let cfgVer = -1, cfgMemo = null, ver = 0;
  const logsCfg = () => { if (cfgVer !== ver) { cfgMemo = logsOf(draft); cfgVer = ver; } return cfgMemo; };
  const TOKEN_HELP = { client: 'client id in lowercase (hul)', CLIENT: 'client id in uppercase (HUL)', date: 'date as dd-mm-yyyy', ymd: 'date as yyyymmdd', rep: 'rep code in uppercase' };
  function exampleText(b, key) {
    const cfg = logsCfg(), cb = cfg.buttons[draft.buttons.indexOf(b)]; if (!cb) return '';
    const miss = LogURL.needs(cfg, cb).filter(n => !tr(sample[n === 'rep' ? 'rep' : n])); if (miss.length) return `(fill in the ${miss.join(' and ')} in “Try it with”)`;
    try { const links = LogURL.linksFor(cfg, cb, { live: key === 'live', localEnv: key, client: sample.client, date: sample.date, rep: sample.rep }); return links.length ? links.map(l => l.url).join('\n') : 'Nothing opens here'; }
    catch (e) { return '…'; }
  }
  function storageSelect(b, key) {
    const sel = h('select', { onchange: e => { b.storage[key] = e.target.value; changed(); } }, h('option', { value: '' }, 'Choose…'), storageOpts().map(([v, l]) => h('option', { value: v }, l)));
    sel.value = b.storage[key] || ''; fieldEls.push({ item: b.storage, k: key, el: sel }); return sel;
  }
  function renderButtons(p) {
    const redrawAll = () => draft.buttons.forEach(b => b._redraw && b._redraw());
    p.append(cardBox('Try it with', 'Sample values used only to fill in the example links below (not saved). Try client sunem1 to see the Sun exception at work.',
      form(sample, [{ k: 'client', label: 'Client ID', w: 4, mono: true, ph: 'hul' }, { k: 'date', label: 'Date', w: 4, type: 'date' }, { k: 'rep', label: 'Rep code', w: 4, mono: true, ph: 'D0037' }])));
    p.append(cardBox('Local environments', 'The choices in the Environment drop-down when Live is off. Each button picks its storage for every environment below. “Open without checking” skips the file-exists check for every button there.',
      listEditor({ items: draft.envs, noun: 'environment', cols: '170px 1fr 190px', blank: () => ({ value: '', text: '', direct: false }), onList: redrawAll,
        fields: [{ k: 'value', label: 'Value', mono: true, ph: 'preENV',
          on: (it, nv, old) => { if (old && old !== nv) draft.buttons.forEach(b => { if (old in b.storage) { b.storage[nv] = b.storage[old]; delete b.storage[old]; } }); redrawAll(); } },
          { k: 'text', label: 'Label in the list', ph: 'PRE ENV', on: redrawAll }, { k: 'direct', label: 'Open without checking', type: 'check', text: 'Open without checking' }] })));
    const fileOpts = () => draft.buttons.filter(c => c.kind !== 'multi' && tr(c.id)).map(c => [tr(c.id), tr(c.label) || tr(c.id)]);
    const firstStore = () => (draft.storages[0] ? tr(draft.storages[0].key) : '');
    p.append(cardBox('Buttons', 'Each button appears on the Logs page. “Group” is the box it sits in (leave it empty for the top row). A button opens one file, or opens several other buttons at once.',
      listEditor({ items: draft.buttons, noun: 'button', layout: 'card',
        blank: () => { const st = { live: draft.storages.some(s => tr(s.key) === 'live') ? 'live' : firstStore() }; draft.envs.forEach(e => { if (tr(e.value)) st[tr(e.value)] = firstStore(); }); return { id: '', kind: 'file', label: '', group: draft.buttons.map(x => x.group).find(Boolean) || '', show: 'both', path: '', direct: false, opens: [], storage: st }; },
        title: b => tr(b.label), sub: b => (tr(b.group) || 'top row') + ' · ' + ({ both: 'Live and Local', live: 'Live only', local: 'Local only' }[b.show]) + ' · ' + (b.kind === 'multi' ? 'opens ' + b.opens.length + ' buttons' : tr(b.path)),
        fields: [{ k: 'label', label: 'Button text', w: 4, ph: 'API logs', on: (b, nv) => { if (!b._idTouched && (!tr(b.id) || b.id === slug(b._prev || ''))) b.id = slug(nv).replace(/-/g, '_'); b._prev = nv; } },
          { k: 'group', label: 'Group', w: 3, ph: 'Server', list: () => [...new Set(draft.buttons.map(b => tr(b.group)).filter(Boolean))], hint: 'Empty = top row' },
          { k: 'show', label: 'Shows on', w: 3, type: 'select', opts: () => [['both', 'Live and Local'], ['live', 'Live only'], ['local', 'Local only']], on: b => b._redraw && b._redraw() },
          { k: 'kind', label: 'Opens', w: 2, type: 'select', opts: () => [['file', 'One file'], ['multi', 'Several buttons']], on: b => b._redraw && b._redraw() },
          { k: 'id', label: 'ID', w: 12, mono: true, hint: 'Internal name, no spaces. Other buttons and exceptions refer to it.',
            on: (b, nv, old) => { b._idTouched = true; draft.buttons.forEach(o => { o.opens = o.opens.map(x => (x === old ? nv : x)); }); draft.rules.forEach(r => { r.buttons = r.buttons.map(x => (x === old ? nv : x)); }); } }],
        body: b => {
          const box = h('div'); const upd = () => {};
          const example = (label, key, control) => {
            const code = h('code', { class: 'ex' }); const u = () => { code.textContent = exampleText(b, key); }; refreshers.push(u); u();
            return h('div', { class: 'srow' }, h('span', { class: 'sl' }, label), control || h('span'), code);
          };
          b._redraw = () => {
            box.textContent = '';
            const keys = []; if (b.show !== 'local') keys.push(['live', 'Live']); if (b.show !== 'live') draft.envs.forEach(e => { if (tr(e.value)) keys.push([tr(e.value), tr(e.text) || tr(e.value)]); });
            if (b.kind === 'multi') {
              box.append(form(b, [{ k: 'opens', label: 'Opens these buttons, all at once', w: 12, type: 'checks', opts: fileOpts }]));
              box.append(h('div', { class: 'sec-title' }, 'Example (links it opens)'), h('div', { class: 'stor' }, keys.map(([k, l]) => example(l, k))));
              return;
            }
            const pathCtl = control(b, { k: 'path', mono: true, ph: '{client}/images/txnsgp/devicelog/{date}/{rep}.txt' });
            const chips = h('div', { class: 'chips' }, h('span', { class: 'hint' }, 'Insert:'), ['client', 'CLIENT', 'date', 'ymd', 'rep'].map(tk => h('button', { type: 'button', class: 'chipbtn', title: TOKEN_HELP[tk], onclick: () => {
              const i = pathCtl, s = i.selectionStart == null ? i.value.length : i.selectionStart, e = i.selectionEnd == null ? s : i.selectionEnd, ins = '{' + tk + '}';
              i.value = i.value.slice(0, s) + ins + i.value.slice(e); i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); i.setSelectionRange(s + ins.length, s + ins.length); } }, '{' + tk + '}')));
            box.append(h('div', { class: 'grid' }, h('div', { class: 'f', style: 'grid-column:span 12' }, h('label', {}, 'File path'), pathCtl, chips)),
              h('div', { class: 'grid' }, h('div', { class: 'f', style: 'grid-column:span 12' }, control(b, { k: 'direct', type: 'check', text: 'Open without checking the file exists first' }))));
            box.append(h('div', { class: 'sec-title' }, 'Storage and example link'), h('div', { class: 'stor' }, keys.map(([k, l]) => example(l, k, storageSelect(b, k)))));
          };
          b._redraw(); return box;
        } })));
  }

  // ---------- tabs ----------
  const TABS = [
    { g: 'Logs page', id: 'clients', label: 'Clients', page: '../../index.html', count: () => draft.live.length + draft.local.length,
      render: p => {
        p.append(h('div', { class: 'two' },
          cardBox('Live clients', 'Shown in the Client list when Live is on.',
            listEditor({ items: draft.live, noun: 'client', filter: true, scroll: true, cols: '110px 1fr', blank: () => ({ id: '', name: '' }),
              fields: [{ k: 'id', label: 'Client ID', mono: true, ph: 'hul' }, { k: 'name', label: 'Label in the list', ph: 'HUL (hul)' }] })),
          cardBox('Local clients', 'Shown when Live is off.',
            listEditor({ items: draft.local, noun: 'client', filter: true, scroll: true, cols: '110px 1fr', blank: () => ({ id: '', name: '' }),
              fields: [{ k: 'id', label: 'Client ID', mono: true, ph: 'uat' }, { k: 'name', label: 'Label in the list', ph: 'UAT (uat)' }] }))));
      } },
    { g: 'Logs page', id: 'storages', label: 'Storages', page: '../../index.html', count: () => draft.storages.length,
      render: p => p.append(cardBox('Storage accounts', 'Where the log files live. Buttons pick a storage by this name; the address is the blob storage URL without a trailing slash.',
        listEditor({ items: draft.storages, noun: 'storage', cols: '160px 1fr', blank: () => ({ key: '', url: '' }),
          fields: [{ k: 'key', label: 'Name', mono: true, ph: 'live',
            on: (it, nv, old) => { draft.buttons.forEach(b => Object.keys(b.storage).forEach(k => { if (b.storage[k] === old) b.storage[k] = nv; })); draft.rules.forEach(r => { if (r.storage === old) r.storage = nv; }); } },
            { k: 'url', label: 'Address', mono: true, ph: 'https://account.blob.core.windows.net' }] }))) },
    { g: 'Logs page', id: 'buttons', label: 'Log buttons', page: '../../index.html', count: () => draft.buttons.length, render: renderButtons },
    { g: 'Logs page', id: 'rules', label: 'Exceptions', page: '../../index.html', count: () => draft.rules.length,
      render: p => {
        const fileBtns = () => draft.buttons.filter(b => b.kind !== 'multi' && tr(b.id)).map(b => [tr(b.id), tr(b.label) || tr(b.id)]);
        p.append(cardBox('Exceptions for certain clients', 'For the clients you list, a button can use a different storage and/or skip the “file found?” check. Example: the Sun clients keep their iOS and Android logs in the Sun storage. Check the result in the example links on the Log buttons tab (type the client in “Try it with”).',
          listEditor({ items: draft.rules, noun: 'exception', layout: 'card', blank: () => ({ name: '', clients: [], on: 'both', buttons: [], storage: '', skipCheck: false }),
            title: r => tr(r.name), sub: r => (r.clients.join(', ') || 'no clients') + ' · ' + ({ live: 'Live', local: 'Local', both: 'Live and Local' }[r.on]),
            fields: [{ k: 'name', label: 'Name (just for you)', w: 12, ph: 'Sun clients use the Sun storage' },
              { k: 'clients', label: 'Client IDs', w: 6, type: 'csv', mono: true, ph: 'sunem1, sunem3', hint: 'Separate with commas.' },
              { k: 'on', label: 'When', w: 3, type: 'select', opts: () => [['live', 'Live'], ['local', 'Local'], ['both', 'Live and Local']] },
              { k: 'storage', label: 'Use storage', w: 3, type: 'select', opts: () => [['', 'Keep the button’s own'], ...storageOpts()] },
              { k: 'buttons', label: 'Applies to these buttons', w: 9, type: 'checks', opts: fileBtns, hint: 'None ticked = all buttons.' },
              { k: 'skipCheck', label: 'File check', w: 3, type: 'check', text: 'Skip the file check' }] })));
      } },
    { g: 'Native Logs page', id: 'native', label: 'Backend & types', page: '../native-logs/index.html', count: () => draft.native.types.length,
      render: p => {
        p.append(cardBox('Backend addresses', 'The Node service the Native Logs page calls.',
          form(draft.native, [{ k: 'liveSearch', label: 'Live · search logs', w: 6, mono: true }, { k: 'liveModule', label: 'Live · module list', w: 6, mono: true },
            { k: 'localSearch', label: 'Local · search logs', w: 6, mono: true }, { k: 'localModule', label: 'Local · module list', w: 6, mono: true },
            { k: 'maxPages', label: 'Max pages to load', w: 3, type: 'number', hint: 'Loading pauses after this many pages.' }])));
        p.append(cardBox('Log types', '“UTC day” sends the day as an IST start/end converted to UTC (like web logs). “Plain date” sends yyyy-mm-dd.',
          listEditor({ items: draft.native.types, noun: 'type', cols: '1fr 1fr 180px', blank: () => ({ value: '', label: '', range: 'date' }),
            fields: [{ k: 'value', label: 'Value sent to the server', mono: true, ph: 'web_cp3' }, { k: 'label', label: 'Label', ph: 'web_cp3' },
              { k: 'range', label: 'Date format', type: 'select', opts: () => [['utc', 'UTC day (IST)'], ['date', 'Plain date']] }] })));
        p.append(h('p', { class: 'hint' }, 'The Native Logs client list is shared with the Logs page — edit it under Logs page › Clients.'));
      } },
    { g: 'Other pages', id: 'links', label: 'Important Links', page: '../links/index.html', count: () => draft.links.reduce((n, s) => n + s.items.length, 0),
      render: p => p.append(cardBox('Sections', 'Each section is a group on the Important Links page. “Open” sections have an Open button; “Copy” sections show the link and a Copy button. Leave the address empty to show “No link yet”.',
        listEditor({ items: draft.links, noun: 'section', layout: 'card', blank: () => ({ id: '', title: '', kind: 'open', items: [] }),
          title: s => tr(s.title), sub: s => `${s.items.length} link${s.items.length === 1 ? '' : 's'} · ${s.kind === 'copy' ? 'copy' : 'open'}`,
          fields: [{ k: 'title', label: 'Section title', w: 6, on: (s, nv) => { if (!s._idTouched && (!tr(s.id) || s.id === slug(s._prev || ''))) { s.id = slug(nv); } s._prev = nv; } },
            { k: 'kind', label: 'Button', w: 3, type: 'select', opts: () => [['open', 'Open link'], ['copy', 'Copy link']] },
            { k: 'id', label: 'ID', w: 3, mono: true, hint: 'Short, no spaces.', on: s => { s._idTouched = true; } }],
          body: s => h('div', {}, h('div', { class: 'sec-title' }, 'Links'),
            listEditor({ items: s.items, noun: 'link', cols: '1.1fr 1.2fr 1.6fr', blank: () => ({ name: '', note: '', url: '' }),
              fields: [{ k: 'name', label: 'Name' }, { k: 'note', label: 'Note' }, { k: 'url', label: 'Address', mono: true, ph: 'https://…' }],
              onList: () => refreshers.forEach(r => r()) })) }))) },
    { g: 'Other pages', id: 'builds', label: 'Native Builds', page: '../builds/index.html', count: () => draft.builds.length,
      render: p => p.append(cardBox('Apps and builds', 'Add an app, then an environment (QC, PRE, UAT…) for it, and fill in the version, download link and what is new for iOS and Android. “Updated” is set to now whenever you change a platform.',
        listEditor({ items: draft.builds, noun: 'app', layout: 'card', openFirst: true, blank: () => ({ id: '', name: '', bundleId: '', description: '', icon: '', environments: [] }),
          title: a => tr(a.name), sub: a => `${a.environments.length} environment${a.environments.length === 1 ? '' : 's'}`,
          fields: [{ k: 'name', label: 'App name', w: 4, on: (a, nv) => { if (!a._idTouched && (!tr(a.id) || a.id === slug(a._prev || ''))) a.id = slug(nv); a._prev = nv; } },
            { k: 'id', label: 'ID', w: 3, mono: true, hint: 'Lowercase, no spaces.', on: a => { a._idTouched = true; } },
            { k: 'bundleId', label: 'Bundle ID', w: 5, mono: true, ph: 'com.company.app' },
            { k: 'description', label: 'Description', w: 8 }, { k: 'icon', label: 'Icon image address (optional)', w: 4, mono: true }],
          body: a => h('div', {}, h('div', { class: 'sec-title' }, 'Environments'),
            listEditor({ items: a.environments, noun: 'environment', layout: 'card',
              blank: () => ({ name: '', ios: { version: '', url: '', updated: '', description: [] }, android: { version: '', url: '', updated: '', description: [] } }),
              title: e => tr(e.name), sub: e => `iOS ${tr(e.ios.version) || '—'} · Android ${tr(e.android.version) || '—'}`,
              fields: [{ k: 'name', label: 'Environment', w: 12, ph: 'QC' },
                { k: 'ios.version', label: 'iOS version', w: 3, mono: true, touch: e => { e.ios.updated = new Date().toISOString().slice(0, 19); } },
                { k: 'ios.url', label: 'iOS download address', w: 9, mono: true, ph: 'itms-services://?action=download-manifest&url=…', touch: e => { e.ios.updated = new Date().toISOString().slice(0, 19); } },
                { k: 'ios.description', label: 'iOS what’s new (one per line)', w: 12, type: 'lines', touch: e => { e.ios.updated = new Date().toISOString().slice(0, 19); } },
                { k: 'android.version', label: 'Android version', w: 3, mono: true, touch: e => { e.android.updated = new Date().toISOString().slice(0, 19); } },
                { k: 'android.url', label: 'Android download address', w: 9, mono: true, ph: 'https://…/app.apk', touch: e => { e.android.updated = new Date().toISOString().slice(0, 19); } },
                { k: 'android.description', label: 'Android what’s new (one per line)', w: 12, type: 'lines', touch: e => { e.android.updated = new Date().toISOString().slice(0, 19); } }],
              onList: () => refreshers.forEach(r => r()) })) }))) }
  ];

  function renderNav() {
    const side = $('side'); side.textContent = ''; let g = '';
    TABS.forEach(t => {
      if (t.g !== g) { g = t.g; side.append(h('h4', {}, g)); }
      side.append(h('button', { type: 'button', class: 'tab' + (t.id === tabId ? ' active' : ''), 'data-tab': t.id, onclick: () => go(t.id) }, h('span', {}, t.label),
        h('span', { class: 'n' }, t.count()), h('span', { class: 'err', hidden: true })));
    });
  }
  function go(id) {
    const t = TABS.find(x => x.id === id) || TABS[0]; tabId = t.id; history.replaceState(null, '', '#' + tabId);
    fieldEls.length = 0; refreshers.length = 0;
    const p = $('panel'); p.textContent = ''; t.render(p);
    $('openPage').href = t.page; $('openPage').textContent = 'View ' + (t.g === 'Logs page' ? 'Logs' : t.label) + ' page ↗';
    renderNav(); check(); paint();
  }

  // ---------- save / discard / backup ----------
  function save() {
    check();
    if (errs.length) { const e = errs[0]; reveal(); toast(`Fix ${errs.length} problem${errs.length > 1 ? 's' : ''} first (marked in red).`); paint(); return; }
    const out = fromDraft(draft), def = S.defaults(), saved = {};
    ['logs', 'nativeLog', 'links', 'builds'].forEach(k => { if (JSON.stringify(out[k]) !== JSON.stringify(def[k])) saved[k] = out[k]; });
    try { Object.keys(saved).length ? S.save(saved) : S.clear(); } catch (e) { return toast('This browser blocked saving (private window or storage full).'); }
    load(); go(tabId); toast('Saved in this browser. Open the page to see it.', true);
  }
  function discard() { load(); go(tabId); toast('Changes discarded', true); }
  function exportJson() {
    check(); const blob = new Blob([JSON.stringify(fromDraft(draft), null, 2)], { type: 'application/json' }), a = h('a', { href: URL.createObjectURL(blob), download: 'user-logs-data.json' });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function importJson(file) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const o = JSON.parse(r.result); if (!o || !o.logs || !o.nativeLog || !Array.isArray(o.links) || !Array.isArray(o.builds)) throw new Error('missing parts');
        draft = toDraft(o); dirty = true; go(tabId); toast('File loaded. Review it, then press Save changes.', true);
      } catch (e) { toast('That file is not a valid export (' + e.message + ').'); }
    };
    r.readAsText(file);
  }
  const GROUP = { clients: 'logs', storages: 'logs', buttons: 'logs', rules: 'logs', native: 'nativeLog', links: 'links', builds: 'builds' };
  function resetSection() {
    const key = GROUP[tabId], names = { logs: 'the Logs page data (clients, storages, buttons, exceptions)', nativeLog: 'the Native Logs data', links: 'the Important Links', builds: 'the Native Builds data' };
    if (!confirm(`Reset ${names[key]} to the built-in defaults? Nothing changes until you press Save changes (Discard undoes the reset).`)) return;
    // rebuild the draft from defaults for this section only, keep other unsaved edits
    const fresh = toDraft({ ...effective(), ...{ [key]: S.defaults()[key] } }), keep = { logs: ['live', 'local', 'storages', 'envs', 'buttons', 'rules'], nativeLog: ['native'], links: ['links'], builds: ['builds'] }[key];
    keep.forEach(k => { draft[k] = fresh[k]; }); baseline = null; dirty = true; go(tabId); toast('Section reset. Press Save changes to apply, or Discard to undo.', true);
  }

  $('gotoBtn').addEventListener('click', reveal);
  $('saveBtn').addEventListener('click', save);
  $('discardBtn').addEventListener('click', discard);
  $('exportBtn').addEventListener('click', exportJson);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', e => { if (e.target.files[0]) importJson(e.target.files[0]); e.target.value = ''; });
  $('resetBtn').addEventListener('click', resetSection);
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (dirty) save(); } });

  load(); go(tabId);
})();
