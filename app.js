'use strict';
/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const DAY = 864e5, sum = (a, f) => a.reduce((n, x) => n + (f(x) ? 1 : 0), 0);
const midnight = (t = Date.now(), add = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + add); return +d; };
const localInput = t => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const clock = t => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
function when(t) {
  const n = Math.round((midnight(t) - midnight()) / DAY), d = new Date(t);
  return (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })) + ', ' + clock(t);
}
function duration(ms) {
  if (ms == null) return '—';
  const m = Math.round(ms / 6e4);
  return m < 1 ? 'under 1 min' : m < 60 ? m + ' min' : m < 2880 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') : Math.round(m / 1440) + ' days';
}
const opts = (list, sel, blank) => (blank != null ? `<option value="">${esc(blank)}</option>` : '') + (Array.isArray(list) ? list.map(v => [v, v]) : Object.entries(list)).map(([k, v]) => `<option value="${esc(k)}"${String(k) === String(sel ?? '') ? ' selected' : ''}>${esc(v)}</option>`).join('');
const field = (id, label, control, cls = '', hint = '') => `<div class="field ${cls}"><label for="${id}">${label}</label>${control}${hint ? `<small>${hint}</small>` : ''}</div>`;
const input = (id, label, v = '', attr = '', cls = '', hint = '') => field(id, label, `<input id="${id}" name="${id}" value="${esc(v)}" ${attr}>`, cls, hint);
const select = (id, label, html, attr = '', cls = '') => field(id, label, `<select id="${id}" name="${id}" ${attr}>${html}</select>`, cls);
const area = (id, label, v = '', attr = '', cls = '', hint = '') => field(id, label, `<textarea id="${id}" name="${id}" ${attr}>${esc(v)}</textarea>`, cls, hint);
const check = (id, label, on) => `<label class="check"><input type="checkbox" id="${id}" name="${id}"${on ? ' checked' : ''}><span>${label}</span></label>`;
const pill = s => `<span class="pill s-${esc(s)}">${esc(STAGES[s] || s)}</span>`;
const avatar = n => `<span class="avatar" aria-hidden="true">${esc((n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase())}</span>`;
const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/** 98111 44455, 098111-44455 and +91 98111 44455 are the same parent */
function phone(v) {
  const raw = String(v ?? '').trim(); let d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (raw.startsWith('+')) return '+' + d;
  d = d.replace(/^0+/, '');
  return d.length === 10 ? '+91' + d : '+' + d;
}
const phoneOk = p => /^\+[1-9]\d{8,14}$/.test(p) && !p.startsWith('+91000');

/* ---------- data ---------- */
const S = { leads: new Map(), cfg: { ...DEFAULTS }, staff: {}, tpl: {}, rules: {}, links: {}, kb: {}, hasKb: false, names: {}, me: null, admin: false, canWrite: true, ready: false };
let db, downloads, user;
const all = () => [...S.leads.values()];
/* An editor can look at the CRM as one counsellor. Someone else who has chosen their name always sees it that way. */
const linked = () => S.links[S.me]?.staff || '';
const viewAs = () => { const k = S.admin ? store.get('crm-view') || '' : linked(); return S.staff[k] && S.staff[k].active !== false ? k : ''; };
const boss = () => S.admin && !viewAs();
const mayOpen = l => !viewAs() || l.owner === viewAs() || !S.staff[l.owner];
const leads = () => all().filter(mayOpen);
const title = l => l.student || l.parent || l.phone || l.email || 'Unnamed enquiry';
const merged = (base, over) => Object.fromEntries(Object.entries({ ...base, ...over }).filter(([, v]) => !v.deleted));
const templates = () => merged(TEMPLATES, S.tpl), rules = () => merged(RULES, S.rules);
const activeStaff = () => Object.entries(S.staff).filter(([, s]) => s.active !== false).sort((a, b) => a[1].name.localeCompare(b[1].name));
const staffOpts = () => Object.fromEntries(activeStaff().map(([k, s]) => [k, s.name]));
const mine = () => viewAs() || linked();
const by = () => ({ ...(S.me && { by: S.me }), ...(mine() && { staff: mine() }) });
const who = uid => S.staff[S.links[uid]?.staff]?.name || S.names[uid] || (uid === S.me ? 'You' : uid ? 'Team member' : '');
const closed = l => l.stage === 'admitted' || l.stage === 'lost';
const overdue = l => l.followup && l.followup < Date.now();
const waiting = l => !l.firstAt && l.stage === 'new';
const branchList = () => S.cfg.branches || [];
const sourceList = () => [...new Set([...S.cfg.sources, ...all().map(l => l.source).filter(Boolean)])].sort();

function toast(text, href, bad) {
  const n = document.createElement(href ? 'a' : 'span'); n.textContent = text; if (href) n.href = href; if (bad) n.style.background = 'var(--bad)';
  $('#toasts').append(n); while ($('#toasts').children.length > 2) $('#toasts').firstChild.remove(); setTimeout(() => n.remove(), href ? 12000 : bad ? 8000 : 3000);
}
const WHY = { quota_exceeded: 'The database is full. Delete old leads, then try again.', invalid_argument: 'You do not have permission to change this. Ask the owner to give you more access.', revoked: 'The connection to the database was lost. Reload the page.' };
const pause = ms => new Promise(r => setTimeout(r, ms));
const lines = new Map(); // one write at a time per document
function write(path, data, how = 'update') {
  const run = async () => {
    const ref = db.doc(path);
    for (let i = 0; ; i++) {
      try { return await (how === 'delete' ? ref.delete() : ref[how](data)); }
      catch (e) { if (i < 5 && ['unavailable', 'resource_exhausted'].includes(e.code)) { await pause(700 * 2 ** i + Math.random() * 400); continue; } throw e; }
    }
  };
  const p = (lines.get(path) || Promise.resolve()).catch(() => {}).then(run);
  lines.set(path, p); return p;
}
async function save(path, data, how, ok) {
  if (!db) { toast('Not saved: the database is not connected.', null, true); return false; }
  try { await write(path, data, how); if (ok) toast(ok); return true; }
  catch (e) { console.error(e); toast('Not saved. ' + (WHY[e.code] || 'Please check your connection and try again.'), null, true); return false; }
}
const entry = (type, heading, text = '') => ({ [newKey()]: { at: Date.now(), type, title: heading, ...(text && { text }), ...by() } });
const note = (id, patch, type, heading, text, ok) => save('leads/' + id, { ...patch, log: entry(type, heading, text) }, 'update', ok);

/* The counsellor for the branch who has waited longest for a lead */
function pickCounsellor(branch) {
  if (S.cfg.autoAssign === false) return '';
  const team = activeStaff().filter(([, s]) => s.receives !== false), fit = team.filter(([, s]) => !s.branch || !branch || s.branch === branch);
  const last = {}; all().forEach(l => { if (l.owner) last[l.owner] = Math.max(last[l.owner] || 0, l.assignedAt || l.created); });
  return (fit.length ? fit : team).sort((a, b) => (last[a[0]] || 0) - (last[b[0]] || 0))[0]?.[0] || '';
}
/* Automations put messages in the Messages list, ready for one click */
function jobs(l, trigger) {
  const out = {};
  for (const [id, r] of Object.entries(rules())) {
    const t = templates()[r.template];
    if (!r.active || r.trigger !== trigger || !t || (trigger !== 'created' && r.disposition !== l.disposition)) continue;
    if (t.channel === 'whatsapp' ? !l.waConsent || !l.phone : !l.email) continue;
    const at = trigger === 'before' ? (l.followup ? l.followup - r.minutes * 6e4 : 0) : Date.now() + r.minutes * 6e4;
    if (at && !(trigger === 'before' && l.followup < Date.now())) out[id + '-' + newKey()] = { rule: r.name, tpl: r.template, at, trigger, ...(r.onlyNew && { onlyNew: true }) };
  }
  return out;
}
const pending = l => Object.entries(l.todo || {}).filter(([, t]) => t && !t.done && !(t.onlyNew && l.firstAt));
const clearJobs = (l, only) => Object.fromEntries(pending(l).filter(([, t]) => !only || t.trigger === only).map(([k]) => [k, null]));

/** "Anita Rao", "Ms. Anita" or her phone number. Empty if that is nobody, or could be two people. */
function findCounsellor(name) {
  const norm = s => String(s || '').toLowerCase().replace(/^\s*(mr|mrs|ms|miss|dr)\b\.?/, '').replace(/\(sample\)/, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim(), n = norm(name), p = phone(name);
  if (!n) return '';
  const only = f => { const x = activeStaff().filter(f); return x.length === 1 ? x[0][0] : ''; }, full = activeStaff().filter(([, s]) => norm(s.name) === n);
  return full.length ? (full.length === 1 ? full[0][0] : '') : /\d{8}/.test(p) ? only(([, s]) => s.phone === p) : only(([, s]) => norm(s.name).split(' ')[0] === n);
}
/** @returns {{id, repeat}} A second enquiry for the same child joins the first lead */
async function addLead(f, quiet) {
  const named = findCounsellor(f.counsellor), asked = String(f.counsellor || '').trim(); f = { ...f }; delete f.counsellor; if (named) f.owner = named;
  const p = phone(f.phone), now = Date.now(), email = String(f.email || '').trim().toLowerCase();
  const same = (a, b) => !a || !b || a.toLowerCase() === b.toLowerCase();
  const old = (p || email) && all().find(l => (p ? l.phone === p : l.email === email) && same(l.student, f.student || ''));
  if (old) {
    const patch = { enquiries: (old.enquiries || 1) + 1, alerted: now, ack: null, log: entry('repeat', 'Enquired again from ' + f.source, f.message) };
    for (const k of ['parent', 'student', 'email', 'grade', 'branch', 'city']) if (!old[k] && f[k]) patch[k] = f[k];
    if (old.stage === 'lost') Object.assign(patch, { stage: 'new', disposition: '', firstAt: null });
    if (!S.staff[old.owner] || S.staff[old.owner].active === false) Object.assign(patch, { owner: named || pickCounsellor(old.branch || f.branch), assignedAt: now });
    await write('leads/' + old.id, patch); return { id: old.id, repeat: true };
  }
  const ref = db.collection('leads').doc();
  const l = { parent: '', student: '', phone: p, altPhone: phone(f.altPhone), email, grade: '', branch: '', school: '', city: '', message: '', campaign: '', source: 'Phone call', priority: 'warm', ...Object.fromEntries(Object.entries(f).filter(([k, v]) => !['phone', 'altPhone', 'email', 'owner'].includes(k) && v !== undefined)),
    stage: 'new', rank: 0, disposition: '', attempts: 0, enquiries: 1, created: f.created || now, alerted: now, ack: quiet ? now : null, followup: null, firstAt: null };
  l.owner = f.owner === 'auto' || f.owner === undefined ? pickCounsellor(l.branch) : f.owner; l.assignedAt = now;
  l.todo = quiet ? {} : jobs(l, 'created');
  l.log = entry('created', 'Enquiry received from ' + l.source, l.message);
  if (S.staff[l.owner]) Object.assign(l.log, entry('assign', 'Assigned to ' + S.staff[l.owner].name, (named ? 'Named in the file' : f.owner && f.owner !== 'auto' ? 'Chosen by hand' : 'Next in turn') + (asked && !named ? `. The file named "${asked}", who is not in the team` : '')));
  await write('leads/' + ref.id, l, 'set');
  S.leads.has(ref.id) || S.leads.set(ref.id, { ...l, id: ref.id });
  return { id: ref.id };
}
function fill(text, l) {
  const v = { parent_name: l.parent || 'Parent', student_name: l.student || 'your child', grade: l.grade || 'the grade you asked about', school_name: S.cfg.name, school_phone: S.staff[l.owner]?.phone || S.cfg.phone || 'the school office', counsellor_name: S.staff[l.owner]?.name || 'A counsellor',
    followup_date: l.followup ? new Date(l.followup).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }) : 'the agreed date', followup_time: l.followup ? clock(l.followup) : 'the agreed time' };
  return text.replace(/\{\{(\w+)\}\}/g, (m, k) => v[k] ?? m);
}
const waLink = (l, text) => `https://wa.me/${l.phone.replace(/\D/g, '')}${text ? '?text=' + encodeURIComponent(text) : ''}`;
const mailLink = (l, subject, text) => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(l.email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;

/* ---------- views ---------- */
let F = { days: '30' }, L = {}, page = 1, picked = new Set(), stale = false, talk = 'note';
const NAV = [['dashboard', 'chart', 'Dashboard'], ['leads', 'users', 'Leads'], ['followups', 'clock', 'Follow-ups'], ['messages', 'chat', 'Messages'], ['ask', 'ask', 'Ask me'], ['sync', 'sync', 'WhatsApp and email'], ['team', 'team', 'Team'], ['sources', 'plug', 'Lead sources'], ['setup', 'gear', 'Setup']];
const due = () => leads().flatMap(l => pending(l).map(([key, t]) => ({ l, key, t }))).filter(x => templates()[x.t.tpl]).sort((a, b) => a.t.at - b.t.at);
const route = () => { const h = decodeURIComponent(location.hash.slice(1)) || 'dashboard'; return h.startsWith('lead-') ? ['lead', h.slice(5)] : h.startsWith('person-') ? ['person', h.slice(7)] : VIEWS[h] && !(viewAs() && MANAGE.includes(h)) ? [h] : ['dashboard']; };
const MANAGE = ['team', 'sources', 'setup'];

function chrome() {
  const [r] = route(), list = leads(), n = { leads: sum(list, waiting), followups: sum(list, l => overdue(l) && !closed(l)), messages: due().filter(x => x.t.at <= Date.now()).length };
  $('#nav').innerHTML = NAV.filter(x => !(viewAs() && MANAGE.includes(x[0]))).map(([k, i, t]) => `<a href="#${k}"${r === k || (r === 'lead' && k === 'leads') || (r === 'person' && k === 'dashboard') ? ' aria-current="page"' : ''}>${icon(i)}${t}${n[k] ? `<em class="count${k === 'leads' ? ' hot' : ''}">${n[k]}</em>` : ''}</a>`).join('');
  $('#org').textContent = S.cfg.name;
  const name = S.staff[viewAs()]?.name || who(S.me) || 'You'; $('#me').innerHTML = avatar(name) + `<span><b>${esc(name)}</b><small>${boss() ? 'Admin' : viewAs() ? 'Counsellor' : 'My profile'}</small></span>`;
  const v = $('#viewas'); v.hidden = !S.admin || !activeStaff().length;
  if (document.activeElement !== $('select', v)) $('select', v).innerHTML = opts(staffOpts(), viewAs(), 'Admin: everything');
}
function render() {
  if (!S.ready) return;
  const [r, id] = route(); stale = false; chrome();
  $('#main').innerHTML = VIEWS[r](id);
  $$('.line').forEach(chart); if (r === 'leads') bulkBar();
}
const busy = () => { const a = document.activeElement; return $('#main').contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName) || $$('#main form[data-form]').some(f => f.dataset.dirty); };
/* New data never wipes what someone is typing: the page catches up once they finish */
function changed() { if (!S.ready) return; chrome(); alarm(); if (busy()) stale = true; else render(); }

const VIEWS = {
  ...MORE,
  dashboard() {
    if (viewAs()) return person(viewAs(), true);
    const days = +F.days, from = midnight(Date.now(), 1 - days), prev = midnight(Date.now(), 1 - 2 * days);
    const base = leads().filter(l => (!F.source || l.source === F.source) && (!F.branch || l.branch === F.branch) && (!F.owner || l.owner === F.owner)), set = base.filter(l => l.created >= from), total = set.length;
    const before = sum(base, l => l.created >= prev && l.created < from), won = sum(set, l => l.stage === 'admitted'), wait = sum(set, waiting), late = sum(base, l => overdue(l) && !closed(l));
    const resp = set.filter(l => l.firstAt).map(l => l.firstAt - l.created).sort((a, b) => a - b), median = resp.length ? (resp[(resp.length - 1) >> 1] + resp[resp.length >> 1]) / 2 : null;
    const unit = days <= 31 ? 'day' : days <= 92 ? 'week' : 'month', bucket = t => { const d = new Date(midnight(t)); if (unit === 'week') d.setDate(d.getDate() - (d.getDay() + 6) % 7); if (unit === 'month') d.setDate(1); return +d; };
    const b = new Map(); for (let t = from; t <= Date.now(); t = midnight(t, 1)) b.set(bucket(t), 0); set.forEach(l => b.set(bucket(l.created), (b.get(bucket(l.created)) || 0) + 1));
    const pts = [...b].map(([t, n]) => ({ label: new Date(t).toLocaleDateString('en-IN', unit === 'month' ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }), n }));
    const group = key => Object.entries(set.reduce((o, l) => { const k = key(l); (o[k] ??= []).push(l); return o; }, {})).sort((x, y) => y[1].length - x[1].length).slice(0, 8);
    const bars = (rows, go) => { const max = Math.max(1, ...rows.map(r => r[1].length)); return `<ul class="bars">${rows.map(([k, v]) => `<li><a href="#leads" data-go="${esc(JSON.stringify(go(k)))}"><span class="bl">${esc(k)}</span><span class="bt"><i style="width:${100 * v.length / max}%"></i></span><b>${v.length}</b></a></li>`).join('')}</ul>`; };
    const src = group(l => l.source), disp = group(l => l.disposition || 'Not contacted yet'), none = '<p class="empty">No enquiries in this period.</p>', delta = before ? Math.round(100 * (total - before) / before) : null, fromDay = localInput(from).slice(0, 10), keep = { from: fromDay, source: F.source, branch: F.branch, owner: F.owner };
    const steps = [['Enquired', total], ...[['Spoken to', 2], [STAGES.qualified, 3], [STAGES.visit, 4], [STAGES.application, 5], [STAGES.admitted, 6]].map(([n, r]) => [n, sum(set, l => (l.rank || 0) >= r)])];
    const people = Object.entries(S.staff).map(([k, s]) => [k, s.name, set.filter(l => l.owner === k)]).filter(x => x[2].length || (S.staff[x[0]].active !== false && (!F.owner || F.owner === x[0]))).sort((a, c) => c[2].length - a[2].length), avg = v => { const r = v.filter(l => l.firstAt); return r.length ? r.reduce((n, l) => n + l.firstAt - l.created, 0) / r.length : null; };
    const go = o => esc(JSON.stringify(o)), calls = work(['disposition'], from), last = work(['disposition', 'note', 'call', 'chat', 'message', 'assign']).sort((a, c) => c.a.at - a.a.at).slice(0, 12), loose = sum(base, l => !S.staff[l.owner] && !closed(l));
    return `<div class="head"><div><h1>Admin dashboard</h1><p>${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div><form class="filters" data-filter="F">
<select name="days" aria-label="Period">${opts({ 7: 'Last 7 days', 30: 'Last 30 days', 90: 'Last 90 days', 365: 'Last 12 months' }, F.days)}</select><select name="source" aria-label="Source">${opts(sourceList(), F.source, 'All sources')}</select>
${branchList().length > 1 ? `<select name="branch" aria-label="Branch">${opts(branchList(), F.branch, 'All branches')}</select>` : ''}<select name="owner" aria-label="Counsellor">${opts(staffOpts(), F.owner, 'All counsellors')}</select></form></div>
${leads().some(l => l.sample) ? `<p class="note warn">You are looking at sample leads with invented people. ${boss() ? '<button class="linkbtn" data-act="clear-samples">Remove the samples</button> when you are ready to start.' : ''}</p>` : ''}
<div class="kpis"><div class="kpi lead"><span>New enquiries</span><b>${total}</b><small>${delta === null ? 'No earlier period to compare' : `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}% vs previous ${days} days`}</small></div>
<a class="kpi" href="#leads" data-go="${go({ from: localInput(midnight()).slice(0, 10) })}"><span>Received today</span><b>${sum(base, l => l.created >= midnight())}</b><small>since midnight</small></a>
<a class="kpi${wait ? ' alert' : ''}" href="#leads" data-go="${go({ ...keep, show: 'waiting' })}"><span>Waiting for first call</span><b>${wait}</b><small>${wait ? 'call these first' : 'all answered'}</small></a>
<a class="kpi${late ? ' alert' : ''}" href="#leads" data-go="${go({ show: 'overdue' })}"><span>Overdue follow-ups</span><b>${late}</b><small>across all dates</small></a>
<div class="kpi"><span>Typical first response</span><b>${duration(median)}</b><small>median, enquiry to first call</small></div><div class="kpi"><span>Admissions</span><b>${won}</b><small>${total ? Math.round(1000 * won / total) / 10 : 0}% of enquiries</small></div></div>
<div class="grid2"><figure class="card wide2"><figcaption><h2>Enquiries by ${unit}</h2><details class="tbl"><summary>View as table</summary><table><tr><th>Period</th><th class="num">Enquiries</th></tr>${pts.map(p => `<tr><td>${esc(p.label)}</td><td class="num">${p.n}</td></tr>`).join('')}</table></details></figcaption>${total ? `<div class="line" role="img" aria-label="Line chart of enquiries over time" data-points="${esc(JSON.stringify(pts))}"></div>` : none}</figure>
<figure class="card"><figcaption><h2>Admission funnel</h2><p>How far this period's enquiries have come</p></figcaption>${total ? `<ol class="funnel">${steps.map(([n, c]) => `<li><span class="bl">${esc(n)}</span><span class="bt"><i style="width:${100 * c / total}%"></i></span><b>${c}</b><small>${Math.round(100 * c / total)}%</small></li>`).join('')}</ol>` : none}</figure>
<figure class="card"><figcaption><h2>Where enquiries come from</h2></figcaption>${src.length ? bars(src, k => ({ ...keep, source: k })) : none}</figure>
<figure class="card"><figcaption><h2>Latest disposition</h2></figcaption>${disp.length ? bars(disp, k => k === 'Not contacted yet' ? { ...keep, stage: 'new' } : { ...keep, disposition: k }) : none}</figure>
<section class="card"><h2>Source quality</h2>${src.length ? `<div class="scroll"><table><tr><th>Source</th><th class="num">Enquiries</th><th class="num">Admitted</th><th class="num">Conversion</th></tr>${src.map(([k, v]) => { const a = sum(v, l => l.stage === 'admitted'); return `<tr><td>${esc(k)}</td><td class="num">${v.length}</td><td class="num">${a}</td><td class="num">${Math.round(1000 * a / v.length) / 10}%</td></tr>`; }).join('')}</table></div>` : none}</section>
<section class="card wide2"><h2>Counsellor performance</h2>${boss() ? '<p class="muted">Open a name to see that person\u2019s own dashboard.</p>' : ''}${people.length ? `<div class="scroll"><table><tr><th>Counsellor</th><th class="num">Calls today</th><th class="num">Calls recorded</th><th class="num">Leads</th><th class="num">Waiting</th><th class="num">Overdue</th><th class="num">Avg. first response</th><th class="num">Visits</th><th class="num">Admitted</th></tr>${people.map(([k, n, v]) => `<tr><td><a href="#person-${esc(k)}">${esc(n)}</a></td><td class="num">${sum(calls, c => c.who === k && c.a.at >= midnight())}</td><td class="num">${sum(calls, c => c.who === k)}</td><td class="num"><a href="#leads" data-go="${go({ owner: k, from: fromDay })}">${v.length}</a></td><td class="num">${sum(v, waiting)}</td><td class="num">${sum(v, l => overdue(l) && !closed(l))}</td><td class="num">${duration(avg(v))}</td><td class="num">${sum(v, l => l.rank >= 4)}</td><td class="num">${sum(v, l => l.stage === 'admitted')}</td></tr>`).join('')}</table></div>` : '<p class="empty">Add your counsellors under Team.</p>'}${loose ? `<p class="note warn"><a href="#leads" data-go="${go({ owner: 'none' })}">${loose} open ${loose === 1 ? 'lead has' : 'leads have'} no counsellor</a></p>` : ''}</section>
<section class="card wide2"><h2>Latest work</h2>${last.length ? `<ol class="feed short">${last.map(c => feedRow(c, S.staff[c.who]?.name || who(c.a.by))).join('')}</ol>` : '<p class="empty">Calls and notes will show here.</p>'}</section></div>`;
  },
  leads() {
    const list = filtered(), pages = Math.max(1, Math.ceil(list.length / 30)); page = Math.min(page, pages);
    const active = Object.entries(L).some(([k, v]) => v && k !== 'sort'), count = {}; leads().forEach(l => count[l.stage] = (count[l.stage] || 0) + 1);
    const tab = (k, n, c) => `<a href="#leads" data-stage="${k}"${(L.stage || '') === k ? ' aria-current="true"' : ''}>${n} <em>${c || 0}</em></a>`;
    return `<div class="head"><div><h1>Leads</h1><p>${list.length} ${list.length === 1 ? 'enquiry' : 'enquiries'}${active ? ' match these filters' : ''}</p></div><div class="actions">${viewAs() ? '' : '<button class="btn" data-act="import">Import CSV</button>'}${downloads && !viewAs() ? '<button class="btn" data-act="export">Export</button>' : ''}</div></div>
<nav class="tabs" aria-label="Stage">${tab('', 'All', leads().length)}${Object.entries(STAGES).map(([k, n]) => tab(k, n, count[k])).join('')}</nav>
<form class="filters card" data-filter="L"><select name="show" aria-label="Quick view">${opts({ '': 'All leads', mine: 'My leads', waiting: 'Waiting for first call', overdue: 'Follow-up overdue', nofollowup: 'Open, no follow-up set' }, L.show)}</select>
<select name="source" aria-label="Source">${opts(sourceList(), L.source, 'Any source')}</select><select name="disposition" aria-label="Disposition">${dispOpts(L.disposition, 'Any disposition')}</select><select name="grade" aria-label="Grade">${opts(S.cfg.grades, L.grade, 'Any grade')}</select>
${branchList().length > 1 ? `<select name="branch" aria-label="Branch">${opts(branchList(), L.branch, 'Any branch')}</select>` : ''}${viewAs() ? '' : `<select name="owner" aria-label="Counsellor">${opts({ none: 'Unassigned', ...staffOpts() }, L.owner, 'Any counsellor')}</select>`}
<label class="from">From <input type="date" name="from" value="${esc(L.from)}"></label><label class="from">to <input type="date" name="to" value="${esc(L.to)}"></label><select name="sort" aria-label="Sort">${opts({ '': 'Newest first', old: 'Oldest first', due: 'Follow-up date', hot: 'Priority' }, L.sort)}</select>${active ? '<button type="button" class="btn small" data-act="clear">Clear</button>' : ''}</form>
${!list.length ? `<div class="card empty big"><h2>${active ? 'Nothing matches these filters' : 'No enquiries yet'}</h2><p>${active ? 'Try a wider date range or clear the filters.' : 'Add your first enquiry, or import a CSV from Meta, Google Ads or Excel.'}</p><p>${active ? '<button class="btn" data-act="clear">Clear filters</button>' : '<button class="btn primary" data-act="add">Add lead</button> <button class="btn" data-act="import">Import CSV</button>'}</p></div>` : `
<div class="card flush scroll"><table class="leads"><thead><tr><th class="tick"><input type="checkbox" id="tick-all" aria-label="Select all on this page"></th><th>Student / parent</th><th>Contact</th><th>Grade</th><th>Source</th><th>Stage and disposition</th><th>Counsellor</th><th>Follow-up</th><th>Received</th></tr></thead><tbody>
${list.slice((page - 1) * 30, page * 30).map(l => `<tr${l.ack ? '' : ' class="fresh"'}><td class="tick"><input type="checkbox" data-pick="${esc(l.id)}"${picked.has(l.id) ? ' checked' : ''} aria-label="Select ${esc(title(l))}"></td>
<td class="c-name"><a class="name" href="#lead-${esc(l.id)}">${esc(title(l))}</a>${inFrame ? '' : `<a class="pop" href="#lead-${esc(l.id)}" target="_blank" rel="noopener" title="Open in its own window" aria-label="Open ${esc(title(l))} in its own window">${icon('window')}</a>`}${l.priority === 'hot' ? '<span class="tag hot">Hot</span>' : ''}${l.sample ? '<span class="tag">Sample</span>' : ''}<small>${esc(l.student ? l.parent : '')}</small></td>
<td class="c-contact">${l.phone ? tel(l.phone, l.id) : ''}<small>${esc(l.email)}</small></td><td class="c-grade">${esc(l.grade || '—')}<small>${esc(l.branch)}</small></td><td class="c-src">${esc(l.source)}<small>${esc(l.campaign)}</small></td>
<td class="c-stage">${pill(l.stage)}<small>${esc(l.disposition || 'Not contacted yet')}</small></td><td class="c-own">${S.staff[l.owner] ? esc(S.staff[l.owner].name) : '<span class="muted">Unassigned</span>'}</td>
<td class="c-fu${overdue(l) ? ' late' : ''}">${l.followup ? (overdue(l) ? `Overdue<small>${when(l.followup)}</small>` : when(l.followup)) : '<span class="muted">—</span>'}</td><td class="c-got">${when(l.created)}${l.enquiries > 1 ? `<small>${+l.enquiries} enquiries</small>` : ''}</td></tr>`).join('')}</tbody></table></div>
<div class="bulk" id="bulkbar" hidden><b></b><select id="bulk-to" aria-label="Assign to">${opts({ none: 'Nobody (unassign)', ...staffOpts() }, '', 'Assign to…')}</select><button class="btn primary" data-act="bulk">Assign</button></div>
${pages > 1 ? `<nav class="pager" aria-label="Pages"><button class="btn" data-page="-1"${page === 1 ? ' disabled' : ''}>Previous</button><span>Page ${page} of ${pages}</span><button class="btn" data-page="1"${page === pages ? ' disabled' : ''}>Next</button></nav>` : ''}`}`;
  },
  lead(id) {
    const l = S.leads.get(id);
    if (l && !mayOpen(l)) return '<div class="card empty big"><h2>This lead belongs to another counsellor</h2><p>Only that counsellor and your admin can open it.</p><p><a class="btn" href="#leads">Back to leads</a></p></div>';
    if (!l) return '<div class="card empty big"><h2>This lead is not here</h2><p>It may have been deleted.</p><p><a class="btn" href="#leads">Back to leads</a></p></div>';
    const T = templates(), by = c => Object.fromEntries(Object.entries(T).filter(([, t]) => t.channel === c).map(([k, t]) => [k, t.name]));
    const family = l.phone ? leads().filter(x => x.id !== id && (x.phone === l.phone || x.altPhone === l.phone)) : [];
    const feed = Object.entries(l.log || {}).filter(([, a]) => a).sort((a, b) => b[1].at - a[1].at || (a[0] < b[0] ? 1 : -1));
    const rows = [['Parent', l.parent], ['Student', l.student], ['Phone', l.phone && tel(l.phone, id), 1], ['Other phone', l.altPhone && tel(l.altPhone, id), 1], ['Email', l.email], ['Grade', l.grade], ['Branch', l.branch], ['Current school', l.school], ['City / area', l.city], ['Campaign', l.campaign], ['Message', l.message && telText(l.message, id), 1]];
    return `<div class="head lead-head"><div><p><a href="#leads">← Leads</a></p><h1>${esc(title(l))}</h1><p>${pill(l.stage)} ${esc(l.disposition || 'Not contacted yet')} · ${esc(l.grade || 'Grade not known')} · from ${esc(l.source)}, ${when(l.created)}</p></div>
<div class="actions">${l.phone ? tel(l.phone, id, icon('phone') + 'Call ' + esc(l.phone), 'btn primary') : ''}${phoneOk(l.phone) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(waLink(l))}">${icon('chat')}WhatsApp</a>` : ''}<button class="btn" data-act="edit" data-id="${esc(id)}">Edit</button></div></div>
${l.sample ? '<p class="note">This is a sample lead with an invented number, so a call will not connect.</p>' : ''}${family.map(s => `<p class="note">Same phone number: <a href="#lead-${esc(s.id)}">${esc(title(s))}</a> (${esc(STAGES[s.stage])}). Possibly a brother or sister.</p>`).join('')}
<div class="lead-grid"><div class="stack"><section class="card"><h2>Record this call</h2><form data-form="disposition" data-id="${esc(id)}"><div class="form2">${select('disposition', 'What happened?', dispOpts('', 'Choose a disposition'), 'required')}
<div class="field"><label for="followup">Next follow-up</label><input type="datetime-local" id="followup" name="followup"><div class="quick"><button type="button" data-min="60">1 hour</button><button type="button" data-day="1">Tomorrow 11 AM</button><button type="button" data-day="3">3 days</button><button type="button" data-day="7">1 week</button></div></div>
${area('note', 'Notes', '', 'rows="2" placeholder="What did they say?"', 'full')}${select('priority', 'Priority', opts({ hot: 'Hot', warm: 'Warm', cold: 'Cold' }, l.priority))}<div class="field end"><button class="btn primary">Save</button></div></div></form></section>
<section class="card" id="talk"><div class="subtabs" role="tablist">${[['note', 'Note'], ['whatsapp', 'WhatsApp'], ['email', 'Email']].map(([k, n]) => `<button type="button" role="tab" aria-selected="${talk === k}" data-talk="${k}">${n}</button>`).join('')}</div>
${talk === 'note' ? `<form data-form="note" data-id="${esc(id)}">${area('body', 'Add a note', '', 'rows="2" required')}<button class="btn">Save note</button></form>`
    : talk === 'whatsapp' ? (!phoneOk(l.phone) ? '<p class="empty">There is no usable phone number for this lead.</p>' : `<form data-form="talk" data-id="${esc(id)}" data-channel="whatsapp">${select('tpl', 'Start from', opts(by('whatsapp'), '', 'A blank message'))}${area('body', 'Message', '', 'rows="5" required', '', l.waConsent ? '' : 'No WhatsApp consent is on record. Only write if they asked you to.')}<button class="btn primary">Open in WhatsApp</button><small>WhatsApp opens with this message filled in. You press send there.</small></form>`) + `<details class="import"><summary>Add a chat from your phone</summary><p>In WhatsApp, open the chat, choose <b>Export chat</b>, then <b>Without media</b>, and save the file. Choose it here.</p><input type="file" id="chatfile" data-id="${esc(id)}" accept=".txt,.zip,text/plain,application/zip" aria-label="The exported chat file"></details>`
    : !l.email ? '<p class="empty">No email address is saved for this lead.</p>' : `<form data-form="talk" data-id="${esc(id)}" data-channel="email">${select('tpl', 'Start from', opts(by('email'), '', 'A blank email'))}${input('subject', 'Subject', '', 'required')}${area('body', 'Message', '', 'rows="7" required')}<button class="btn primary">Open in Gmail</button><small>Gmail opens with this email filled in. You press send there.</small></form>`}<p id="handoff"></p></section>
<section class="card" id="history"><div class="cardhead"><h2>History</h2><div class="subtabs">${Object.entries({ all: 'Everything', calls: 'Calls', notes: 'Notes', messages: 'Messages' }).map(([k, n]) => `<button type="button" data-hist="${k}" aria-pressed="${hist === k}">${n}</button>`).join('')}</div></div>${pending(l).map(([k, t]) => T[t.tpl] ? `<div class="queued"><span>${icon(T[t.tpl].channel === 'email' ? 'mail' : 'chat')}${esc(t.rule)}: ${t.at <= Date.now() ? 'ready to send' : 'ready ' + when(t.at)}</span><button class="btn small" data-act="skip" data-id="${esc(id)}" data-key="${esc(k)}">Cancel</button></div>` : '').join('')}
<ol class="feed">${feed.filter(([, a]) => hist === 'all' || { calls: ['disposition', 'call'], notes: ['note', 'disposition'], messages: ['message', 'chat', 'reply'] }[hist].includes(a.type)).map(([, a]) => { const name = S.staff[a.staff]?.name || (a.by && who(a.by)); return `<li class="a-${esc(a.type)}"><b>${esc(a.title)}</b>${a.text ? `<p style="white-space:pre-wrap">${telText(a.text, id)}</p>` : ''}<small>${name ? esc(name) + ' · ' : ''}${when(a.at)}</small></li>`; }).join('') || '<li class="empty">Nothing of this kind yet.</li>'}</ol></section></div>
<aside class="stack">${askCard(id)}<section class="card"><h2>Follow-up</h2><p class="${overdue(l) ? 'late ' : ''}bigline">${l.followup ? when(l.followup) : closed(l) ? 'Closed' : 'None set'}</p><dl><dt>Contacts made</dt><dd>${+l.attempts || 0}</dd><dt>First response</dt><dd>${l.firstAt ? duration(l.firstAt - l.created) : 'Not yet'}</dd></dl>
${!viewAs() ? `<form data-form="assign" data-id="${esc(id)}" class="stack">${select('to', 'Counsellor', opts(staffOpts(), l.owner, 'Unassigned'))}<button class="btn">Assign</button></form>` : l.owner === viewAs() ? '' : `<button class="btn" data-act="take" data-id="${esc(id)}">Take this lead</button>`}</section>
<section class="card"><h2>Details</h2><dl>${rows.filter(r => r[1]).map(([n, v, html]) => `<dt>${n}</dt><dd>${html ? v : esc(v)}</dd>`).join('')}<dt>WhatsApp consent</dt><dd>${l.waConsent ? 'Yes' : 'Not on record'}</dd></dl>${boss() ? `<button class="btn small danger" data-act="delete" data-id="${esc(id)}">Delete this lead</button>` : ''}</section></aside></div>`;
  },
  followups() {
    const list = leads().filter(l => l.followup && !closed(l) && (viewAs() || !F.fu || l.owner === F.fu)).sort((a, b) => a.followup - b.followup), t = midnight(), groups = [['Overdue', l => l.followup < Date.now()], ['Later today', l => l.followup >= Date.now() && l.followup < midnight(t, 1)], ['Tomorrow', l => l.followup >= midnight(t, 1) && l.followup < midnight(t, 2)], ['Later', l => l.followup >= midnight(t, 2)]];
    return `<div class="head"><div><h1>Follow-ups</h1><p>${list.length} planned</p></div>${viewAs() ? '' : `<form class="filters" data-filter="F"><select name="fu" aria-label="Counsellor">${opts(staffOpts(), F.fu, 'All counsellors')}</select></form>`}</div>${list.length ? groups.map(([n, f]) => { const g = list.filter(f); return g.length ? `<section class="card flush"><h2>${n} <span class="count">${g.length}</span></h2><ul class="due">${g.slice(0, 100).map(l => `<li><span class="${overdue(l) ? 'late' : ''}">${when(l.followup)}</span><span><a class="name" href="#lead-${esc(l.id)}">${esc(title(l))}</a><small>${l.phone ? tel(l.phone, l.id) : ''}</small></span><span>${esc(l.disposition)}<small>${esc(S.staff[l.owner]?.name || 'Unassigned')}</small></span><a class="btn small" href="#lead-${esc(l.id)}">Open</a></li>`).join('')}</ul></section>` : ''; }).join('') : '<div class="card empty big"><h2>Nothing planned</h2><p>Set a follow-up time when you record a call and it will appear here.</p></div>'}`;
  },
  messages() {
    const d = due(), now = d.filter(x => x.t.at <= Date.now()), later = d.filter(x => x.t.at > Date.now()), T = templates();
    const row = ({ l, key, t }) => { const m = T[t.tpl], text = fill(m.body, l), wa = m.channel === 'whatsapp'; return `<li class="msg"><span class="chan">${icon(wa ? 'chat' : 'mail')}</span><div><b><a class="name" href="#lead-${esc(l.id)}">${esc(l.parent || title(l))}</a></b> · ${esc(t.rule)}<small> ${t.at > Date.now() ? when(t.at) : ''}</small><p>${esc(text.length > 220 ? text.slice(0, 220) + '…' : text)}</p></div>${wa && !phoneOk(l.phone) ? '<small>Sample number</small>' : `<a class="btn primary" target="_blank" rel="noopener" data-sent="${esc(key)}" data-id="${esc(l.id)}" href="${esc(wa ? waLink(l, text) : mailLink(l, fill(m.subject, l), text))}">Open in ${wa ? 'WhatsApp' : 'Gmail'}</a>`}<button class="btn" data-act="skip" data-id="${esc(l.id)}" data-key="${esc(key)}">Skip</button></li>`; };
    return `<div class="head"><div><h1>Messages</h1><p>Your rules prepare each message. Open it, check it and press send.</p></div></div>
<section class="card flush"><h2>Ready to send <span class="count">${now.length}</span></h2>${now.length ? `<ul>${now.slice(0, 50).map(row).join('')}</ul>` : '<p class="empty" style="padding:0 20px 18px">Nothing is waiting.</p>'}</section>${later.length ? `<section class="card flush"><h2>Planned <span class="count">${later.length}</span></h2><ul>${later.slice(0, 50).map(row).join('')}</ul></section>` : ''}
<section class="stack"><div class="head"><h2>Rules</h2></div><ul class="rules">${Object.entries(rules()).map(([k, r]) => `<li class="card${r.active ? '' : ' off'}"><div class="chan">${icon(T[r.template]?.channel === 'email' ? 'mail' : 'chat')}</div><div><b>${esc(r.name)}</b><p>${esc(ruleText(r))}</p></div>${boss() ? `<button class="btn small" data-act="rule" data-id="${esc(k)}">Edit</button><button class="btn small ${r.active ? 'on' : ''}" data-act="rule-toggle" data-id="${esc(k)}">${r.active ? 'On' : 'Off'}</button>` : `<span class="state${r.active ? ' on' : ''}">${r.active ? 'On' : 'Off'}</span>`}</li>`).join('')}</ul>${boss() ? '<p><button class="btn" data-act="rule">Add a rule</button></p>' : ''}</section>
<section class="stack"><h2>Message texts</h2><ul class="rules">${Object.entries(T).map(([k, t]) => `<li class="card"><div class="chan">${icon(t.channel === 'email' ? 'mail' : 'chat')}</div><div><b>${esc(t.name)}</b><p>${esc(t.body.slice(0, 130))}…</p></div>${boss() ? `<button class="btn small" data-act="tpl" data-id="${esc(k)}">Edit</button>` : ''}</li>`).join('')}</ul>${boss() ? '<p><button class="btn" data-act="tpl">Add a text</button></p>' : ''}</section>`;
  },
  team() {
    const list = Object.entries(S.staff).sort((a, b) => a[1].name.localeCompare(b[1].name));
    return `<div class="head"><div><h1>Team</h1><p>A lead without a counsellor\u2019s name goes to the next person here in turn, branch by branch.</p></div>${boss() ? '<button class="btn primary" data-act="staff">Add counsellor</button>' : ''}</div>
${list.length ? `<section class="card flush">${list.map(([k, s]) => `<div class="person">${avatar(s.name)}<div><b>${esc(s.name)}</b>${mine() === k ? '<span class="tag">You</span>' : ''}<small>${esc([s.branch || 'All branches', s.phone, s.active === false ? 'Not active' : s.receives === false ? 'Gets no new leads' : ''].filter(Boolean).join(' · '))}</small></div><span class="num">${sum(leads(), l => l.owner === k && !closed(l))} open</span>${boss() ? `<button class="btn small" data-act="staff" data-id="${esc(k)}">Edit</button>` : ''}</div>`).join('')}</section>` : '<div class="card empty big"><h2>No counsellors yet</h2><p>Add the people who call parents, so leads can be shared out.</p></div>'}
<section class="card stack"><h2>Using this with your team</h2><p>This link keeps its leads inside each person\u2019s own browser, so it is for trying things out. Use \u201cViewing as\u201d in the menu to see what a counsellor sees. For shared leads and a private sign-in for each person, install the full CRM on your cPanel server.</p></section>`;
  },
  sources: () => `<div class="head"><div><h1>Lead sources</h1><p>How enquiries get into this CRM</p></div></div><div class="cards">
<section class="card int"><h2>Phone calls and walk-ins</h2><p>Type the enquiry in while you talk to the parent.</p><span class="state on">Works here</span><button class="btn" data-act="add">Add lead</button></section>
<section class="card int"><h2>Meta and Google Ads</h2><p>Download the leads as CSV from Meta Business Suite or Google Ads, then import the file. The columns are matched for you.</p><span class="state on">Works here, by file</span><button class="btn" data-act="import">Import CSV</button></section>
<section class="card int"><h2>Excel or another CRM</h2><p>Save the sheet as CSV, or copy the rows and paste them.</p><span class="state on">Works here, by file</span><button class="btn" data-act="import">Import CSV</button></section>
<section class="card int"><h2>Automatic delivery</h2><p>Leads arriving by themselves from Meta, Google Ads, your website form or a webhook, and messages that send themselves, need the full CRM on your cPanel server.</p><span class="state">Needs your cPanel server</span><a class="btn" target="_blank" rel="noopener" href="https://claude.ai/artifact/8Ag2aUwV9SECJYUwWRvJ9G">Open the go-live guide</a></section></div>
<section class="card stack"><h2>Try the alarm</h2><p>This adds one sample enquiry, exactly as a real one would arrive.</p><p><button class="btn primary" data-act="test">Send a test enquiry</button></p></section>`,
  setup() {
    if (!boss()) return '<div class="card empty big"><h2>Only editors can change the setup</h2><p>Ask the owner of this CRM.</p></div>';
    const c = S.cfg, list = v => (v || []).join('\n');
    return `<div class="head"><h1>Setup</h1></div><form class="card stack" data-form="setup"><h2>School</h2><div class="form2">${input('name', 'Name', c.name, 'required')}${input('sphone', 'Office phone', c.phone, 'type="tel"', '', 'Used in messages to parents.')}${area('branches', 'Branches', list(c.branches), 'rows="4"', '', 'One on each line')}${area('grades', 'Grades', list(c.grades), 'rows="4"', '', 'One on each line')}${area('sources', 'Sources', list(c.sources), 'rows="6"', '', 'One on each line')}<div>${check('auto', 'Share new leads out automatically', c.autoAssign !== false)}</div></div><div><button class="btn primary">Save</button></div></form>
<form class="card stack" data-form="dispositions"><h2>Dispositions</h2><p class="muted">The stage decides where a lead counts on the dashboard.</p><ul class="disps">${c.dispositions.map((d, i) => dispRow(d, i)).join('')}</ul><div class="actions"><button type="button" class="btn" data-act="disp-add">Add a disposition</button><button class="btn primary">Save dispositions</button></div></form>
<section class="card stack"><h2>Sample leads</h2><p>${sum(leads(), l => l.sample)} sample leads are in the CRM. Removing them does not touch real leads.</p><p><button class="btn danger" data-act="clear-samples">Remove sample leads</button></p></section>`;
  },
  profile: () => `<div class="head"><h1>My profile</h1></div><div class="split"><form class="card stack" data-form="profile"><h2>Who are you?</h2>${select('staff', 'I am this counsellor', opts(staffOpts(), linked(), 'Not a counsellor (management)'))}<small>Counsellors hear the alarm for their own and unassigned leads. Management hears it for all of them.</small><div><button class="btn primary">Save</button></div></form>
<section class="card stack" id="sounds"><h2>Sounds on this computer</h2>${field('s-volume', 'Volume', `<input id="s-volume" type="range" min="5" max="100" step="5" value="${esc(store.get('crm-volume') ?? 70)}">`)}
<div class="sound">${field('s-ring', 'New lead alarm', `<select id="s-ring">${opts({ bell: 'School bell', phone: 'Phone ring', siren: 'Siren', soft: 'Soft chime', off: 'No alarm' }, store.get('crm-ring') || 'bell')}</select><small>Rings every 5 seconds until someone responds.</small>`)}<button type="button" class="btn small" data-play="ring">Play</button></div>
<div class="sound"><label class="check"><input type="checkbox" id="s-followup"${store.get('crm-mute-followup') === '1' ? '' : ' checked'}><span>Follow-up is due</span></label><button type="button" class="btn small" data-play="followup">Play</button></div><small>Saved straight away.</small></section></div>`,
};
const dispRow = (d, i) => `<li><input id="dn${i}" data-k="name" value="${esc(d.name)}" aria-label="Disposition name" required><select id="ds${i}" data-k="stage" aria-label="Stage">${opts(STAGES, d.stage)}</select><label class="check"><input type="checkbox" id="df${i}" data-k="fu"${d.fu ? ' checked' : ''}><span>Ask follow-up</span></label><input type="hidden" data-k="stop" value="${d.stop ? 1 : ''}"><button type="button" class="iconbtn" data-act="disp-del" aria-label="Remove ${esc(d.name)}">✕</button></li>`;
const dispOpts = (sel, blank) => `<option value="">${blank}</option>` + Object.entries(STAGES).map(([s, n]) => { const d = S.cfg.dispositions.filter(x => x.stage === s); return d.length ? `<optgroup label="${n}">${opts(d.map(x => x.name), sel)}</optgroup>` : ''; }).join('');
const span = m => m % 1440 === 0 && m ? m / 1440 + (m === 1440 ? ' day' : ' days') : m % 60 === 0 && m ? m / 60 + (m === 60 ? ' hour' : ' hours') : m + ' minutes';
const ruleText = r => (r.trigger === 'created' ? (r.minutes ? span(r.minutes) + ' after a new enquiry' : 'When an enquiry arrives') + (r.onlyNew ? ', if nobody has called yet' : '') : r.trigger === 'before' ? `${span(r.minutes)} before the follow-up, after “${r.disposition}”` : `${r.minutes ? span(r.minutes) + ' after' : 'When you record'} “${r.disposition}”`) + `: ${templates()[r.template]?.name || 'text missing'}`;

function filtered() {
  const q = ($('#q').value || '').trim().toLowerCase(), digits = q.replace(/\D/g, '').replace(/^0+/, ''), from = L.from ? +new Date(L.from + 'T00:00') : 0, to = L.to ? +new Date(L.to + 'T23:59:59') : Infinity;
  const list = leads().filter(l => (!L.stage || l.stage === L.stage) && ['source', 'disposition', 'grade', 'branch'].every(k => !L[k] || l[k] === L[k]) && (!L.owner || (L.owner === 'none' ? !S.staff[l.owner] : l.owner === L.owner)) && l.created >= from && l.created <= to
    && (!L.show || { mine: l.owner && l.owner === mine(), waiting: waiting(l), overdue: overdue(l) && !closed(l), nofollowup: !l.followup && l.stage !== 'new' && !closed(l) }[L.show])
    && (!q || [l.parent, l.student, l.email, l.city, l.campaign].some(v => (v || '').toLowerCase().includes(q)) || digits.length > 3 && ((l.phone || '') + ' ' + (l.altPhone || '')).includes(digits)));
  const P = { hot: 0, warm: 1, cold: 2 };
  return list.sort({ old: (a, b) => a.created - b.created, due: (a, b) => (a.followup || Infinity) - (b.followup || Infinity) || b.created - a.created, hot: (a, b) => P[a.priority] - P[b.priority] || b.created - a.created }[L.sort] || ((a, b) => (b.alerted || b.created) - (a.alerted || a.created)));
}

/* ---------- line chart ---------- */
function chart(box) {
  const pts = JSON.parse(box.dataset.points), s = (t, a, x) => { const n = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) n.setAttribute(k, a[k]); if (x != null) n.textContent = x; return n; };
  const draw = () => {
    const W = box.clientWidth, H = 220, Lp = 34, R = 14, T = 12, B = 26, max = Math.max(...pts.map(p => p.n), 1), step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find(x => max / x <= 4) || Math.ceil(max / 4), top = Math.ceil(max / step) * step;
    if (!W) return;
    const x = i => pts.length < 2 ? (Lp + W - R) / 2 : Lp + i * (W - Lp - R) / (pts.length - 1), y = v => T + (1 - v / top) * (H - T - B), svg = s('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
    for (let v = 0; v <= top; v += step) svg.append(s('line', { x1: Lp, x2: W - R, y1: y(v), y2: y(v), stroke: '#e6e9f0' }), s('text', { x: Lp - 8, y: y(v) + 4, 'text-anchor': 'end' }, v));
    const d = pts.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.n)).join('');
    svg.append(s('path', { d: `${d}L${x(pts.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`, fill: 'var(--bar)', opacity: .1 }), s('path', { d, fill: 'none', stroke: 'var(--bar)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const every = Math.max(1, Math.ceil(pts.length / Math.floor((W - Lp) / 76)));
    pts.forEach((p, i) => { if ((pts.length - 1 - i) % every === 0) svg.append(s('text', { x: x(i), y: H - 6, 'text-anchor': i === pts.length - 1 && i ? 'end' : 'middle' }, p.label)); });
    const dot = s('circle', { r: 5, fill: 'var(--bar)', stroke: '#fff', 'stroke-width': 2, visibility: 'hidden' }), tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; svg.append(dot); box.replaceChildren(svg, tip);
    svg.onpointermove = e => { const i = pts.length < 2 ? 0 : Math.min(pts.length - 1, Math.max(0, Math.round((e.clientX - box.getBoundingClientRect().left - Lp) / (W - Lp - R) * (pts.length - 1)))); dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(pts[i].n)); dot.setAttribute('visibility', 'visible'); tip.hidden = false; tip.textContent = `${pts[i].label}: ${pts[i].n}`; tip.style.left = Math.min(W - 50, Math.max(50, x(i))) + 'px'; tip.style.top = Math.max(30, y(pts[i].n) - 12) + 'px'; };
    svg.onpointerleave = () => { tip.hidden = true; dot.setAttribute('visibility', 'hidden'); };
  };
  draw(); let w = box.clientWidth; const ro = new ResizeObserver(() => { if (!box.isConnected) ro.disconnect(); else if (box.clientWidth !== w) { w = box.clientWidth; draw(); } }); ro.observe(box);
}

/* ---------- dialogs ---------- */
const sheet = $('#sheet');
function open(heading, html, form, button = 'Save', id = '') {
  sheet.innerHTML = `<form data-form="${form}" data-id="${esc(id)}"><header><h2 id="sheet-h">${esc(heading)}</h2><button type="button" class="iconbtn" data-act="close" aria-label="Close">✕</button></header>${html}<footer><button type="button" class="btn" data-act="close">Cancel</button><button class="btn ${button.startsWith('Delete') || button.startsWith('Remove') ? 'danger' : 'primary'}">${button}</button></footer></form>`;
  if (!sheet.open) sheet.showModal();
}
function leadForm(l = {}, isNew) {
  return `<div class="form2">${input('parent', 'Parent name', l.parent, 'autocomplete="off"')}${input('student', 'Student name', l.student, 'autocomplete="off"')}${input('phone', 'Phone', l.phone, 'type="tel" autocomplete="off"')}${input('email', 'Email', l.email, 'type="email" autocomplete="off"')}${select('grade', 'Grade applying for', opts([...new Set([...S.cfg.grades, ...(l.grade ? [l.grade] : [])])], l.grade, 'Not known'))}
${branchList().length ? select('branch', 'Branch', opts([...new Set([...branchList(), ...(l.branch ? [l.branch] : [])])], l.branch || (branchList().length === 1 ? branchList()[0] : ''), 'Not known')) : ''}${select('source', 'How did they reach you?', opts(sourceList(), l.source || 'Phone call'))}${isNew ? viewAs() ? '' : select('owner', 'Counsellor', opts({ auto: 'Assign automatically', ...staffOpts() }, 'auto', 'Nobody yet')) : input('altPhone', 'Other phone', l.altPhone, 'type="tel"')}
${input('school', 'Current school', l.school)}${input('city', 'City / area', l.city)}${area('message', 'Message', l.message, 'rows="2"', 'full')}<div class="full">${check('waConsent', 'The parent agreed to be contacted on WhatsApp', l.waConsent)}</div></div>`;
}

/* ---------- CSV ---------- */
function parseCSV(text) {
  text = text.replace(/^\uFEFF/, ''); const first = text.split('\n')[0], sep = ['\t', ';', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.map(r => r.map(v => v.trim())).filter(r => r.some(Boolean));
}
const COLS = { parent: 'Parent name', student: 'Student name', phone: 'Phone', altPhone: 'Other phone', email: 'Email', grade: 'Grade', branch: 'Branch', school: 'Current school', city: 'City / area', source: 'Source', campaign: 'Campaign', message: 'Message', counsellor: 'Counsellor name', created: 'Date received' };
function guess(h) {
  const k = h.toLowerCase().replace(/[^a-z]+/g, ' ').trim(), has = (...w) => w.some(x => (' ' + k + ' ').includes(' ' + x + ' '));
  if (has('campaign') && !has('id')) return 'campaign'; if (has('id', 'ad', 'adset', 'form', 'organic')) return '';
  if (has('counsellor', 'counselor', 'councellor', 'councelor', 'counsellors', 'owner', 'agent', 'assigned', 'assignee')) return has('phone', 'mobile', 'number') ? '' : 'counsellor';
  if (has('email', 'mail')) return 'email'; if (has('alternate', 'alt', 'secondary')) return 'altPhone'; if (has('phone', 'mobile', 'contact', 'whatsapp', 'number', 'telephone') && !has('name')) return 'phone';
  if (has('student', 'child', 'childs', 'kid', 'ward') && !has('grade', 'class', 'age')) return 'student'; if (has('grade', 'class', 'standard')) return 'grade'; if (has('branch', 'campus', 'location')) return 'branch';
  if (has('school')) return 'school'; if (has('city', 'area', 'address', 'locality')) return 'city'; if (has('source', 'platform')) return 'source'; if (has('message', 'comment', 'comments', 'remarks', 'query', 'notes')) return 'message';
  if (has('created', 'date', 'time', 'timestamp')) return 'created'; if (has('parent', 'father', 'mother', 'guardian', 'name')) return 'parent'; return '';
}
let table = null;
function readTable(text) {
  table = parseCSV(text);
  if (table.length < 2) { toast('That has no rows under the heading line.', null, true); return; }
  if (table.length > 2001) { toast('Please import at most 2,000 rows at a time.', null, true); return; }
  const used = new Set();
  open(`Import ${table.length - 1} ${table.length === 2 ? 'row' : 'rows'}`, `<p>Check that each column goes to the right place. A lead goes to the counsellor named in its row. Rows without a name are given to your counsellors in turn.</p><div class="mapgrid">${table[0].map((h, i) => { let g = guess(h); if (used.has(g)) g = ''; used.add(g); return `<div><b>${esc(h || 'Column ' + (i + 1))}</b><small>${esc(table[1][i])}</small></div><select id="col${i}" name="col${i}" aria-label="${esc(h)}">${opts(COLS, g, 'Leave out')}</select>`; }).join('')}</div><hr><div class="form2">${select('source', 'Source, if the row has none', opts(sourceList(), 'Facebook Ads'))}<div>${check('waConsent', 'These parents agreed to WhatsApp messages', false)}${check('ring', 'Ring the alarm for these leads', false)}</div></div>`, 'import', 'Import');
}
const readDate = v => { const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(.*)$/.exec(v || ''); const t = +new Date(m ? `${m[3]}-${m[2].padStart(2, 0)}-${m[1].padStart(2, 0)}T${(m[4].match(/\d\d?:\d\d/) || ['00:00'])[0].padStart(5, 0)}` : v); return t && t <= Date.now() ? t : undefined; };

/* ---------- actions ---------- */
const pct = (f, n, of) => { const b = $('footer .primary', f) || $('footer .danger', f); if (b) b.textContent = `${n} of ${of}`; };
const FORMS = {
  ...MOREFORMS,
  async lead(v) {
    if (!v.phone && !v.email) { toast('Enter a phone number or an email.', null, true); return false; }
    if (v.phone && !/^\+\d{9,15}$/.test(phone(v.phone))) { toast('That phone number does not look right.', null, true); return false; }
    if (viewAs()) v.owner = viewAs();
    const r = await addLead(v); if (!mayOpen(S.leads.get(r.id))) { toast('This family is already with another counsellor. The new enquiry was added to that lead.'); return true; }
    toast(r.repeat ? 'This family already has a lead. The new enquiry was added to it.' : 'Lead saved'); location.hash = 'lead-' + r.id;
  },
  async edit(v, id) { const l = S.leads.get(id); v.phone = phone(v.phone); v.altPhone = phone(v.altPhone); v.email = v.email.trim().toLowerCase(); const diff = Object.fromEntries(Object.entries(v).filter(([k, x]) => (l[k] ?? '') !== x && !(k === 'waConsent' && !!l[k] === x))); return !Object.keys(diff).length || note(id, diff, 'edit', 'Details updated', '', 'Saved'); },
  async disposition(v, id) {
    const l = S.leads.get(id), d = S.cfg.dispositions.find(x => x.name === v.disposition), now = Date.now(), followup = v.followup ? +new Date(v.followup) : null, shut = ['admitted', 'lost'].includes(d.stage);
    if (followup && followup < now) { toast('The follow-up time is in the past.', null, true); return false; }
    MOREACT['after-no']();
    const next = { ...l, disposition: d.name, followup: shut ? null : followup };
    return note(id, { disposition: d.name, stage: d.stage, rank: Math.max(l.rank || 0, RANK[d.stage]), priority: v.priority, followup: next.followup, attempts: (l.attempts || 0) + 1, firstAt: l.firstAt || now, ack: l.ack || now, ...(d.stage === 'admitted' && { admittedAt: now }),
      todo: { ...clearJobs(l, d.stop || shut ? null : 'before'), ...(d.stop ? {} : { ...jobs(next, 'disposition'), ...jobs(next, 'before') }) } }, 'disposition', d.name, [v.note, next.followup && 'Follow-up: ' + new Date(next.followup).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ', ' + clock(next.followup), l.disposition && l.disposition !== d.name && 'Before this: ' + l.disposition].filter(Boolean).join('\n'), 'Call recorded');
  },
  note: (v, id) => note(id, {}, 'note', 'Note', v.body, 'Note saved'),
  assign(v, id) { return note(id, { owner: v.to, assignedAt: Date.now() }, 'assign', v.to ? 'Assigned to ' + S.staff[v.to].name : 'Unassigned', '', 'Saved'); },
  async talk(v, id, f) {
    const l = S.leads.get(id), wa = f.dataset.channel === 'whatsapp', href = wa ? waLink(l, v.body) : mailLink(l, v.subject, v.body);
    const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
    const ok = await note(id, { firstAt: l.firstAt || Date.now(), ack: l.ack || Date.now() }, 'message', wa ? 'WhatsApp opened' : 'Email opened: ' + v.subject, v.body);
    toast('If nothing opened, use this link', href.startsWith('https://') ? href : null); const last = $('#toasts').lastElementChild; if (last.tagName === 'A') { last.target = '_blank'; last.rel = 'noopener'; }
    return ok;
  },
  async import(v, _, f) {
    const map = table[0].map((_, i) => v['col' + i]); if (!map.includes('phone') && !map.includes('email')) { toast('Choose which column holds the phone number or the email.', null, true); return false; }
    let added = 0, repeat = 0, skipped = 0; const rows = table.slice(1);
    for (const [n, r] of rows.entries()) {
      const o = { source: v.source, waConsent: v.waConsent }; map.forEach((k, i) => { if (k && r[i]) o[k] = r[i].replace(/^p:/, ''); });
      const P = { fb: 'Facebook Ads', ig: 'Instagram Ads', facebook: 'Facebook Ads', instagram: 'Instagram Ads' }; o.source = P[o.source.toLowerCase()] || o.source; o.created = readDate(o.created);
      if (!/^\+\d{9,15}$/.test(phone(o.phone)) && !/.+@.+\..+/.test(o.email || '')) { skipped++; continue; }
      const res = await addLead(o, !v.ring); res.repeat ? repeat++ : added++; if (n % 5 === 0) pct(f, n + 1, rows.length);
    }
    toast(`${added} added${repeat ? `, ${repeat} joined to existing leads` : ''}${skipped ? `, ${skipped} skipped (no phone or email)` : ''}`, '#leads'); table = null;
  },
  staff(v, id) { return save('staff/' + (id || newKey()), { name: v.name.trim(), branch: v.branch || '', phone: phone(v.phone), receives: v.receives, active: v.active }, 'set', 'Saved'); },
  profile: v => S.me ? save('links/' + S.me, { staff: v.staff }, 'set', 'Saved') : (toast('You need to be signed in to choose a name.', null, true), false),
  setup(v) { const l = x => [...new Set(x.split('\n').map(s => s.trim()).filter(Boolean))]; return config({ name: v.name.trim(), phone: v.sphone.trim(), branches: l(v.branches), grades: l(v.grades), sources: l(v.sources), autoAssign: v.auto }); },
  dispositions(v, _, f) { const rows = $$('.disps li', f).map(li => ({ name: $('[data-k=name]', li).value.trim(), stage: $('[data-k=stage]', li).value, fu: $('[data-k=fu]', li).checked, stop: !!$('[data-k=stop]', li).value })); if (!rows.length || new Set(rows.map(r => r.name.toLowerCase())).size < rows.length) { toast('Each disposition needs its own name.', null, true); return false; } return config({ dispositions: rows }); },
  template(v, id) { return save('templates/' + (id || newKey()), { name: v.name, channel: v.channel, subject: v.subject || '', body: v.body }, 'set', 'Saved'); },
  rule(v, id) { if (v.trigger !== 'created' && !v.disposition) { toast('Choose the disposition for this rule.', null, true); return false; } return save('rules/' + (id || newKey()), { name: v.name, trigger: v.trigger, disposition: v.trigger === 'created' ? '' : v.disposition, template: v.template, minutes: Math.max(0, Math.round(v.amount * v.unit)), onlyNew: v.onlyNew, active: true }, 'set', 'Saved'); },
  async delete(_, id) { if (await save('leads/' + id, null, 'delete', 'Lead deleted')) location.hash = 'leads'; else return false; },
  async samples(_, __, f) { const s = all().filter(l => l.sample), st = Object.entries(S.staff).filter(([, x]) => x.sample); let n = 0; for (const l of s) { await write('leads/' + l.id, null, 'delete'); if (++n % 5 === 0) pct(f, n, s.length); } for (const [k] of st) await write('staff/' + k, null, 'delete'); toast('Samples removed'); },
};
const config = patch => save('config/main', { ...S.cfg, ...patch }, 'set', 'Saved');
const ACT = {
  ...MOREACT,
  close: () => sheet.close(),
  add: () => open('Add a lead', leadForm({}, true), 'lead', 'Save lead'),
  edit: b => open('Edit lead', leadForm(S.leads.get(b.dataset.id)), 'edit', 'Save', b.dataset.id),
  delete: b => open('Delete this lead?', '<p>The lead and its whole history will be gone. This cannot be undone.</p>', 'delete', 'Delete', b.dataset.id),
  'clear-samples': () => open('Remove all sample leads?', '<p>This deletes the invented leads and sample counsellors. Real leads stay.</p>', 'samples', 'Remove samples'),
  clear: () => { L = {}; $('#q').value = ''; page = 1; render(); },
  import: () => open('Import leads', `<div class="stack">${field('csv', 'Choose a CSV file', '<input type="file" id="csv" accept=".csv,.tsv,.txt,text/csv">')}${area('paste', 'Or paste rows from Excel, with the heading line', '', 'rows="6"')}</div>`, 'paste', 'Continue'),
  async export() {
    const cols = { student: 'Student', parent: 'Parent', phone: 'Phone', altPhone: 'Other phone', email: 'Email', grade: 'Grade', branch: 'Branch', source: 'Source', campaign: 'Campaign', stage: 'Stage', disposition: 'Disposition', owner: 'Counsellor', followup: 'Follow-up', created: 'Received', city: 'City', message: 'Message' };
    const cell = v => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v) && !/^\+\d+$/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }; // stops a name such as "=HYPERLINK(…)" from running in Excel
    const val = (l, k) => k === 'stage' ? STAGES[l.stage] : k === 'owner' ? S.staff[l.owner]?.name : k === 'followup' || k === 'created' ? (l[k] ? localInput(l[k]).replace('T', ' ') : '') : l[k];
    try { await downloads.save({ filename: `leads-${localInput(Date.now()).slice(0, 10)}.csv`, data: '\uFEFF' + [Object.values(cols), ...filtered().map(l => Object.keys(cols).map(k => val(l, k)))].map(r => r.map(cell).join(',')).join('\r\n') }); } catch (e) { if (e.code !== 'declined') toast('The file could not be saved here.', null, true); }
  },
  async bulk(b) { const to = $('#bulk-to').value; if (!to) return toast('Choose a counsellor first.', null, true); const owner = to === 'none' ? '' : to; b.disabled = true; let n = 0; for (const id of [...picked]) if (S.leads.has(id) && await note(id, { owner, assignedAt: Date.now() }, 'assign', owner ? 'Assigned to ' + S.staff[owner].name : 'Unassigned')) n++; picked.clear(); toast(`${n} ${n === 1 ? 'lead' : 'leads'} assigned`); render(); },
  staff: b => { const s = S.staff[b.dataset.id] || {}; open(b.dataset.id ? 'Edit counsellor' : 'Add counsellor', `<div class="form2">${input('name', 'Name', s.name, 'required')}${input('phone', 'Phone', s.phone, 'type="tel"', '', 'Used in messages to parents.')}${select('branch', 'Branch', opts(branchList(), s.branch, 'All branches'))}<div>${check('receives', 'Gets new leads', s.receives !== false)}${check('active', 'Active', s.active !== false)}</div></div>`, 'staff', 'Save', b.dataset.id); },
  tpl: b => { const t = templates()[b.dataset.id] || { channel: 'whatsapp' }; open(b.dataset.id ? 'Edit text' : 'Add a text', `<div class="stack">${input('name', 'Name', t.name, 'required')}${select('channel', 'Channel', opts({ whatsapp: 'WhatsApp', email: 'Email' }, t.channel))}${input('subject', 'Subject (email only)', t.subject)}${area('body', 'Text', t.body, 'rows="8" required', '', 'You can use {{parent_name}}, {{student_name}}, {{grade}}, {{school_name}}, {{school_phone}}, {{counsellor_name}}, {{followup_date}} and {{followup_time}}.')}</div>`, 'template', 'Save', b.dataset.id); },
  rule: b => { const r = rules()[b.dataset.id] || { trigger: 'created', minutes: 0 }, unit = r.minutes && r.minutes % 1440 === 0 ? 1440 : r.minutes && r.minutes % 60 === 0 ? 60 : 1; open(b.dataset.id ? 'Edit rule' : 'Add a rule', `<div class="form2">${input('name', 'Name', r.name, 'required', 'full')}${select('trigger', 'When', opts({ created: 'A new enquiry arrives', disposition: 'A disposition is recorded', before: 'Before a follow-up' }, r.trigger))}${select('disposition', 'Which disposition', dispOpts(r.disposition, 'Not needed for new enquiries'))}${input('amount', 'Wait, or time before', r.minutes / unit, 'type="number" min="0" step="any" required')}${select('unit', 'Unit', opts({ 1: 'Minutes', 60: 'Hours', 1440: 'Days' }, unit))}${select('template', 'Text to prepare', opts(Object.fromEntries(Object.entries(templates()).map(([k, t]) => [k, (t.channel === 'email' ? 'Email: ' : 'WhatsApp: ') + t.name])), r.template), 'required', 'full')}<div class="full">${check('onlyNew', 'Only if nobody has called yet', r.onlyNew)}</div></div>`, 'rule', 'Save', b.dataset.id); },
  'rule-toggle': b => { const r = rules()[b.dataset.id]; save('rules/' + b.dataset.id, { ...r, active: !r.active }, 'set'); },
  skip: b => save('leads/' + b.dataset.id, { todo: { [b.dataset.key]: null } }),
  ack: b => save('leads/' + b.dataset.id, { ack: Date.now() }),
  'ack-all': async () => { for (const l of fresh()) if (!await save('leads/' + l.id, { ack: Date.now() })) break; },
  'disp-add': b => { const f = b.closest('form'), ul = $('.disps', f); f.dataset.dirty = 1; ul.insertAdjacentHTML('beforeend', dispRow({ name: '', stage: 'contacted', fu: true }, newKey())); $('li:last-child input', ul).focus(); },
  'disp-del': b => { b.closest('form').dataset.dirty = 1; b.closest('li').remove(); },
  async test() { await unlock(); try { await addLead({ parent: 'Test Parent', student: 'Test Student', phone: '+91000' + String(Date.now()).slice(-7), grade: S.cfg.grades[0], branch: branchList()[0] || '', source: 'Website', sample: true, message: 'This is a test enquiry.', waConsent: true, ...(mine() && { owner: mine() }) }); } catch (e) { toast('Not saved. ' + (WHY[e.code] || 'Please try again.'), null, true); } },
};
FORMS.paste = v => { if (!v.paste.trim()) { toast('Choose a file or paste some rows.', null, true); return false; } readTable(v.paste); return 'keep'; };

document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  if (f.id === 'search') { page = 1; location.hash === '#leads' ? render() : location.hash = 'leads'; return; }
  if (f.dataset.ask !== undefined) { const q = $('#askq', f).value.trim(); document.activeElement?.blur?.(); if (f.dataset.ask) { askLead = { id: f.dataset.ask, q }; $('#ask-out').innerHTML = askOut(f.dataset.ask); } else { A = { ...A, q, topic: '' }; render(); } return; }
  if (!f.dataset.form || f.dataset.sending) return;
  const v = Object.fromEntries($$('[name]', f).filter(x => x.type !== 'file').map(x => [x.name, x.type === 'checkbox' ? x.checked : x.value])), inSheet = sheet.contains(f), b = $('button:not([type=button])', f);
  f.dataset.sending = 1; if (b) b.disabled = true; let r;
  try { r = await FORMS[f.dataset.form](v, f.dataset.id, f); } catch (x) { console.error(x); toast('Not saved. ' + (WHY[x.code] || 'Please check your connection and try again.'), null, true); r = false; }
  delete f.dataset.sending; if (b) b.disabled = false;
  if (r === false || r === 'keep') return;
  delete f.dataset.dirty; if (inSheet) sheet.close(); document.activeElement?.blur?.(); render();
});
document.addEventListener('click', e => {
  if (!e.target.closest('#side,#burger')) $('#side').classList.remove('open');
  const t = e.target.closest('[data-act],[data-go],[data-stage],[data-page],[data-talk],[data-min],[data-day],[data-play],[data-sent],[data-call],[data-hist],[data-askset]'); if (!t) { if (e.target.closest('#nav a')) $('#side').classList.remove('open'); return; }
  const d = t.dataset;
  if (d.act) ACT[d.act](t);
  else if (d.call) called(t);
  else if (d.hist) { hist = d.hist; const box = document.createElement('div'); box.innerHTML = VIEWS.lead(route()[1]); $('#history').replaceWith($('#history', box)); }
  else if (d.askset) { e.preventDefault(); A = JSON.parse(d.askset); render(); }
  else if (d.go) { L = JSON.parse(d.go); page = 1; $('#q').value = ''; }
  else if (d.stage !== undefined) { e.preventDefault(); L.stage = d.stage; page = 1; render(); }
  else if (d.page) { page += +d.page; render(); scrollTo(0, 0); }
  else if (d.talk) { talk = d.talk; const old = $$('#disp,#main form[data-form=disposition] [name]').map(x => [x.id, x.value]), dirty = $('#main form[data-form=disposition]').dataset.dirty; render(); old.forEach(([i, v]) => { const n = document.getElementById(i); if (n) n.value = v; }); if (dirty) $('#main form[data-form=disposition]').dataset.dirty = 1; }
  else if (d.play) unlock().then(() => d.play === 'ring' ? ringOnce() : play(d.play));
  else if (d.sent) { const l = S.leads.get(d.id), x = l.todo[d.sent], m = templates()[x.tpl]; note(d.id, { todo: { [d.sent]: { done: Date.now() } } }, 'message', `${m.channel === 'email' ? 'Email' : 'WhatsApp'} opened: ${m.name}`, fill(m.body, l)); }
  else { const x = new Date(); if (d.min) x.setMinutes(x.getMinutes() + +d.min); else { x.setDate(x.getDate() + +d.day); x.setHours(11, 0, 0, 0); } $('#followup').value = localInput(x); t.closest('form').dataset.dirty = 1; }
});
document.addEventListener('input', e => { const f = e.target.closest('form[data-form]'); if (f) f.dataset.dirty = 1; });
document.addEventListener('change', async e => {
  const t = e.target, box = t.closest('[data-filter]');
  if (box) { const o = box.dataset.filter === 'F' ? F : L; o[t.name] = t.value; page = 1; const n = t.name; render(); $(`[data-filter] [name="${n}"]`)?.focus(); }
  else if (t.parentElement.id === 'viewas') { store.set('crm-view', t.value); t.blur(); L = {}; page = 1; picked.clear(); painted = ''; if (route()[0] === 'dashboard' || route()[0] === 'person') { location.hash = 'dashboard'; } render(); alarm(); scrollTo(0, 0); }
  else if (t.id === 'chatfile' && t.files[0]) { const file = t.files[0]; t.value = ''; await readChat(file, t.dataset.id); }
  else if (t.id === 'disposition' && t.form.dataset.form === 'disposition') $('#followup').required = !!S.cfg.dispositions.find(d => d.name === t.value)?.fu;
  else if (t.id === 'tpl') { const m = templates()[t.value], l = S.leads.get(t.form.dataset.id); t.form.body.value = m ? fill(m.body, l) : ''; if (t.form.subject) t.form.subject.value = m ? fill(m.subject, l) : ''; }
  else if (t.id === 'csv' && t.files[0]) { const b = await t.files[0].arrayBuffer(), u = new Uint8Array(b); if (u[0] === 80 && u[1] === 75) return toast('That is an Excel file. Save it as CSV, or copy the rows and paste them.', null, true); readTable(new TextDecoder(u[0] === 255 && u[1] === 254 ? 'utf-16le' : 'utf-8').decode(b)); } // Meta exports UTF-16
  else if (t.id === 'tick-all') { $$('[data-pick]').forEach(c => { c.checked = t.checked; t.checked ? picked.add(c.dataset.pick) : picked.delete(c.dataset.pick); }); bulkBar(); }
  else if (t.dataset.pick) { t.checked ? picked.add(t.dataset.pick) : picked.delete(t.dataset.pick); bulkBar(); }
  else if (t.id === 's-volume' || t.id === 's-ring') { store.set(t.id === 's-ring' ? 'crm-ring' : 'crm-volume', t.value); await unlock(); ringOnce(); }
  else if (t.id === 's-followup') store.set('crm-mute-followup', t.checked ? '0' : '1');
});
function bulkBar() { const b = $('#bulkbar'); if (b) { b.hidden = !picked.size || !!viewAs(); $('b', b).textContent = picked.size + ' selected'; } }
document.addEventListener('focusout', () => setTimeout(() => { if (stale && !busy()) render(); }, 400));
let typing; $('#q').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { page = 1; location.hash === '#leads' ? render() : $('#q').value && (location.hash = 'leads'); }, 250); });
addEventListener('hashchange', () => { if (sheet.open) sheet.close(); picked.clear(); render(); opened(); scrollTo(0, 0); });
$('#burger').innerHTML = icon('menu'); $('#burger').onclick = e => e.currentTarget.setAttribute('aria-expanded', $('#side').classList.toggle('open'));
$('#search-i').innerHTML = icon('search'); $('#ring-i').innerHTML = icon('bell'); $('#addlead').innerHTML = icon('plus') + '<span>Add lead</span>'; $('#sound').innerHTML = icon('bell') + '<span></span>';
/* Opening your own or an unclaimed lead answers its alarm. A manager looking in does not silence it for the counsellor. */
function opened() { const [r, id] = route(), l = S.leads.get(id); if (r === 'lead' && l && !l.ack && S.canWrite && mayOpen(l) && (!l.owner || !mine() || l.owner === mine())) save('leads/' + id, { ack: Date.now() }); }

/* ---------- alarm and sounds: browsers need one click before a page may play sound ---------- */
let audio, ringing = false, beat = 0; const bell = $('#sound');
const unlocked = () => audio?.state === 'running', volume = () => Math.min(1, Math.max(.05, (store.get('crm-volume') ?? 70) / 100));
async function unlock() { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; audio ??= new A(); if (!unlocked()) await Promise.race([audio.resume().catch(() => {}), pause(400)]); paintBell(); }
function paintBell() { const off = store.get('crm-ring') === 'off', on = !off && unlocked(); bell.classList.toggle('on', on); bell.classList.toggle('off', !off && !on); $('span', bell).textContent = off ? 'Alarm muted' : on ? 'Alarm on' : 'Turn on alarm'; bell.title = off ? 'You muted the alarm in My profile' : on ? 'Click to hear a test ring' : 'Your browser needs one click before it can play sound'; }
function tone(freq, at, len, vol = .6) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at; o.type = 'triangle'; o.frequency.value = freq; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol * volume(), t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + .05); }
const SOUNDS = { off() {}, bell: () => [0, .18, .36, .9, 1.08, 1.26].forEach((t, i) => tone(i % 3 === 1 ? 1175 : 880, t, .17)), phone: () => [0, 1].forEach(r => { for (let i = 0; i < 10; i++) tone(i % 2 ? 1320 : 1050, r + i * .06, .07); }), siren: () => [0, .4, .8, 1.2].forEach(t => { tone(740, t, .2); tone(988, t + .2, .2); }), soft: () => [523, 659, 784].forEach((f, i) => tone(f, i * .2, .5)), followup: () => { tone(660, 0, .35); tone(880, .22, .5); } };
const play = n => { if (unlocked()) (SOUNDS[n] || SOUNDS.bell)(); }, ringOnce = () => play(store.get('crm-ring') || 'bell');
bell.onclick = async () => { if (store.get('crm-ring') === 'off') { location.hash = 'profile'; return; } await unlock(); ringOnce(); };
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (!unlocked()) unlock(); }, true));
const fresh = () => leads().filter(l => !l.ack && !closed(l) && (!mine() || !S.staff[l.owner] || l.owner === mine())).sort((a, b) => b.alerted - a.alerted);
let painted = '';
function alarm() {
  const n = fresh(), was = ringing; ringing = n.length > 0; $('#alarm').hidden = !ringing; if (!ringing) { painted = ''; return; }
  const key = n.map(l => l.id + l.alerted + l.owner).join(); if (key === painted) return; painted = key;
  $('#alarm-h').textContent = n.length === 1 ? 'New enquiry' : n.length + ' new enquiries';
  $('#alarm-list').innerHTML = n.slice(0, 3).map(l => `<li><b>${esc(title(l))}</b><p>${esc([l.grade, l.source, S.staff[l.owner]?.name || 'Unassigned'].filter(Boolean).join(' · '))}</p><div class="row">${l.phone ? tel(l.phone, l.id, 'Call ' + esc(l.phone), 'btn small primary') : ''}<a class="btn small" href="#lead-${esc(l.id)}">Open</a><button class="btn small" data-act="ack" data-id="${esc(l.id)}">Got it</button></div></li>`).join('') + (n.length > 3 ? `<li><a href="#leads" data-go="${esc('{"show":"waiting"}')}">See all ${n.length}</a></li>` : '');
  beat = 0; ringOnce();
}
function tick() {
  if (ringing && ++beat % 5 === 0) ringOnce();
  const done = JSON.parse(store.get('crm-due') || '[]'), now = Date.now();
  leads().filter(l => l.followup && l.followup <= now && l.followup > now - 9e5 && !closed(l) && (!mine() || l.owner === mine()) && !done.includes(l.id + l.followup)).forEach(l => { done.push(l.id + l.followup); store.set('crm-due', JSON.stringify(done.slice(-50))); if (store.get('crm-mute-followup') !== '1') play('followup'); toast(`Follow-up due now: ${title(l)}, ${clock(l.followup)}`, '#lead-' + l.id); });
}
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000)']))); w.onmessage = tick; w.onerror = () => setInterval(tick, 1000); } catch { setInterval(tick, 1000); } // a worker keeps time in background tabs
setInterval(() => { if (S.ready) { chrome(); if (!busy() && !sheet.open && ['messages', 'followups'].includes(route()[0])) render(); } }, 60000);

/* ---------- start ---------- */
const banner = t => { $('#banner').hidden = !t; $('#banner').textContent = t || ''; };
let restore; // what was being typed when a new version of this page arrived
window.claude?.hot?.snapshot?.(() => ({ sheet: sheet.open ? sheet.innerHTML : '', talk, fields: $$('form[data-form] [id]').filter(x => 'value' in x && x.type !== 'file' && x.tagName !== 'BUTTON').map(x => [x.id, x.type === 'checkbox' ? x.checked : x.value]) }));
window.claude?.hot?.ready?.(d => { restore = d; });
function putBack() { if (!restore?.fields) return; const r = restore; restore = null; talk = r.talk || talk; render(); if (r.sheet) { sheet.innerHTML = r.sheet; sheet.showModal(); } r.fields.forEach(([i, v]) => { const n = document.getElementById(i); if (!n) return; if (n.type === 'checkbox') { if (n.checked !== v) { n.checked = v; n.form && (n.form.dataset.dirty = 1); } } else if (n.value !== v) { n.value = v; n.form && (n.form.dataset.dirty = 1); } }); }
async function start() {
  paintBell();
  if (!window.claude?.use) { $('#main').innerHTML = '<p class="status">This page could not start. Reload it to try again.</p>'; return; }
  user = await claude.use('user');
  if (user) { S.me = await user.id(); S.admin = await user.canEdit(); S.canWrite = (await user.can('data.write')) !== false; }
  claude.use('downloads').then(d => { downloads = d; if (S.ready && !busy()) render(); });
  db = await claude.use('db');
  if (!db) { $('#main').innerHTML = '<div class="card empty big"><h2>The CRM could not open its database</h2><p>Your browser is blocking storage for this site. Allow it, or leave private browsing, then reload.</p></div>'; return; }
  if (!S.canWrite) { $('#main').innerHTML = '<div class="card empty big"><h2>You need Contributor access</h2><p>Leads hold families\u2019 contact details, so this CRM only opens for its team. Ask the owner to add you as a Contributor under Share.</p></div>'; $('#addlead').hidden = true; return; }
  const got = new Set(), slow = setTimeout(() => banner('The database has not answered yet. Still trying…'), 10000);
  const watch = (name, use) => db.collection(name).onSnapshot(snap => {
    use(snap); if (!snap.metadata.fromCache || snap.size) got.add(name);
    if (got.size === 6 && !S.ready) { S.ready = true; names(); render(); opened(); alarm(); putBack(); }
    else changed();
    if (!snap.metadata.fromCache && S.ready) { clearTimeout(slow); banner(''); }
  }, e => { clearTimeout(slow); console.error(name, e); banner('The connection to the database was lost. Reload the page to continue.'); });
  const into = key => snap => { S[key] = Object.fromEntries(snap.docs.map(d => [d.id, d.data()])); };
  watch('leads', snap => { S.leads = new Map(snap.docs.map(d => [d.id, { ...d.data(), id: d.id }])); });
  watch('staff', into('staff')); watch('templates', into('tpl')); watch('rules', into('rules')); watch('links', snap => { into('links')(snap); names(); });
  watch('config', snap => { S.cfg = { ...DEFAULTS, ...snap.docs.find(d => d.id === 'main')?.data() }; const kb = snap.docs.find(d => d.id === 'kb'); S.hasKb = !!kb; S.kb = kb?.data().items || {}; });
}
async function names() { // people are looked up each time, never stored
  const ids = [...new Set([S.me, ...Object.keys(S.links), ...all().flatMap(l => Object.values(l.log || {}).map(a => a?.by))].filter(Boolean))]; if (!user || !ids.length) return;
  const p = await user.profiles(ids); let diff = false; for (const i of ids) if (p[i]?.name && S.names[i] !== p[i].name) { S.names[i] = p[i].name; diff = true; } if (diff) changed();
}
start();
