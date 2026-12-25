'use strict';
/* Counsellor dashboard, Ask me, calls and WhatsApp chats. Loaded before app.js, which adds these to its own views, forms and actions. */
let A = { q: '', school: '', topic: '' }, askLead = { id: '', q: '' }, hist = 'all';
KB.forEach(k => { let h = 5381; for (const c of k.s + k.q) h = (h * 33 ^ c.codePointAt(0)) >>> 0; k.id = 'k' + h.toString(36); }); // stays the same when answers are added above it
const answers = () => [...KB.filter(k => !S.kb[k.id]), ...Object.entries(S.kb).filter(([, k]) => k && !k.deleted).map(([id, k]) => ({ ...k, id }))];
const kbSchools = () => [...new Set(KB.map(k => k.s).filter(Boolean))].sort();
/** A number that opens the phone's dialler. With a lead, the tap goes into its history. */
const inFrame = window !== window.top;
const tel = (n, id = '', html = esc(n), cls = '') => `<a href="tel:${esc(n.replace(/[^\d+]/g, ''))}"${id ? ` data-call="${esc(id)}"` : ''}${cls ? ` class="${cls}"` : ''}${inFrame ? ' target="_blank" rel="noopener"' : ''}>${html}</a>`;
const telText = (s, id) => esc(s).replace(/(?<![\d₹.,/@+-])(?:\+?91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?![\d@])|(?<![\d₹.,/@+-])\+91[ -]?\d{2,4}[ -]?\d{6,8}(?![\d@])|(?<![\d₹.,/@+-])0\d{2}[ -]?\d{8}(?!\d)/g, m => tel(phone(m), id, m));
/** Every call, note and message, with the counsellor who did it */
const doer = (l, a) => a.staff || (a.by ? S.links[a.by]?.staff || '' : l.owner || '');
const work = (types, from = 0) => all().flatMap(l => Object.values(l.log || {}).filter(a => a && a.at >= from && types.includes(a.type)).map(a => ({ l, a, who: doer(l, a) })));
const mid = v => { v = v.filter(x => x != null).sort((a, b) => a - b); return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null; };
const share = (a, b) => b ? Math.round(100 * a / b) + '%' : '—';
const feedRow = ({ l, a }, by) => `<li class="a-${esc(a.type)}"><b>${esc(a.title)}</b> <a href="#lead-${esc(l.id)}">${esc(title(l))}</a><small>${by ? esc(by) + ' · ' : ''}${when(a.at)}</small></li>`;

/** One counsellor's performance and today's work */
function person(key, self) {
  const s = S.staff[key]; if (!s) return '<div class="card empty big"><h2>That person is not in the team</h2><p><a class="btn" href="#dashboard">Back to the dashboard</a></p></div>';
  const days = +F.days || 30, from = midnight(Date.now(), 1 - days), prev = midnight(Date.now(), 1 - 2 * days), first = s.name.split(' ')[0];
  const own = all().filter(l => l.owner === key), open = own.filter(l => !closed(l)), calls = work(['disposition'], prev), my = calls.filter(c => c.who === key), now = my.filter(c => c.a.at >= from), before = my.length - now.length, today = sum(now, c => c.a.at >= midnight());
  const results = ls => { ls = ls.filter(l => l.created >= from); return { n: ls.length, spoken: share(sum(ls, l => l.rank >= 2), ls.length), visits: share(sum(ls, l => l.rank >= 4), ls.length), won: share(sum(ls, l => l.stage === 'admitted'), ls.length), resp: mid(ls.map(l => l.firstAt ? l.firstAt - l.created : null)) }; };
  const team = activeStaff().map(x => x[0]), me = results(own), avg = team.length >= 3 ? results(all().filter(l => team.includes(l.owner))) : null; // a smaller team's average would give someone away
  const wait = sum(open, waiting), late = sum(open, overdue), end = midnight(Date.now(), 1), later = sum(open, l => l.followup >= Date.now() && l.followup < end), won = sum(own, l => l.stage === 'admitted' && (l.admittedAt || l.created) >= from);
  const todo = open.filter(l => waiting(l) || (l.followup && l.followup < end)).sort((a, b) => waiting(b) - waiting(a) || (b.priority === 'hot') - (a.priority === 'hot') || (a.followup || a.created) - (b.followup || b.created)).slice(0, 12);
  const day = new Map(); for (let t = midnight(Date.now(), 1 - Math.max(7, days)); t <= Date.now(); t = midnight(t, 1)) day.set(t, 0); my.forEach(c => { const t = midnight(c.a.at); if (day.has(t)) day.set(t, day.get(t) + 1); });
  const pts = [...day].map(([t, n]) => ({ label: new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), n }));
  const said = Object.entries(now.reduce((o, c) => { o[c.a.title] = (o[c.a.title] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8), delta = before ? Math.round(100 * (now.length - before) / before) : null;
  const recent = work(['disposition', 'note', 'call', 'chat', 'message']).filter(c => c.who === key && (!self || mayOpen(c.l))).sort((a, b) => b.a.at - a.a.at).slice(0, 10), go = o => esc(JSON.stringify({ owner: key, ...o }));
  const line = (n, a, b) => `<tr><td>${n}</td><td class="num"><b>${a}</b></td>${avg ? `<td class="num">${b}</td>` : ''}</tr>`;
  return `<div class="head"><div>${self ? '' : '<p><a href="#dashboard">← Admin dashboard</a></p>'}<h1>${self ? 'My dashboard' : esc(s.name)}</h1><p>${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${s.branch ? ' · ' + esc(s.branch) : ''}</p></div><form class="filters" data-filter="F"><select name="days" aria-label="Period">${opts({ 7: 'Last 7 days', 30: 'Last 30 days', 90: 'Last 90 days' }, days)}</select></form></div>
<div class="kpis"><div class="kpi lead"><span>Calls recorded</span><b>${now.length}</b><small>${today} today${delta === null ? '' : ` · ${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}% vs before`}</small></div>
<a class="kpi${wait ? ' alert' : ''}" href="#leads" data-go="${go({ show: 'waiting' })}"><span>Waiting for first call</span><b>${wait}</b><small>${wait ? 'call these first' : 'all answered'}</small></a>
<a class="kpi${late ? ' alert' : ''}" href="#leads" data-go="${go({ show: 'overdue' })}"><span>Overdue follow-ups</span><b>${late}</b><small>${later} more due today</small></a>
<a class="kpi" href="#leads" data-go="${go({})}"><span>Open leads</span><b>${open.length}</b><small>${me.n} received in this period</small></a>
<div class="kpi"><span>Typical first response</span><b>${duration(me.resp)}</b><small>median, enquiry to first call</small></div><div class="kpi"><span>Admissions</span><b>${won}</b><small>in this period</small></div></div>
<div class="grid2"><section class="card flush wide2"><h2>${self ? 'Call today' : 'To call today'} <span class="count">${wait + late + later}</span></h2>${todo.length ? `<ul class="due">${todo.map(l => `<li><span class="${waiting(l) || overdue(l) ? 'late' : ''}">${waiting(l) ? 'New, waiting ' + duration(Date.now() - l.created) : when(l.followup)}</span><span><a class="name" href="#lead-${esc(l.id)}">${esc(title(l))}</a><small>${esc([l.student && l.parent, l.grade, l.branch].filter(Boolean).join(' · '))}</small></span><span>${pill(l.stage)}<small>${esc(l.disposition || 'Not contacted yet')}</small></span>${l.phone ? tel(l.phone, l.id, icon('phone') + 'Call', 'btn small primary') : ''}</li>`).join('')}</ul>` : '<p class="empty">Nothing is waiting. Every new lead has been called and no follow-up is due today.</p>'}</section>
<figure class="card"><figcaption><h2>Calls recorded each day</h2><details class="tbl"><summary>View as table</summary><table><tr><th>Day</th><th class="num">Calls</th></tr>${pts.map(p => `<tr><td>${esc(p.label)}</td><td class="num">${p.n}</td></tr>`).join('')}</table></details></figcaption><div class="line" role="img" aria-label="Line chart of calls recorded each day" data-points="${esc(JSON.stringify(pts))}"></div></figure>
<figure class="card"><figcaption><h2>What happened on the calls</h2></figcaption>${said.length ? `<ul class="bars plainbars">${said.map(([k, n]) => `<li><div><span class="bl">${esc(k)}</span><span class="bt"><i style="width:${100 * n / said[0][1]}%"></i></span><b>${n}</b></div></li>`).join('')}</ul>` : '<p class="empty">No calls recorded in this period.</p>'}</figure>
<section class="card"><h2>Results</h2><p class="muted">For the leads received in this period</p><div class="scroll"><table><tr><th></th><th class="num">${self ? 'Me' : esc(first)}</th>${avg ? '<th class="num">Team average</th>' : ''}</tr>${line('Calls recorded', now.length, avg && Math.round(10 * sum(calls, c => c.a.at >= from && team.includes(c.who)) / team.length) / 10)}${line('Spoken to', me.spoken, avg?.spoken)}${line(STAGES.visit, me.visits, avg?.visits)}${line('Admissions', me.won, avg?.won)}${line('First response', duration(me.resp), duration(avg?.resp))}</table></div></section>
<section class="card"><h2>${self ? 'What I did last' : 'Latest work'}</h2>${recent.length ? `<ol class="feed short">${recent.map(c => feedRow(c)).join('')}</ol>` : '<p class="empty">Calls and notes will show here.</p>'}</section></div>`;
}

const hit = (k, id) => `<div class="row"><button type="button" class="btn small" data-act="copy" data-text="${esc(k.a)}">${icon('copy')}Copy</button>${id ? `<button type="button" class="btn small" data-act="ask-use" data-id="${esc(id)}" data-text="${esc(k.a)}">Put in my message</button>` : `<a class="btn small" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(k.a)}">${icon('chat')}Share</a>${boss() ? `<button type="button" class="btn small" data-act="kb" data-id="${esc(k.id)}">Edit</button>` : ''}`}</div>`;
function askOut(id) {
  if (!askLead.q || askLead.id !== id) return '';
  const l = S.leads.get(id), r = kbSearch(answers(), askLead.q, kbSchools().includes(l?.branch) ? l.branch : '', '', 4);
  return (r.length ? r.map((k, i) => `<details${i ? '' : ' open'}><summary>${esc(k.q)}${k.s ? ` <span class="tag">${esc(k.s)}</span>` : ''}</summary><p style="white-space:pre-wrap">${telText(k.a)}</p>${hit(k, id)}</details>`).join('') : '<p class="empty">Nobody has saved an answer to that yet.</p>') + '<p><a href="#ask">All answers</a></p>';
}
const askCard = id => `<section class="card" id="askme"><h2>Ask me</h2><form data-ask="${esc(id)}"><input id="askq" type="search" value="${esc(askLead.id === id ? askLead.q : '')}" placeholder="Fee for Class 5?" aria-label="Ask about the school" autocomplete="off"><button class="btn">Ask</button></form><div id="ask-out">${askOut(id)}</div></section>`;

const MORE = {
  person: key => viewAs() ? person(viewAs(), true) : person(key, false),
  ask() {
    const list = answers(), schools = kbSchools(), start = !A.q && !A.topic, topics = {}; list.filter(k => !A.school || !k.s || k.s === A.school).forEach(k => { topics[k.t] = (topics[k.t] || 0) + 1; });
    const found = start ? [] : kbSearch(list, A.q, A.school, A.topic, A.q ? 12 : 200), set = o => esc(JSON.stringify({ ...A, ...o }));
    return `<div class="head"><div><h1>Ask me</h1><p>Answers about the schools, taken from their websites</p></div>${boss() ? '<button class="btn" data-act="kb">Add an answer</button>' : ''}</div>
<form class="askbox" data-ask="" role="search">${icon('search')}<input id="askq" type="search" value="${esc(A.q)}" placeholder="Fee for Class 5, bus to Najafgarh, nursery age…" aria-label="Your question" autocomplete="off"><button class="btn primary">Ask</button></form>
<nav class="tabs" aria-label="School">${[['', 'Both schools'], ...schools.map(s => [s, s])].map(([k, n]) => `<a href="#ask" data-askset="${set({ school: k })}"${A.school === k ? ' aria-current="true"' : ''}>${esc(n)}</a>`).join('')}</nav>
<nav class="chips" aria-label="Topic">${Object.entries(topics).map(([t, n]) => `<a href="#ask" data-askset="${set({ q: '', topic: A.topic === t ? '' : t })}"${A.topic === t ? ' aria-current="true"' : ''}>${esc(t)} <em>${n}</em></a>`).join('')}</nav>
${start ? `<section class="card"><h2>Try asking</h2><ul class="try">${['What is the fee for Class 5?', 'Nursery fee at Naraina', 'Documents for nursery admission', 'Last date for the nursery form', 'Bus to Najafgarh', 'Commerce subjects in Class 11', 'What age for LKG?', 'Phone number of the Naraina school'].map(q => `<li><a href="#ask" data-askset="${set({ q })}">${esc(q)}</a></li>`).join('')}</ul></section>`
    : !found.length ? `<div class="card empty big"><h2>Nobody has saved an answer to that yet</h2><p>Try fewer words, or look through the topics above.${boss() ? ' You can also add the answer yourself.' : ' Your admin can add it.'}</p></div>`
    : `<ol class="answers">${found.map(k => `<li class="card"><h2>${esc(k.q)}</h2><p style="white-space:pre-wrap">${telText(k.a)}</p><footer>${k.s ? `<span class="tag">${esc(k.s)}</span>` : ''}<small>${esc(k.t)} · ${k.at ? 'updated ' + when(k.at) : 'from the website, December 2026'}${/^https:/.test(k.u || '') ? ` · <a href="${esc(k.u)}" target="_blank" rel="noopener">See the page</a>` : ''}</small>${hit(k)}</footer></li>`).join('')}</ol>`}`;
  },
  sync: () => `<div class="head"><div><h1>WhatsApp and email</h1><p>Bring the messages from your phone into each lead's history</p></div></div><div class="split">
<section class="card stack"><h2>${icon('chat')} Add a WhatsApp chat</h2><p><span class="state on">Works here</span></p><ol class="plain"><li>In WhatsApp, open the chat with the parent.</li><li>Choose <b>Export chat</b>, then <b>Without media</b>, and save the file.</li><li>Open the lead here, choose <b>WhatsApp</b> and add the file under <b>Add a chat from your phone</b>.</li></ol><p>Adding the same chat again later only adds what is new.</p></section>
<section class="card stack"><h2>${icon('sync')} Automatic sync</h2><p><span class="state">Needs your cPanel server</span></p><p>In the full CRM, each counsellor saves their WhatsApp number and connects their mailbox. Messages with leads then appear in the history by themselves.</p><ul class="plain"><li><b>WhatsApp</b> needs the free WhatsApp Business app on the phone, linked once through a Meta partner. Ordinary WhatsApp cannot be linked.</li><li><b>Email</b> needs an app password from Google.</li></ul></section></div>`,
};

const MOREACT = {
  async copy(b) {
    try { await navigator.clipboard.writeText(b.dataset.text); } catch { const t = document.createElement('textarea'); t.value = b.dataset.text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
    toast('Copied');
  },
  'ask-use'(b) {
    const l = S.leads.get(b.dataset.id), to = phoneOk(l.phone) ? 'whatsapp' : l.email ? 'email' : ''; if (!to) return MOREACT.copy(b);
    if (talk === 'note') $(`[data-talk=${to}]`).click();
    const t = $('#talk textarea'); if (!t) return MOREACT.copy(b);
    t.value = [t.value.trim(), b.dataset.text].filter(Boolean).join('\n\n'); t.form.dataset.dirty = 1; t.focus(); t.scrollIntoView({ block: 'center' });
  },
  kb(b) {
    const k = answers().find(x => x.id === b.dataset.id) || { q: A.q, s: A.school, t: A.topic }, id = b.dataset.id || '';
    open(id ? 'Edit this answer' : 'Add an answer', `<div class="form2">${input('q', 'Question', k.q, 'required maxlength="255"', 'full')}${area('a', 'Answer', k.a, 'rows="6" required', 'full')}${select('s', 'School', opts(kbSchools(), k.s, 'Both'))}${input('t', 'Topic', k.t, 'list="topics" required maxlength="60"')}</div><datalist id="topics">${[...new Set(answers().map(x => x.t))].map(t => `<option>${esc(t)}</option>`).join('')}</datalist>${id ? `<p><button type="button" class="btn small danger" data-act="kb-del" data-id="${esc(id)}">Delete this answer</button></p>` : ''}`, 'kb', 'Save', id);
  },
  async 'kb-del'(b) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete for everyone?'; return; } if (await saveKb(b.dataset.id, { deleted: true }, 'Answer deleted')) { sheet.close(); render(); } },
  take: b => note(b.dataset.id, { owner: mine(), assignedAt: Date.now() }, 'assign', 'Taken by ' + S.staff[mine()].name, '', 'This lead is yours now'),
  'after-no'() { store.set('crm-call', ''); $('#after').hidden = true; },
  'after-yes'() { const c = JSON.parse(store.get('crm-call') || '{}'); MOREACT['after-no'](); if (c.id) { location.hash = 'lead-' + c.id; setTimeout(() => { const d = $('#disposition'); d?.scrollIntoView({ block: 'center' }); d?.focus({ preventScroll: true }); }, 300); } },
};
const saveKb = (id, k, ok) => save('config/kb', { items: { [id]: k } }, S.hasKb ? 'update' : 'set', ok);
const MOREFORMS = {
  kb: (v, id) => saveKb(id || 'n' + newKey(), { q: v.q.trim(), a: v.a.trim(), s: v.s, t: v.t.trim(), at: Date.now(), deleted: false }, 'Saved'),
  async chat(v, id) {
    const c = chatFile, l = S.leads.get(id); if (!c) return false;
    const seen = {}, had = l.log || {}, log = {}; let n = 0;
    for (const m of c.msgs) {
      const out = m.who !== v.parent, k = Math.floor(m.at / 6e4) + (out ? 'o' : 'i') + m.text; seen[k] = (seen[k] || 0) + 1; // the same "Ok" twice in a minute is two messages
      let h = 5381; for (const ch of k + seen[k]) h = (h * 33 ^ ch.codePointAt(0)) >>> 0;
      const key = 'w' + m.at.toString(36) + h.toString(36); if (had[key]) continue; // so adding a newer export only adds what is new
      log[key] = { at: Math.min(Date.now(), m.at), type: out ? 'chat' : 'reply', title: out ? 'WhatsApp from us' : 'WhatsApp from ' + (l.parent || 'the parent'), text: m.text.slice(0, 2000), ...(out && by()) }; n++;
    }
    chatFile = null;
    if (!n) { toast('Every message in that file was already here.'); return true; }
    return save('leads/' + id, { firstAt: l.firstAt || Object.values(log).find(x => x.type === 'chat' && x.at >= l.created)?.at || null, log }, 'update', `${n} WhatsApp ${n === 1 ? 'message' : 'messages'} added to the history`);
  },
};

/* ---------- calls ---------- */
/* The tap opens the phone's dialler, goes into the history, and the CRM asks afterwards how the call went. */
function called(a) {
  const l = S.leads.get(a.dataset.call), to = a.getAttribute('href').slice(4); if (!l) return;
  const last = Object.values(l.log || {}).filter(x => x?.type === 'call').reduce((m, x) => Math.max(m, x.at), 0);
  if (Date.now() - last > 6e4) save('leads/' + l.id, { ack: l.ack || Date.now(), log: entry('call', 'Called ' + to) });
  store.set('crm-call', JSON.stringify({ id: l.id, to, at: Date.now() })); setTimeout(askAfter, 4000);
}
function askAfter() {
  let c; try { c = JSON.parse(store.get('crm-call')); } catch {}
  if (!c || document.hidden || Date.now() - c.at < 3500) return;
  if (Date.now() - c.at > 36e5) return store.set('crm-call', '');
  $('#after p').textContent = `You called ${c.to}. Choose what happened and add a note while you remember it.`; $('#after').hidden = false;
}
document.addEventListener('visibilitychange', () => askAfter());

/* ---------- WhatsApp "Export chat" files ---------- */
let chatFile = null;
function parseChat(text) {
  const raw = [], re = /^\[?(\d{1,4})[/.-](\d{1,2})[/.-](\d{2,4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?(?: ?([ap])\.?m\.?)?\]?(?: -)? (.*)$/i;
  for (const line of text.replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '').replace(/\r\n/g, '\n').replace(/[\u202f\u00a0]/g, ' ').split('\n')) { const m = re.exec(line); if (m) raw.push(m); else if (raw.length) raw.at(-1)[8] += '\n' + line; }
  const us = raw.some(m => +m[2] > 12); // phones set to US English write the month first
  return raw.map(m => {
    const x = /^([^:\n]{1,80}): ([\s\S]*)$/.exec(m[8]); if (!x) return null; // "Messages are end-to-end encrypted" and the like
    let [d, mo, y] = m[1].length === 4 ? [m[3], m[2], m[1]] : us ? [m[2], m[1], m[3]] : [m[1], m[2], m[3]]; y = +y < 100 ? +y + 2000 : +y;
    const at = new Date(y, mo - 1, +d, +m[4] % (m[7] ? 12 : 24) + (/p/i.test(m[7] || '') ? 12 : 0), +m[5], +(m[6] || 0)); return at.getDate() === +d && at.getMonth() === mo - 1 ? { at: +at, who: x[1].replace(/^[ ~]+|[ ~]+$/g, ''), text: x[2].trim() } : null;
  }).filter(Boolean);
}
/** iPhones put the text file in a zip */
async function unzipText(buf) {
  const v = new DataView(buf), dec = new TextDecoder(); let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return '';
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n-- && v.getUint32(p, true) === 0x02014b50;) {
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = dec.decode(new Uint8Array(buf, p + 46, nl));
    if (/\.txt$/i.test(name)) { const data = new Blob([new Uint8Array(buf, at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), size)]); return how === 0 ? data.text() : new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return '';
}
async function readChat(file, id) {
  const l = S.leads.get(id), bad = t => toast(t, null, true); if (file.size > 1e7) return bad('That file is over 10 MB. Export the chat without media.');
  let msgs = []; try { const b = await file.arrayBuffer(), u = new Uint8Array(b); msgs = parseChat(u[0] === 80 && u[1] === 75 ? await unzipText(b) : new TextDecoder().decode(b)); } catch (e) { console.error(e); }
  if (!msgs.length) return bad('No WhatsApp messages were found in that file. Use Export chat, without media.');
  const names = [...new Set(msgs.map(m => m.who))]; if (names.length > 2) return bad('That looks like a group chat. Only a chat with one person can be added.');
  const theirs = names.find(n => (n.replace(/\D/g, '').length > 7 && [l.phone, l.altPhone].includes(phone(n))) || (l.parent && n.toLowerCase() === l.parent.toLowerCase())) || '', total = msgs.length; msgs = msgs.slice(-500); chatFile = { msgs };
  open('Add this chat', `<p>${total} messages, ${when(msgs[0].at)} to ${when(msgs.at(-1).at)}.${total > 500 ? ' The latest 500 will be added.' : ''}</p>${select('parent', 'Which name is the parent?', opts(names, theirs, 'Choose'), 'required')}`, 'chat', 'Add to the history', id);
}
