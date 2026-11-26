// Builds the log links. The Logs page and the Admin preview both use this file, so they always agree.
// A button is {id, kind:'file'|'multi', label, group, show:'live'|'local'|'both', path, storage:{live, <env>:...}, direct, opens:[ids]}.
(function (W) {
  const NEED = { client: 'client', CLIENT: 'client', date: 'date', ymd: 'date', rep: 'rep' };
  const dmy = d => { const p = String(d || '').split('-'); return p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : d || ''; };
  const ymd = d => { const p = String(d || '').split('-'); return p.length === 3 ? p.join('') : d || ''; };
  // s = { live, localEnv, client, date (yyyy-mm-dd), rep }
  function tokens(s) {
    const client = encodeURIComponent(s.client || '').toLowerCase();
    return { client, CLIENT: client.toUpperCase(), date: dmy(s.date), ymd: ymd(s.date), rep: encodeURIComponent(String(s.rep || '').toUpperCase()) };
  }
  const fill = (tpl, k) => String(tpl || '').replace(/\{(\w+)\}/g, (_, n) => (n in k ? k[n] : '{' + n + '}'));
  const needsOf = path => [...new Set([...String(path || '').matchAll(/\{(\w+)\}/g)].map(m => NEED[m[1]]).filter(Boolean))];
  const byId = (C, id) => C.buttons.find(b => b.id === id);
  function needs(C, b) {
    if (b.kind !== 'multi') return needsOf(b.path);
    return [...new Set((b.opens || []).map(id => byId(C, id)).filter(Boolean).flatMap(c => needsOf(c.path)))];
  }
  const visible = (b, live) => !b.show || b.show === 'both' || b.show === (live ? 'live' : 'local');
  // an exception rule applies when the client, the mode (Live/Local) and the button all match
  function ruleHits(r, b, client, live) {
    return (r.clients || []).map(x => String(x).toLowerCase()).includes(client) && (!r.on || r.on === 'both' || r.on === (live ? 'live' : 'local')) && (!(r.buttons || []).length || r.buttons.includes(b.id));
  }
  function urlFor(C, b, s) {
    const k = tokens(s), key = s.live ? 'live' : s.localEnv;
    let store = (b.storage || {})[key], direct = !!b.direct;
    if (!s.live) { const env = C.localEnvs.find(e => e.value === s.localEnv) || C.localEnvs[0]; if (env && env.direct) direct = true; }
    (C.rules || []).forEach(r => { if (ruleHits(r, b, k.client, !!s.live)) { if (r.storage) store = r.storage; if (r.skipCheck) direct = true; } });
    const base = C.storages[store];
    return { url: (base == null ? '(no storage chosen)' : base) + '/' + fill(b.path, k), direct };
  }
  const linksFor = (C, b, s) => (b.kind === 'multi' ? (b.opens || []).map(id => byId(C, id)).filter(c => c && c.kind !== 'multi' && visible(c, !!s.live)) : [b]).map(c => urlFor(C, c, s));
  W.LogURL = { NEED, tokens, fill, needsOf, needs, visible, urlFor, linksFor, ruleHits };
})(window);
