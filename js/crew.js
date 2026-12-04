// Midwest Mosh Prom crew page: one shared password (checked by the backend, never in this page).
// Room status + number, requests per DJ, the waitlist, the lineup and site settings.
(() => {
'use strict';
const CFG = window.PAWSESSED || {};
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

function resolveApi() {
  const q = new URLSearchParams(location.search).get('api');
  if (q === 'off') return '';
  if (q && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(q)) return q;
  return CFG.apiUrl || '';
}
const API = resolveApi();
const KEY = 'mmp:crewpw';
const clientId = (() => {
  try {
    let id = localStorage.getItem('mmp:crewclient');
    if (!id) { id = crypto.randomUUID ? crypto.randomUUID() : 'c' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('mmp:crewclient', id); }
    return id;
  } catch { return ''; }
})();
const getPw = () => { try { return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; } catch { return ''; } };
function setPw(pw, remember) {
  try {
    sessionStorage.setItem(KEY, pw);
    if (remember) localStorage.setItem(KEY, pw); else localStorage.removeItem(KEY);
  } catch { /* private mode */ }
}
function clearPw() { try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch { /* */ } }

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.filter((k) => k != null && k !== false));
  return e;
}
let msgTimer = 0;
function say(text, ms = 3500) {
  const m = $('#crew-msg');
  m.textContent = text;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { m.textContent = ''; }, ms);
}
const when = (t) => (t ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(t) : '');

async function call(body, { timeout = 25000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(API, { method: 'POST', body: JSON.stringify({ client: clientId, password: getPw(), ...body }), signal: ctl.signal });
    const text = await res.text();
    try { return JSON.parse(text); } catch { return { ok: false, error: 'The backend hiccuped. Try again.' }; }
  } catch (e) {
    return { ok: false, error: e.name === 'AbortError' ? 'That took too long. Try again.' : 'Couldn’t reach the backend.' };
  } finally {
    clearTimeout(timer);
  }
}

let crew = null;
let editingLineup = false;
let reqFilter = '*';
let wlFilter = 'waiting';

async function act(body, savedNode, okText) {
  const r = await call(body);
  if (r.ok && r.crew) { apply(r.crew); }
  if (!r.ok && r.code === 401) { logout('Wrong password. Log in again.'); return r; }
  if (savedNode) {
    savedNode.textContent = r.ok ? (okText || 'saved ✓') : (r.error || 'didn’t save');
    savedNode.classList.toggle('err', !r.ok);
  } else if (!r.ok) {
    say(r.error || 'didn’t save');
  } else if (okText) {
    say(okText);
  }
  return r;
}

function apply(c) {
  crew = c;
  renderRoom();
  renderRequests();
  renderWaitlist();
  renderDoor();
  if (!editingLineup) renderLineupEditor(c.lineup);
  renderSite();
  if (c.sheetUrl) { $('#sheet-link').hidden = false; $('#sheet-link a').href = c.sheetUrl; }
}

// ---------------------------------------------------------------- room
let roomDirty = false;
function renderRoom() {
  if (roomDirty) return;
  const f = $('#room-form');
  const r = $(`input[name=roomStatus][value="${crew.settings.roomStatus}"]`, f);
  if (r) r.checked = true;
  f.elements.roomNumber.value = crew.settings.roomNumber || '';
}
function initRoom() {
  const f = $('#room-form');
  f.addEventListener('input', () => { roomDirty = true; });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const status = (new FormData(f)).get('roomStatus');
    const roomNumber = f.elements.roomNumber.value.trim();
    if (status === 'open' && !roomNumber) { $('#room-saved').textContent = 'add the room number first'; $('#room-saved').classList.add('err'); return; }
    const r = await act({ action: 'crewSettings', roomStatus: status, roomNumber }, $('#room-saved'),
      status === 'open' ? 'saved ✓ the number is on the site' : status === 'full' ? 'saved ✓ waitlist is open' : 'saved ✓');
    if (r.ok) roomDirty = false;
  });
}

// ---------------------------------------------------------------- requests
function renderRequests() {
  const names = crew.lineup.map((d) => d.name);
  const filters = [['*', 'all'], ...names.map((n) => [n, n]), ['', 'any dj']];
  if (!filters.some(([v]) => v === reqFilter)) reqFilter = '*';
  $('#req-filter').replaceChildren(...filters.map(([v, label]) => el('button', {
    type: 'button', class: v === reqFilter ? 'on' : '', text: label + ' ' + countQueue(v),
    onclick: () => { reqFilter = v; renderRequests(); },
  })));
  const mine = crew.requests.filter((r) => reqFilter === '*' || r.dj === reqFilter);
  const queue = mine.filter((r) => !r.played && !r.removed).sort((a, b) => a.at - b.at);
  const done = mine.filter((r) => r.played || r.removed).sort((a, b) => (b.playedAt || b.at) - (a.playedAt || a.at)).slice(0, 40);
  $('#req-list').replaceChildren(...queue.map((r) => el('li', {},
    el('div', {}, el('div', { class: 't', text: `${r.title} · ${r.artist}` }),
      el('div', { class: 's' }, el('span', { class: 'votes', text: `♥ ${r.votes} · ` }), `${r.dj ? 'for ' + r.dj : 'any dj'} · from ${r.by} · ${when(r.at)}`)),
    el('div', { class: 'acts' },
      el('button', { type: 'button', class: 'ok', text: '✓ played', onclick: () => act({ action: 'crewPlayed', id: r.id }) }),
      el('button', { type: 'button', class: 'no', text: '✕', 'aria-label': 'remove', onclick: () => act({ action: 'crewRemove', id: r.id }) })))));
  $('#req-empty').hidden = queue.length > 0;
  $('#req-done').replaceChildren(...done.map((r) => el('li', { class: 'done' },
    el('div', {}, el('div', { class: 't', text: `${r.title} · ${r.artist}` }), el('div', { class: 's', text: `${r.played ? 'played' : 'removed'} · ${r.dj || 'any dj'} · from ${r.by}` })),
    el('div', { class: 'acts' }, el('button', { type: 'button', text: 'undo', onclick: () => act({ action: 'crewRestore', id: r.id }) })))));
  const total = crew.requests.filter((r) => !r.played && !r.removed).length;
  $('#nav-req').textContent = total ? total : '';
  $('#req-clear').textContent = reqFilter === '*' ? 'clear every queue' : `clear ${reqFilter || 'any-dj'} queue`;
}
function countQueue(v) {
  const n = crew.requests.filter((r) => !r.played && !r.removed && (v === '*' || r.dj === v)).length;
  return n ? `(${n})` : '';
}
function initRequests() {
  $('#req-clear').addEventListener('click', async () => {
    if (reqFilter === '') { say('clear “any dj” requests one by one with ✕'); return; }
    const which = reqFilter === '*' ? 'every queue' : `the ${reqFilter} queue`;
    if (!confirm(`Clear ${which}? Requests can be put back from "played + removed".`)) return;
    const body = { action: 'crewClear' };
    if (reqFilter !== '*') body.dj = reqFilter;
    const r = await act(body);
    if (r.ok) say(`cleared ${r.cleared || 0}`);
  });
}

// ---------------------------------------------------------------- waitlist
const WL_LABEL = { waiting: 'waiting', messaged: 'called in', in: 'let in', gone: 'gone' };
function renderWaitlist() {
  const counts = {};
  crew.waitlist.forEach((w) => { counts[w.status] = (counts[w.status] || 0) + 1; });
  $('#wl-filter').replaceChildren(...['waiting', 'messaged', 'in', 'gone', '*'].map((v) => el('button', {
    type: 'button', class: v === wlFilter ? 'on' : '',
    text: (v === '*' ? 'all' : WL_LABEL[v]) + (v === '*' ? ` (${crew.waitlist.length})` : counts[v] ? ` (${counts[v]})` : ''),
    onclick: () => { wlFilter = v; renderWaitlist(); },
  })));
  const list = crew.waitlist.filter((w) => wlFilter === '*' || w.status === wlFilter).sort((a, b) => a.n - b.n);
  $('#wl-list').replaceChildren(...list.map((w, i) => {
    const note = el('input', { value: w.note || '', maxlength: 120, placeholder: 'crew note', 'aria-label': 'crew note' });
    const handle = w.profile ? el('a', { href: w.profile, target: '_blank', rel: 'noopener', text: w.handle }) : w.handle;
    return el('li', { class: 'wl-row' + (w.status === 'gone' ? ' done' : '') },
      el('div', {}, el('div', { class: 't', text: `${wlFilter === 'waiting' ? i + 1 + '. ' : '#' + w.n + ' '}${w.name}${w.size > 1 ? ' +' + (w.size - 1) : ''}` }),
        el('div', { class: 's' }, `${w.tg ? 'telegram bot' : w.platform} · `, handle, ` · ${when(w.at)} · ${WL_LABEL[w.status] || w.status}${w.pass ? ' · pass ' + w.pass : ''}${w.checkedIn ? ' · in ' + when(w.checkedIn) : ''}`)),
      el('div', { class: 'acts' },
        (w.status === 'waiting' || w.status === 'messaged') && el('button', { type: 'button', class: 'call', text: w.status === 'messaged' ? 'call again' : 'call in', onclick: () => callIn(w) }),
        el('button', { type: 'button', text: 'copy @', onclick: () => copy(w.handle) }),
        ...['in', 'gone', 'waiting'].filter((s) => s !== w.status).map((s) => el('button', {
          type: 'button', class: s === 'in' ? 'ok' : s === 'gone' ? 'no' : '', text: WL_LABEL[s],
          onclick: () => act({ action: 'crewGuest', n: w.n, status: s }),
        }))),
      el('div', { class: 'acts' }, note, el('button', { type: 'button', text: 'save note', onclick: () => act({ action: 'crewGuest', n: w.n, note: note.value }, null, 'note saved') })));
  }));
  $('#wl-empty').hidden = list.length > 0;
  $('#nav-wl').textContent = counts.waiting ? counts.waiting : '';
}
async function callIn(w) {
  if (w.status === 'messaged' && !confirm(`message ${w.name} again?`)) return;
  const r = await call({ action: 'crewCall', n: w.n });
  if (!r.ok && /unknown action/i.test(r.error || '')) { // backend not updated yet: old way
    await act({ action: 'crewGuest', n: w.n, status: 'messaged' });
    await copy(w.handle);
    say(`marked called in. message ${w.handle} yourself (the bot backend isn’t live yet).`, 7000);
    return;
  }
  if (r.ok && r.crew) apply(r.crew);
  if (!r.ok) { if (r.code === 401) return logout('Wrong password. Log in again.'); say(r.error || 'didn’t work'); return; }
  if (!r.called) return;
  const c = r.called;
  if (c.telegram && c.sent) say(`✓ ${c.name} got the room # + door pass on telegram (code ${c.code})`, 6000);
  else {
    await copy(c.passUrl);
    say(`${c.telegram ? 'telegram didn’t deliver. ' : ''}pass link copied for ${c.name} (code ${c.code}). send it to them.`, 8000);
  }
}

// ---------------------------------------------------------------- door: scan passes (camera) or type the code
let scanStream = null, scanTimer = 0, lastCode = '', lastAt = 0, checking = false, detector = null, jsqrLoad = null;
function loadJsQR() {
  jsqrLoad = jsqrLoad || new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = '../js/vendor/jsQR.js';
    s.onload = () => ok(window.jsQR);
    s.onerror = no;
    document.head.append(s);
  });
  return jsqrLoad;
}
function showDoor(kind, big, small) {
  const box = $('#door-result');
  box.hidden = false;
  box.className = 'door-result ' + kind;
  box.replaceChildren(el('b', { text: big }), el('span', { text: small || '' }));
  try { navigator.vibrate && navigator.vibrate(kind === 'ok' ? 120 : [80, 60, 80, 60, 80]); } catch { /* */ }
}
async function checkCode(raw) {
  const m = /MMP[-:]?([A-Z0-9]{6})/i.exec(raw) || /^\s*([A-Z0-9]{6})\s*$/i.exec(raw);
  if (!m) { showDoor('no', 'not a door pass', 'that QR isn’t one of ours'); return; }
  const code = m[1].toUpperCase();
  if (checking || (code === lastCode && Date.now() - lastAt < 4000)) return;
  checking = true; lastCode = code; lastAt = Date.now();
  const r = await call({ action: 'crewCheckin', code });
  checking = false;
  if (!r.ok && /unknown action/i.test(r.error || '')) { showDoor('used', 'NOT LIVE YET', 'door passes start once the bot backend is updated'); return; }
  if (!r.ok) { if (r.code === 401) return logout('Wrong password. Log in again.'); showDoor('no', 'NOT VALID', r.error || 'try again'); return; }
  const g = r.checkin;
  const party = g.size > 1 ? `party of ${g.size}` : 'just them';
  if (g.ok) showDoor('ok', `LET IN · ${party}`, `${g.name} ${g.handle && g.handle[0] === '@' ? g.handle : ''} · #${g.n}`);
  else if (g.already) showDoor('used', 'ALREADY USED', `${g.name} came in ${when(g.at)}. ${party}.`);
  else if (g.gone) showDoor('no', 'PASS CANCELLED', `${g.name} left the line. check with a host.`);
  call({ action: 'crewState' }).then((s) => s.ok && s.crew && apply(s.crew));
}
async function scanFrame(video, canvas) {
  if (!scanStream) return;
  if (video.readyState >= 2 && !checking) {
    try {
      if (detector) {
        const found = await detector.detect(video);
        if (found[0]) await checkCode(found[0].rawValue);
      } else {
        const jsQR = await loadJsQR();
        const w = 480, h = Math.round(w * video.videoHeight / video.videoWidth) || w;
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(video, 0, 0, w, h);
        const hit = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
        if (hit) await checkCode(hit.data);
      }
    } catch { /* keep scanning */ }
  }
  scanTimer = setTimeout(() => scanFrame(video, canvas), 180);
}
async function startScan() {
  const video = $('#scan-video');
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch {
    say('camera blocked. allow the camera for this site, or type the code.', 6000);
    return;
  }
  try {
    if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] });
  } catch { detector = null; }
  if (!detector) loadJsQR().catch(() => say('couldn’t load the scanner. type the code instead.'));
  video.srcObject = scanStream;
  await video.play().catch(() => {});
  $('#scan-box').hidden = false; $('#scan-start').hidden = true; $('#scan-stop').hidden = false;
  scanFrame(video, document.createElement('canvas'));
}
function stopScan() {
  clearTimeout(scanTimer);
  if (scanStream) scanStream.getTracks().forEach((t) => t.stop());
  scanStream = null;
  $('#scan-box').hidden = true; $('#scan-start').hidden = false; $('#scan-stop').hidden = true;
}
function renderDoor() {
  const inside = crew.waitlist.filter((w) => w.status === 'in');
  const called = crew.waitlist.filter((w) => w.status === 'messaged').length;
  $('#door-tally').textContent = `let in off the waitlist: ${inside.length} (${inside.reduce((n, w) => n + (w.size || 1), 0)} people) · called, not here yet: ${called}`;
}
function initDoor() {
  $('#scan-start').addEventListener('click', startScan);
  $('#scan-stop').addEventListener('click', stopScan);
  $('#code-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    lastCode = '';
    checkCode(f.elements.code.value);
    f.elements.code.value = '';
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopScan(); });
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); say('copied ' + text); } catch { say(text); }
}

// ---------------------------------------------------------------- lineup editor
function djFieldset(d = {}) {
  const f = el('fieldset', { class: 'dj-edit' },
    el('legend', { text: d.name || 'new dj' }),
    el('div', { class: 'grid2' },
      el('label', {}, 'Name', el('input', { name: 'name', value: d.name || '', maxlength: 40, required: true })),
      el('label', {}, 'Handle', el('input', { name: 'handle', value: d.handle || '', maxlength: 40, placeholder: '@name' }))),
    el('label', {}, 'Set time', el('input', { name: 'slot', value: d.slot || '', maxlength: 40, placeholder: 'e.g. 10:00–11:00pm or set times soon' })),
    el('label', {}, 'Genres (commas)', el('textarea', { name: 'genres', maxlength: 300 })),
    el('label', {}, 'Artists played so far (commas)', el('textarea', { name: 'artists', maxlength: 800 })),
    el('label', {}, 'Links (label | https://…, one per line)', el('textarea', { name: 'links', maxlength: 900, placeholder: 'instagram | https://instagram.com/you\nsoundcloud | https://soundcloud.com/you' })),
    el('label', {}, 'One line about them', el('input', { name: 'bio', value: d.bio || '', maxlength: 280 })),
    el('div', { class: 'acts' },
      el('button', { type: 'button', text: '↑', 'aria-label': 'move up', onclick: () => { const p = f.previousElementSibling; if (p) f.parentNode.insertBefore(f, p); touched(); } }),
      el('button', { type: 'button', text: '↓', 'aria-label': 'move down', onclick: () => { const n = f.nextElementSibling; if (n) f.parentNode.insertBefore(n, f); touched(); } }),
      el('button', { type: 'button', class: 'no', text: 'remove', onclick: () => { if (confirm(`Remove ${f.elements.name.value || 'this DJ'} from the lineup?`)) { f.remove(); touched(); } } })));
  f.elements.genres.value = d.genres || '';
  f.elements.artists.value = d.artists || '';
  f.elements.links.value = d.links || '';
  f.addEventListener('input', () => { touched(); $('legend', f).textContent = f.elements.name.value || 'new dj'; });
  return f;
}
function touched() { editingLineup = true; $('#lu-saved').textContent = 'unsaved changes'; $('#lu-saved').classList.remove('err'); }
function renderLineupEditor(lineup) {
  $('#lu-list').replaceChildren(...lineup.map(djFieldset));
}
function initLineup() {
  $('#lu-add').addEventListener('click', () => { const f = djFieldset({ slot: 'set times soon' }); $('#lu-list').append(f); f.elements.name.focus(); touched(); });
  $('#lu-save').addEventListener('click', async () => {
    const lineup = $$('#lu-list fieldset').map((f) => Object.fromEntries(['name', 'handle', 'slot', 'genres', 'artists', 'links', 'bio'].map((k) => [k, f.elements[k].value])));
    if (lineup.some((d) => !d.name.trim())) { $('#lu-saved').textContent = 'every dj needs a name'; $('#lu-saved').classList.add('err'); return; }
    editingLineup = false;
    const r = await act({ action: 'crewLineup', lineup }, $('#lu-saved'), 'saved ✓ live on the site');
    if (!r.ok) editingLineup = true;
  });
}

// ---------------------------------------------------------------- site settings
let siteDirty = false;
function renderSite() {
  const f = $('#site-form');
  const pick = $('#now-pick');
  const names = crew.lineup.map((d) => d.name);
  const now = crew.settings.nowSpinning;
  pick.replaceChildren(el('option', { value: '', text: 'nobody / between sets' }), ...names.map((n) => el('option', { value: n, text: n })));
  if (now && !names.includes(now)) pick.append(el('option', { value: now, text: now }));
  if (siteDirty) return;
  pick.value = now || '';
  f.elements.requestsOpen.checked = !!crew.settings.requestsOpen;
  f.elements.notice.value = crew.settings.notice || '';
  f.elements.friday.value = crew.settings.friday || '';
}
function initSite() {
  const f = $('#site-form');
  f.addEventListener('input', () => { siteDirty = true; });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await act({
      action: 'crewSettings', nowSpinning: f.elements.nowSpinning.value, requestsOpen: f.elements.requestsOpen.checked,
      notice: f.elements.notice.value, friday: f.elements.friday.value,
    }, $('#site-saved'));
    if (r.ok) siteDirty = false;
  });
}

// ---------------------------------------------------------------- login + polling
let pollTimer = 0;
function poll() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(async () => {
    if (document.visibilityState === 'visible' && getPw()) {
      const r = await call({ action: 'crewState' });
      if (r.ok && r.crew) apply(r.crew);
      else if (r.code === 401) return logout('Password changed. Log in again.');
    }
    poll();
  }, 10000);
}
function showApp(on) {
  $('#app').hidden = !on;
  $('#login').hidden = on;
}
function logout(text) {
  clearPw();
  clearTimeout(pollTimer);
  showApp(false);
  $('#login-msg').textContent = text || 'logged out';
}
async function start() {
  const r = await call({ action: 'crewState' });
  if (r.ok && r.crew) {
    showApp(true);
    apply(r.crew);
    poll();
    return true;
  }
  if (r.code === 401 || r.code === 429) { logout(r.error); return false; }
  showApp(false);
  $('#login-msg').textContent = r.error || 'couldn’t reach the backend';
  return false;
}

function boot() {
  if (!API) { $('#no-api').hidden = false; $('#login').hidden = false; $$('#login input, #login button').forEach((i) => { i.disabled = true; }); return; }
  initDoor(); initRoom(); initRequests(); initLineup(); initSite();
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    setPw(f.elements.password.value, f.elements.remember.checked);
    f.elements.password.value = '';
    $('#login-msg').textContent = 'checking…';
    $('#login-msg').classList.remove('err');
    if (await start()) $('#login-msg').textContent = '';
    else $('#login-msg').classList.add('err');
  });
  $('#logout').addEventListener('click', (e) => { e.preventDefault(); logout('logged out'); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && getPw() && !$('#app').hidden) call({ action: 'crewState' }).then((r) => r.ok && r.crew && apply(r.crew)); });
  if (getPw()) start(); else showApp(false);
}
boot();
})();
