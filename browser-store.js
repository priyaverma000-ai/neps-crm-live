'use strict';
/* GitHub Pages cannot run PHP or a database, so this copy of the CRM keeps its records in the visitor's own browser. */
(() => {
  const KEY = 'neps-crm-demo', subs = [];
  const clone = v => JSON.parse(JSON.stringify(v));
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) ? merge(isObj(o[k]) ? o[k] : {}, b[k]) : b[k]; return o; };

  function samples() {
    const by = Date.now() - SAMPLES_AT;
    const move = v => typeof v === 'number' && v > 1e12 ? v + by : Array.isArray(v) ? v.map(move) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, move(x)])) : v;
    return move(SAMPLES);
  }
  // Read before every change, so two open tabs do not undo each other's work.
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  function put(docs) {
    try { localStorage.setItem(KEY, JSON.stringify(docs)); }
    catch { throw Object.assign(new Error('Browser storage is full or blocked'), { code: 'quota_exceeded' }); }
  }

  const snap = (docs, name) => {
    const found = Object.keys(docs).filter(k => k.startsWith(name + '/')).map(k => ({ id: k.slice(name.length + 1), exists: true, data: () => docs[k] }));
    return { docs: found, size: found.length, metadata: { fromCache: false } };
  };
  const tell = name => subs.filter(s => !name || s.name === name).forEach(s => setTimeout(() => s.use(snap(read(), s.name))));
  const change = (path, edit) => { const docs = read(); edit(docs); put(docs); tell(path.split('/')[0]); };
  const doc = path => ({
    id: path.split('/')[1], path,
    async set(v) { change(path, d => { d[path] = clone(v); }); },
    async update(v) { change(path, d => { if (!d[path]) throw Object.assign(new Error('This record no longer exists'), { code: 'not_found' }); d[path] = merge(d[path], clone(v)); }); },
    async delete() { change(path, d => { delete d[path]; }); }
  });
  const newId = () => [...crypto.getRandomValues(new Uint8Array(10))].map(n => n.toString(36).padStart(2, '0')).join('');
  const db = { doc, collection: name => ({ doc: id => doc(name + '/' + (id || newId())), onSnapshot(use) { subs.push({ name, use }); setTimeout(() => use(snap(read(), name))); } }) };

  const user = { id: async () => 'me', canEdit: async () => true, can: async () => true, profiles: async () => ({ me: { name: 'You' } }) };
  const downloads = { async save({ filename, data }) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' })); a.download = filename;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } };

  addEventListener('storage', e => { if (e.key === KEY || e.key === null) tell(); });
  let works = true; try { if (localStorage.getItem(KEY) === null) put(samples()); } catch { works = false; }
  window.claude = { use: async name => ({ db: works ? db : null, user, downloads })[name] ?? null };

  document.getElementById('local-reset').onclick = e => {
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Click again to delete everything and start over'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Start again with the samples'; }, 5000); return; }
    put(samples()); location.reload();
  };
})();
