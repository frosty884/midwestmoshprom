// Midwest Mosh Prom party site. Based on frosty's Pawsessed app.js (itself an ezbio-derived, mobile-first build):
// live status, room bar, promo viewer, flyers, share, YouTube facade, song requests (only if config.apiUrl is set).
// Raffle, in-page DJ portal and route map were removed; the crew manages everything from /crew/ (js/crew.js).
(() => {
'use strict';

const CFG = window.PAWSESSED || {};
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const makeStore = (area) => ({
  get(k, d = null) { try { const v = area.getItem('pl:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { area.setItem('pl:' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  del(k) { try { area.removeItem('pl:' + k); } catch { /* private mode */ } },
});
const store = makeStore(window.localStorage);
const session = makeStore(window.sessionStorage);

// tests point the page at a local mock backend with ?api=http://localhost:PORT/exec, or switch it off with
// ?api=off so they never touch the real sheet; nothing else may override it
function resolveApi() {
  const q = new URLSearchParams(location.search).get('api');
  if (q === 'off') return '';
  if (q && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(q)) return q;
  return CFG.apiUrl || '';
}
const API = resolveApi();

// only a configured backend needs a client id; with no apiUrl nothing is stored on the device
const clientId = !API ? '' : (() => {
  let id = store.get('client');
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : 'c' + Math.random().toString(36).slice(2) + Date.now().toString(36));
    store.set('client', id);
  }
  return id;
})();

// ------------------------------------------------------------------ small helpers
function toast(msg, ms = 3200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), ms);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  e.append(...kids.filter((k) => k != null));
  return e;
}

const buzz = (ms = 18) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* not supported */ } };

function setMsg(node, text, kind = '') {
  node.textContent = text;
  node.className = 'form-msg' + (kind ? ' ' + kind : '');
}

// ------------------------------------------------------------------ keep what you're typing in above the on-screen keyboard
const FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea, select';
const vv = window.visualViewport;
let revealTimer = 0;
// scroll so `node` (and `below` px under it, e.g. the next field or the send button) sits in the part of the
// screen the keyboard and the room bar leave visible
function keepVisible(node, below = 0) {
  if (!node || !node.isConnected) return;
  const r = node.getBoundingClientRect();
  if (!r.width && !r.height) return;
  const top = vv ? vv.offsetTop : 0;
  const height = vv ? vv.height : window.innerHeight;
  const bar = $('#roombar');
  const visTop = top + (bar && bar.classList.contains('show') ? 64 : 12);
  const visBottom = top + height - 12;
  const need = Math.min(r.height + below, visBottom - visTop);
  if (r.top >= visTop && r.top + need <= visBottom) return;
  const target = visTop + Math.max(0, (visBottom - visTop - need) / 3);
  const box = node.closest('.modal-card');
  (box || window).scrollBy({ top: r.top - target, behavior: reducedMotion ? 'auto' : 'smooth' });
}
function initKeyboardAware() {
  const root = document.documentElement;
  const sync = () => {
    if (!vv) return;
    root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    root.style.setProperty('--vvt', `${Math.round(vv.offsetTop)}px`);
  };
  const soon = (ms) => {
    clearTimeout(revealTimer);
    revealTimer = setTimeout(() => {
      const el = document.activeElement;
      if (el && el.matches(FIELD)) keepVisible(el, 96);
    }, ms);
  };
  // straight away when tabbing between fields, and again once the keyboard has finished sliding up
  document.addEventListener('focusin', (e) => {
    if (!e.target.matches(FIELD)) return;
    soon(60);
    setTimeout(() => soon(0), 420);
  });
  if (vv) {
    vv.addEventListener('resize', () => { sync(); soon(40); });
    vv.addEventListener('scroll', sync);
  }
  sync();
}
// Enter jumps to the next empty field ("next" on phone keyboards); once everything is filled in it sends
function enterToNext(form) {
  const fields = $$('input:not([type=radio]):not([type=checkbox])', form);
  fields.forEach((f, i) => f.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || !f.value.trim()) return;
    const next = fields.slice(i + 1).concat(fields.slice(0, i)).find((x) => !x.value.trim());
    if (next) { e.preventDefault(); next.focus(); }
  }));
}
// close the keyboard after sending, then show the result once it is out of the way
function afterSend(node) {
  const a = document.activeElement;
  if (a && a.matches(FIELD)) a.blur();
  setTimeout(() => keepVisible(node, 0), 380);
}

// ------------------------------------------------------------------ confetti (tiny, no library)
function confetti(n = 90) {
  if (reducedMotion) return;
  const cv = $('#confetti');
  const g = cv.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  const colors = ['#e41434', '#ff2a4a', '#ffffff', '#f2f2f2', '#9a0f24', '#c8c8cc'];
  const parts = Array.from({ length: n }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.55,
    vx: (Math.random() - 0.5) * 12, vy: -8 - Math.random() * 10, r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3, s: 5 + Math.random() * 6, c: colors[(Math.random() * colors.length) | 0],
  }));
  const t0 = performance.now();
  const tick = (t) => {
    const age = (t - t0) / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vx *= 0.99;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = Math.max(0, 1 - age / 2.2);
      g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    }
    if (age < 2.2) requestAnimationFrame(tick); else g.clearRect(0, 0, cv.width, cv.height);
  };
  requestAnimationFrame(tick);
}

// ------------------------------------------------------------------ live status ("party's on" / countdown)
const NIGHTS = (CFG.nights || []).map((d) => {
  const start = new Date(`${d}T${CFG.startTime || '20:00'}:00${CFG.utcOffset || '-05:00'}`).getTime();
  return { start, end: start + (CFG.hours || 6) * 3600e3 };
});
const localDay = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
const weekday = (t) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'long' }).format(t);
const shortDate = (t) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric' }).format(t).replace(',', '');
function duration(ms) {
  const m = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
}
function partyStatus(now = Date.now()) {
  for (let i = 0; i < NIGHTS.length; i++) {
    const n = NIGHTS[i];
    if (now >= n.start && now < n.end) {
      const left = n.end - now;
      return { state: 'live', text: "Party's on now! 🖤" + (left < 3600e3 ? ` · ${duration(left)} left` : ` · till 1AM`) };
    }
  }
  const next = NIGHTS.find((n) => now < n.start);
  if (next) {
    const today = localDay(now), day = localDay(next.start);
    const tomorrow = localDay(now + 86400e3);
    const far = next.start - now > 6 * 86400e3;
    const when = day === today ? 'tonight' : day === tomorrow ? 'tomorrow' : far ? shortDate(next.start) : weekday(next.start);
    const left = next.start - now;
    const inText = left > 48 * 3600e3 ? `${Math.round(left / 86400e3)} days` : duration(left);
    return { state: 'soon', text: `Starts ${when} at ${CFG.startLabel || '8PM'}` + (far ? '' : ` · in ${inText}`) };
  }
  if (!NIGHTS.length) return { state: 'soon', text: 'Sat Dec 5 · 8PM–1AM' };
  return { state: 'over', text: "That's a wrap! Thanks for moshing with us 🖤" };
}
function initStatus() {
  const box = $('#status'), text = $('#status-text');
  const tick = () => {
    const s = partyStatus();
    box.dataset.state = s.state;
    text.textContent = s.text;
  };
  tick();
  setInterval(tick, 30000);
}

// ------------------------------------------------------------------ scroll effects
// blocks (.reveal) and section titles rise in once, the first time they come on screen (style.css: motion)
function initReveal() {
  const items = [...$$('.reveal'), ...$$('.section')];
  if (!('IntersectionObserver' in window) || reducedMotion) { items.forEach((i) => i.classList.add('in')); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach((i) => io.observe(i));
}

// past the room card: the room bar slides in, the footage dims and pauses (saves the phone's battery)
function initRoomBar() {
  const bar = $('#roombar'), card = $('.room-card'), sky = $('#sky-video');
  if (!('IntersectionObserver' in window)) return;
  let pauseTimer = 0;
  new IntersectionObserver(([e]) => {
    const past = !e.isIntersecting && e.boundingClientRect.top < 0;
    bar.classList.toggle('show', past);
    document.body.classList.toggle('past-hero', past);
    if (!sky || reducedMotion) return;
    clearTimeout(pauseTimer);
    if (past) pauseTimer = setTimeout(() => sky.pause(), 1200);
    else if (!document.hidden) sky.play().catch(() => {});
  }).observe(card);
}

// ------------------------------------------------------------------ map: the walk draws itself, paws pop in behind it
const MAP_DRAW_S = 2.4;
function initMap() {
  const svg = $('#map'), route = $('#route'), paws = $('#paws');
  if (!svg || !route || !route.getTotalLength) return;
  const ns = 'http://www.w3.org/2000/svg';
  const len = route.getTotalLength();
  const step = 34;
  let i = 0;
  for (let d = 28; d < len - 26; d += step, i++) {
    const p = route.getPointAtLength(d);
    const q = route.getPointAtLength(Math.min(len, d + 1));
    const ang = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI + 90;
    const side = i % 2 ? 8 : -8;
    const nx = -(q.y - p.y), ny = q.x - p.x, nl = Math.hypot(nx, ny) || 1;
    // the outer group places the print; the inner one pops in (a CSS transform would replace the placement)
    const at = document.createElementNS(ns, 'g');
    at.setAttribute('transform', `translate(${(p.x + (nx / nl) * side).toFixed(1)} ${(p.y + (ny / nl) * side).toFixed(1)}) rotate(${ang.toFixed(1)}) scale(.8)`);
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'paw');
    g.setAttribute('style', `--d:${((d / len) * MAP_DRAW_S).toFixed(2)}s`);
    g.innerHTML = '<ellipse cx="0" cy="3" rx="7" ry="6"/><circle cx="-7" cy="-5" r="2.8"/><circle cx="-2.5" cy="-8.5" r="2.8"/><circle cx="2.5" cy="-8.5" r="2.8"/><circle cx="7" cy="-5" r="2.8"/>';
    at.append(g);
    paws.append(at);
  }
  const startWisp = (root) => $$('animateMotion', root).forEach((m) => { try { m.beginElement(); } catch { /* no SMIL */ } });

  // tap the map to open a big, pannable copy (labels are small on a phone)
  const card = $('#map-card'), zoom = $('#map-zoom'), scroll = $('#map-zoom-scroll');
  const hint = $('.map-hint', card);
  if (hint && matchMedia('(pointer: fine)').matches) hint.textContent = '⤢ Click to zoom';
  const openZoom = () => {
    const copy = svg.cloneNode(true);
    copy.removeAttribute('id');
    $$('[mask]', copy).forEach((e) => e.removeAttribute('mask'));
    copy.classList.remove('will-draw');
    copy.classList.add('drawn');
    scroll.replaceChildren(copy);
    zoom.hidden = false;
    document.body.style.overflow = 'hidden';
    if (!reducedMotion) startWisp(copy);
    // start on the walk from the hotel to villa D
    requestAnimationFrame(() => {
      // centre on the middle of the walk (map units ~700, 480 in the 280..1000 x 20..1020 window)
      scroll.scrollLeft = scroll.scrollWidth * ((700 - 280) / 720) - scroll.clientWidth / 2;
      scroll.scrollTop = scroll.scrollHeight * ((480 - 20) / 1000) - scroll.clientHeight / 2;
    });
    $('#map-zoom-close').focus();
  };
  const closeZoom = () => { zoom.hidden = true; document.body.style.overflow = ''; card.focus(); };
  card.addEventListener('click', openZoom);
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openZoom(); } });
  $('#map-zoom-close').addEventListener('click', closeZoom);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !zoom.hidden) closeZoom(); });

  const reveal = () => {
    svg.classList.add('drawn');
    if (!reducedMotion) setTimeout(() => startWisp(svg), MAP_DRAW_S * 1000);
  };
  if (!('IntersectionObserver' in window) || reducedMotion) return reveal();
  svg.classList.add('will-draw');
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { reveal(); io.disconnect(); } }, { threshold: 0.35 });
  io.observe(svg);
}

// ------------------------------------------------------------------ full-screen promo viewer
function initViewer() {
  const viewer = $('#viewer'), video = $('#viewer-video'), close = $('#viewer-close');
  let wake = null, idle = null, opener = null;
  const poke = () => {
    viewer.classList.remove('idle');
    clearTimeout(idle);
    idle = setTimeout(() => viewer.classList.add('idle'), 2500);
  };
  async function open(e) {
    opener = e && e.currentTarget;
    viewer.hidden = false;
    document.body.style.overflow = 'hidden';
    video.preload = 'auto';
    video.play().catch(() => {});
    try {
      if (viewer.requestFullscreen) await viewer.requestFullscreen({ navigationUI: 'hide' });
      else if (viewer.webkitRequestFullscreen) viewer.webkitRequestFullscreen();
    } catch { /* overlay already covers the screen */ }
    try { if ('wakeLock' in navigator) wake = await navigator.wakeLock.request('screen'); } catch { /* fine */ }
    close.focus();
    poke();
  }
  function shut() {
    if (viewer.hidden) return;
    viewer.hidden = true;
    document.body.style.overflow = '';
    video.pause();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (wake) { wake.release().catch(() => {}); wake = null; }
    if (opener) opener.focus();
  }
  $('#peek').addEventListener('click', open);
  $$('[data-open-viewer]').forEach((b) => b.addEventListener('click', open));
  close.addEventListener('click', shut);
  viewer.addEventListener('pointerdown', poke);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && !viewer.hidden) shut(); });
  window.__viewer = { open, shut };
}

// ------------------------------------------------------------------ share section
let shareFile = null;
async function sharePage({ video = true, text = CFG.shareText || document.title } = {}) {
  const url = location.origin + location.pathname;
  try {
    if (video && shareFile) return await navigator.share({ files: [shareFile], title: CFG.name || document.title, text: `${text}\n${url}` });
    if (navigator.share) return await navigator.share({ title: CFG.name || document.title, text, url });
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  await copyText(url);
  toast('Link copied! Send it to someone you’d invite 🖤');
}

function initShare() {
  const video = $('#share-video');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        video.preload = 'auto';
        if (!reducedMotion) video.play().catch(() => {});
        // grab the clip once so the share sheet can attach it right away (needs a quick tap-to-share)
        if (!shareFile && navigator.canShare) {
          fetch(CFG.shareVideo || 'media/hero-loop.mp4').then((r) => r.blob()).then((b) => {
            const f = new File([b], 'midwest-mosh-prom.mp4', { type: 'video/mp4' });
            if (navigator.canShare({ files: [f] })) shareFile = f;
          }).catch(() => {});
        }
      } else {
        video.pause();
      }
    }, { threshold: 0.25 }).observe(video);
  }
  $('#share-btn').addEventListener('click', () => sharePage());
  $$('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    await copyText(b.dataset.copy);
    toast('Copied! 📋');
  }));
}

// ------------------------------------------------------------------ flyers + lightbox
function initFlyers() {
  const strip = $('#flyer-strip');
  const items = $$('.flyer', strip);
  const prev = $('#archive-prev'), next = $('#archive-next');
  const edge = () => {
    prev.disabled = strip.scrollLeft < 2;
    next.disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 2;
  };
  const move = (direction) => {
    const current = strip.scrollLeft;
    const left = items.map((item) => item.offsetLeft - items[0].offsetLeft);
    const target = direction > 0 ? left.find((x) => x > current + 2) : left.findLast((x) => x < current - 2);
    strip.scrollTo({ left: target ?? 0, behavior: reducedMotion ? 'instant' : 'smooth' });
  };
  prev.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  strip.addEventListener('scroll', edge, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(edge).observe(strip);
  else window.addEventListener('resize', edge);
  edge();
  const box = $('#lightbox'), img = $('#lightbox-img'), cap = $('#lightbox-cap');
  let i = 0, opener = null;
  const show = (n) => {
    i = (n + items.length) % items.length;
    const src = items[i].querySelector('img');
    img.src = src.currentSrc || src.src;
    img.alt = src.alt;
    cap.innerHTML = items[i].querySelector('span').innerHTML;
  };
  const open = (n, from) => { opener = from; show(n); box.hidden = false; document.body.style.overflow = 'hidden'; $('.lb-close', box).focus(); };
  const shut = () => { box.hidden = true; document.body.style.overflow = ''; if (opener) opener.focus(); };
  items.forEach((b, n) => b.addEventListener('click', () => open(n, b)));
  $('.lb-prev', box).addEventListener('click', () => show(i - 1));
  $('.lb-next', box).addEventListener('click', () => show(i + 1));
  $('.lb-close', box).addEventListener('click', shut);
  box.addEventListener('click', (e) => { if (e.target === box) shut(); });
  document.addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'Escape') shut();
    if (e.key === 'ArrowLeft') show(i - 1);
    if (e.key === 'ArrowRight') show(i + 1);
  });
  let x0 = null;
  box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
    x0 = null;
  });
}

function initYouTube() {
  const poster = $('#yt'), close = $('#yt-close'), toggle = $('#yt-toggle');
  let frame, player, playerApi, playing = false;
  const loadApi = () => {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    playerApi ??= new Promise((resolve, reject) => {
      window.onYouTubeIframeAPIReady = () => resolve(window.YT);
      const script = el('script', { src: 'https://www.youtube.com/iframe_api', async: '' });
      script.onerror = reject;
      document.head.append(script);
    });
    return playerApi;
  };
  const showState = (state, states) => {
    playing = state === states.PLAYING || state === states.BUFFERING;
    toggle.textContent = playing ? 'Pause video' : 'Play video';
  };
  poster.addEventListener('click', (event) => {
    if (!/^https?:$/.test(location.protocol) || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const params = new URLSearchParams({ autoplay: '1', controls: '1', playsinline: '1', rel: '0', enablejsapi: '1', origin: location.origin });
    frame = el('iframe', {
      src: `https://www.youtube-nocookie.com/embed/${poster.dataset.id}?${params}`,
      title: 'Project Unknown', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: '',
      referrerpolicy: 'strict-origin-when-cross-origin',
    });
    poster.after(frame);
    poster.hidden = true;
    close.hidden = false;
    close.focus();
    const opened = frame;
    loadApi().then((api) => {
      if (opened !== frame) return;
      player = new api.Player(opened, { events: {
        onReady: ({ target }) => {
          if (opened !== frame) return;
          showState(target.getPlayerState(), api.PlayerState);
          toggle.hidden = false;
        },
        onStateChange: ({ data }) => { if (opened === frame) showState(data, api.PlayerState); },
        onError: () => { if (opened === frame) toggle.hidden = true; },
      } });
    }).catch(() => { /* the embedded player and direct link remain available */ });
  });
  toggle.addEventListener('click', () => {
    if (playing) player.pauseVideo();
    else player.playVideo();
  });
  close.addEventListener('click', () => {
    const closed = frame;
    frame = null;
    player?.destroy();
    player = null;
    closed.remove();
    toggle.hidden = true;
    poster.hidden = false;
    close.hidden = true;
    poster.focus();
  });
}

// ------------------------------------------------------------------ backend (Google Apps Script web app)
async function call(method, body, { timeout = 25000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    // a plain-text POST avoids a CORS preflight, which Apps Script cannot answer
    const res = method === 'GET'
      ? await fetch(`${API}${API.includes('?') ? '&' : '?'}action=state&_=${Date.now()}`, { signal: ctl.signal, cache: 'no-store' })
      : await fetch(API, { method: 'POST', body: JSON.stringify({ client: clientId, ...body }), signal: ctl.signal });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      // Google sometimes answers with an HTML error page (quota, outage): treat it as "try again"
      return { ok: false, retry: true, network: true, error: 'The request box hiccuped. Trying again…' };
    }
  } catch (e) {
    return {
      ok: false, retry: true, network: true,
      error: e.name === 'AbortError' ? 'That took too long. Check your signal and try again.' : "Couldn't reach the request box. Try again in a moment.",
    };
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------------ submissions that survive a bad connection
// Requests, waitlist signups and hearts carry an id (sid). If sending fails because of the connection or a busy
// server, they wait here, saved on the phone, and are re-sent with backoff. The server answers a repeated sid
// without saving it twice, so nothing is lost and nothing is doubled.
const OUTBOX = 'outbox';
const newSid = () => (crypto.randomUUID ? crypto.randomUUID() : 's' + Math.random().toString(36).slice(2) + Date.now().toString(36));
const outboxItems = () => store.get(OUTBOX, []).filter((x) => x && x.body && Date.now() - x.at < 6 * 3600e3);
const saveOutbox = (items) => store.set(OUTBOX, items.slice(-20));
const transient = (r) => !r.ok && !!(r.retry || r.network || r.code === 503 || r.code === 500);
let flushTimer = 0, flushing = false;

async function submit(body) {
  const item = { sid: newSid(), body, at: Date.now(), tries: 0 };
  let r = await call('POST', { ...body, sid: item.sid });
  if (transient(r) && !r.network) {
    // busy server: one quick retry before parking it
    await new Promise((res) => setTimeout(res, 1500));
    r = await call('POST', { ...body, sid: item.sid });
  }
  if (transient(r)) {
    saveOutbox([...outboxItems(), item]);
    renderPending();
    scheduleFlush(4000);
    return { ...r, queued: true };
  }
  return r;
}

function scheduleFlush(ms) {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flushOutbox, ms);
}

async function flushOutbox() {
  if (flushing || !API) return;
  const items = outboxItems();
  if (!items.length) return renderPending();
  flushing = true;
  const left = [];
  for (const item of items) {
    const r = await call('POST', { ...item.body, sid: item.sid });
    if (r.ok) onSent(item.body, r, true);
    else if (transient(r)) { item.tries++; left.push(item); }
    else onSendFailed(item.body, r);
  }
  // keep anything that was added while we were sending
  const added = outboxItems().filter((x) => !items.some((i) => i.sid === x.sid));
  const pending = [...left, ...added];
  saveOutbox(pending);
  flushing = false;
  renderPending();
  if (pending.length) scheduleFlush(Math.min(120000, 5000 * 2 ** Math.min(5, pending[0].tries || 0)));
}

function onSent(body, r, late) {
  if (body.action === 'request') onRequestDone(r, body, late);
  else if (body.action === 'waitlist') onWaitlistDone(r, body, late);
  else if (r.state) applyState(r.state);
}

function onSendFailed(body, r) {
  const what = body.action === 'request' ? `Your request for “${body.title}”` : body.action === 'waitlist' ? 'Your waitlist signup' : 'Your ♥';
  if (body.action === 'vote') { hearts.delete(body.id); saveHearts(); renderQueue(); }
  toast(`${what} couldn't be sent: ${r.error || 'something went wrong'}`, 6000);
}

function renderPending() {
  const items = outboxItems();
  const reqs = items.filter((x) => x.body.action === 'request');
  const wl = items.find((x) => x.body.action === 'waitlist');
  const rp = $('#req-pending'), fp = $('#wl-pending');
  if (rp) {
    rp.hidden = !reqs.length;
    rp.textContent = reqs.length ? `⏳ ${reqs.length === 1 ? `“${reqs[0].body.title}” is` : `${reqs.length} requests are`} saved on your phone and will send by itself.` : '';
  }
  if (fp) {
    fp.hidden = !wl;
    fp.textContent = wl ? `⏳ ${wl.body.handle} is saved on your phone and goes on the list by itself.` : '';
  }
}

let state = null;
let pollTimer = null, failures = 0;

function applyState(s) {
  if (!s || !s.ok) return;
  state = s;
  renderQueue();
  renderSettings();
  renderRoom(s.settings && s.settings.room);
  renderLineup(s.lineup);
  renderWaitlist(s.waitlist);
  celebratePlayed();
}

let lastRefresh = 0;
async function refresh() {
  if (!API) return;
  lastRefresh = Date.now();
  const s = await call('GET');
  const live = $('#live');
  if (s.ok) {
    failures = 0;
    live.className = 'live on';
    applyState(s);
    if (outboxItems().length) flushOutbox();
  } else {
    failures++;
    live.className = 'live err';
  }
  const trouble = $('#req-trouble');
  if (trouble) trouble.hidden = failures < 2;
}

// poll often while the queue or waitlist is on screen, gently otherwise; spread out with jitter so a
// room full of phones doesn't hit the sheet at the same moment
let queueInView = false;
function schedulePoll() {
  clearTimeout(pollTimer);
  const base = queueInView ? (CFG.pollMs || 15000) : 45000;
  const wait = base * Math.min(4, 1 + failures) * (0.85 + Math.random() * 0.3);
  pollTimer = setTimeout(async () => {
    if (document.visibilityState === 'visible') await refresh();
    schedulePoll();
  }, wait);
}

// ------------------------------------------------------------------ song requests
const hearts = new Set(store.get('hearts', []));
const saveHearts = () => store.set('hearts', [...hearts].slice(-200));
const mine = new Set(store.get('mine', []));
const told = new Set(store.get('told', []));

function celebratePlayed() {
  const p = state.played.find((x) => mine.has(x.id) && !told.has(x.id));
  if (!p) return;
  told.add(p.id);
  store.set('told', [...told].slice(-50));
  toast(`🎉 The DJ played your request: ${p.title}!`, 6000);
  confetti(90);
}

function queueItem(item) {
  const li = el('li', { 'data-id': item.id });
  li.append(
    el('span', { class: 'q-n' }),
    el('div', { class: 'q-main' }, el('div', { class: 'q-title' }), el('div', { class: 'q-artist' }), el('div', { class: 'q-by' })),
    el('div', { class: 'q-actions' },
      el('button', { class: 'heart', type: 'button', 'aria-label': 'Heart this request', onclick: () => heart(item.id, li) })),
  );
  return li;
}

function renderQueue() {
  if (!state) return;
  const list = $('#queue');
  const seen = new Map($$('li', list).map((li) => [li.dataset.id, li]));
  const keep = new Set();
  state.queue.forEach((item, n) => {
    let li = seen.get(item.id);
    if (!li || li.classList.contains('leaving')) { li = queueItem(item); }
    keep.add(item.id);
    $('.q-n', li).textContent = n + 1;
    $('.q-title', li).textContent = item.title;
    $('.q-artist', li).textContent = item.artist;
    const isMine = mine.has(item.id);
    li.classList.toggle('mine', isMine);
    $('.q-by', li).textContent = (item.dj ? 'for ' + item.dj + ' · ' : '') + (isMine ? 'your request' : 'asked by ' + item.by);
    const h = $('.heart', li);
    h.textContent = '♥ ' + item.votes;
    h.classList.toggle('mine', hearts.has(item.id));
    list.append(li); // keeps queue order
  });
  for (const [id, li] of seen) {
    if (keep.has(id) || li.classList.contains('leaving')) continue;
    li.classList.add('leaving');
    setTimeout(() => li.remove(), 380);
  }
  $('#queue-count').textContent = state.queue.length ? `· ${state.queue.length}` : '';
  $('#queue-empty').hidden = state.queue.length > 0;
  const played = $('#played');
  played.replaceChildren(...state.played.map((p) => el('li', {}, el('span', { text: `${p.title} · ${p.artist}` }))));
  $('#played-wrap').hidden = state.played.length === 0;
}

async function heart(id, li) {
  if (hearts.has(id)) return toast('You already hearted this one 💗');
  hearts.add(id); saveHearts();
  const btn = $('.heart', li);
  btn.classList.add('mine');
  buzz(12);
  const r = await submit({ action: 'vote', id });
  if (r.queued) return toast('Saved your ♥. It sends as soon as the connection is back.');
  if (!r.ok) {
    hearts.delete(id); saveHearts();
    btn.classList.remove('mine');
    return toast(r.error || 'Could not heart that');
  }
  applyState(r.state);
}

function onRequestDone(r, data, late = false) {
  store.set('name', data.by);
  hearts.add(r.id); saveHearts();
  mine.add(r.id); store.set('mine', [...mine].slice(-50));
  applyState(r.state);
  confetti(50);
  buzz();
  if (late) {
    // replace the "weak signal, saved on your phone" note left by the first try
    setMsg($('#req-msg'), `Sent! 🎶 “${data.title}” made it through.`, 'ok');
    return toast(`🎶 Your request for “${data.title}” went through!`, 4500);
  }
  const pos = r.state.queue.findIndex((q) => q.id === r.id) + 1;
  setMsg($('#req-msg'), r.merged ? 'Someone already asked for that one, so we added your ♥ to it!' : pos ? `Sent! 🎶 You're #${pos} in the queue.` : 'Sent! 🎶', 'ok');
  // keyboard down, then flash the song where it landed in the queue
  const li = $(`#queue li[data-id="${CSS.escape(r.id)}"]`);
  afterSend(li || $('#req-msg'));
  if (li) { li.classList.add('flash'); setTimeout(() => li.classList.remove('flash'), 1800); }
}

function initRequests() {
  const form = $('#req-form'), msg = $('#req-msg');
  if (!API) {
    form.hidden = true;
    $('#req-offline').hidden = false;
    $('.queue-card').hidden = true;
    return;
  }
  const by = form.elements.by;
  by.value = store.get('name', '');
  enterToNext(form);
  let sending = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const data = { title: form.elements.title.value.trim(), artist: form.elements.artist.value.trim(), dj: form.elements.dj.value, by: by.value.trim() };
    if (!data.title || !data.artist || !data.by) {
      setMsg(msg, 'Fill in the title, artist and your name 🙏', 'err');
      (!data.title ? form.elements.title : !data.artist ? form.elements.artist : by).focus();
      setTimeout(() => keepVisible(msg, 0), 450);
      return;
    }
    const btn = $('button[type=submit]', form);
    sending = true;
    btn.disabled = true;
    setMsg(msg, 'Sending…');
    const r = await submit({ action: 'request', ...data });
    sending = false;
    btn.disabled = false;
    if (r.queued) {
      store.set('name', data.by);
      form.elements.title.value = '';
      form.elements.artist.value = '';
      setMsg(msg, '📶 Weak signal. Your request is saved on your phone and will send by itself.', 'ok');
      return afterSend(msg);
    }
    if (!r.ok) {
      setMsg(msg, r.error || 'Something went wrong. Try again!', 'err');
      return keepVisible(msg, 0);
    }
    form.elements.title.value = '';
    form.elements.artist.value = '';
    onRequestDone(r, data);
  });
}

// ------------------------------------------------------------------ settings pushed from the sheet / DJ portal
function renderSettings() {
  const s = state.settings || {};
  const notice = $('#notice');
  notice.hidden = !s.notice;
  notice.textContent = s.notice || '';
  const now = $('#now-spinning');
  now.hidden = !s.nowSpinning;
  $('#status-dj').textContent = s.nowSpinning && $('#status').dataset.state === 'live' ? ` · 🎧 ${s.nowSpinning}` : '';
  $('#now-dj').textContent = s.nowSpinning || '';
  markSpinning();
  const paused = !s.requestsOpen;
  $('#req-paused').hidden = !paused;
  $$('#req-form input, #req-form select, #req-form button').forEach((i) => { i.disabled = paused; });
  // the backend's untouched placeholder must not undo the line set in config.js
  if (s.friday && !/\btba\b/i.test(s.friday)) $('#friday-when').textContent = s.friday;
}

// ------------------------------------------------------------------ room: telegram first, then this site, then the waitlist
const TG = CFG.telegram || 'https://t.me/midwestmoshprom';
const ROOM_COPY = {
  soon: { note: 'the room # drops in the telegram first.', bar: 'TBA', h2: 'room # in the telegram first', cta: ['join the telegram', TG] },
  telegram: { note: 'the room # is in the telegram right now.', bar: 'in the chat', h2: 'room # is in the telegram', cta: ['get the room #', TG] },
  open: { note: 'see you there. come up quiet.', bar: '', h2: '', cta: ['how to get in', '#find'] },
  full: { note: 'room’s full. it’s not you, it’s the fire code.', bar: 'full · waitlist on', h2: 'room’s full', cta: ['join the waitlist', '#waitlist'] },
  over: { note: 'that’s prom. thank you for moshing.', bar: 'that’s prom', h2: 'that’s prom', cta: ['party chat', TG] },
};
let roomKey = null;
const ROOM_RANK = { soon: 0, telegram: 1, open: 2, full: 3, over: 4 };
const VENUE = CFG.venue || 'Hyatt Regency O’Hare';
function renderRoom(room) {
  // config.js wins over a backend still on its defaults; a crew change past it (full, over, a new #) wins over config
  const base = CFG.room || {};
  if (!room || (ROOM_RANK[room.status] || 0) < (ROOM_RANK[base.status] || 0)) room = base;
  else if (room.status === 'open' && !String(room.number || '').trim()) room = { ...room, number: base.number };
  const status = ROOM_COPY[room.status] ? room.status : 'soon';
  const number = status === 'open' ? String(room.number || '').trim() : '';
  const key = status + '|' + number;
  if (roomKey === key) return;
  const first = roomKey === null;
  roomKey = key;
  const c = ROOM_COPY[status];
  const card = $('.room-card');
  card.dataset.status = status;
  $('#room-num').textContent = number;
  card.classList.toggle('revealed', !!number);
  if (number && !first) { confetti(80); buzz(30); }
  $('#room-note').textContent = c.note;
  $('#roombar-num').textContent = number || c.bar;
  const hl = $('#find h2 .hl');
  if (hl) hl.textContent = number ? 'room ' + number : c.h2;
  const cta = $('#room-cta');
  cta.textContent = c.cta[0];
  cta.href = c.cta[1];
  if (c.cta[1].startsWith('http')) { cta.target = '_blank'; cta.rel = 'noopener'; } else { cta.removeAttribute('target'); }
  const copy = $('#copy-details');
  if (copy) copy.dataset.copy = `Midwest Mosh Prom · Sat Dec 5, 8PM–1AM · ${VENUE}, Rosemont IL · ${number ? 'room ' + number : 'room # in the telegram: ' + TG}`;
  $('#roombar').setAttribute('aria-label', `${number ? 'Room ' + number : 'Room: ' + (c.bar || 'TBA')}. ${VENUE}. Show how to get in.`);
}

// ------------------------------------------------------------------ the program: lineup, setlist, socials
let lineupKey = '';
function renderLineup(lineup) {
  lineup = Array.isArray(lineup) && lineup.length ? lineup : (CFG.lineup || []);
  const key = JSON.stringify(lineup);
  if (key === lineupKey) return;
  lineupKey = key;
  $('#program').replaceChildren(...lineup.map((d) => el('li', { 'data-dj': d.name },
    el('span', { class: 'p-name', text: d.name }), el('span', { class: 'p-slot', text: d.slot || 'set time soon' }))));
  const genres = [...new Set(lineup.flatMap((d) => d.genres || []).map((g) => g.toLowerCase()))];
  const artists = [...new Set(lineup.flatMap((d) => d.artists || []))];
  $('#genres').replaceChildren(...genres.map((g) => el('span', { text: g })));
  $('#artists').replaceChildren(...artists.map((a) => el('li', { text: a })));
  $('#setlist').hidden = !genres.length && !artists.length;
  $('#dj-cards').replaceChildren(...lineup.map((d) => {
    const empty = !(d.genres || []).length && !(d.artists || []).length && !(d.links || []).length && !d.bio;
    return el('article', { class: 'dj-card' + (empty ? ' soon' : ''), 'data-dj': d.name },
      el('header', {}, el('h3', { text: d.name }), d.handle ? el('span', { class: 'dj-handle', text: d.handle }) : null),
      el('p', { class: 'dj-slot', text: (d.slot || '').toLowerCase().startsWith('set ') ? d.slot : 'set · ' + (d.slot || 'time soon') }),
      d.bio ? el('p', { class: 'dj-bio', text: d.bio }) : null,
      (d.genres || []).length ? el('p', { class: 'dj-genres' }, ...d.genres.map((g) => el('span', { text: g }))) : null,
      (d.artists || []).length ? el('details', { class: 'dj-artists' }, el('summary', { text: `played so far · ${d.artists.length}` }), el('p', { text: d.artists.join(' · ') })) : null,
      (d.links || []).length ? el('p', { class: 'dj-links' }, ...d.links.map((l) => el('a', { href: l.url, target: '_blank', rel: 'noopener', text: l.label + ' ↗' }))) : null,
      empty ? el('p', { class: 'dj-soon', text: 'socials, set time and setlist coming soon.' }) : null);
  }));
  const pick = $('#req-dj');
  if (pick) {
    const was = pick.value;
    pick.replaceChildren(el('option', { value: '', text: 'any dj' }), ...lineup.map((d) => el('option', { value: d.name, text: d.name })));
    pick.value = lineup.some((d) => d.name === was) ? was : '';
  }
  markSpinning();
}
function markSpinning() {
  const now = state && state.settings ? state.settings.nowSpinning : '';
  $$('#program li, .dj-card').forEach((n) => n.classList.toggle('on', !!now && n.dataset.dj === now));
}

// ------------------------------------------------------------------ waitlist (opens when the crew flips the room to full)
const WL_LEDE = {
  closed: 'the waitlist opens here when the room fills up. telegram hears everything first.',
  open: 'leave your @. when someone leaves, a host messages you. keep your dms open.',
  bot: 'tap below. the bot holds your spot and messages you the room # and a door pass the second you can come up.',
};
function renderWaitlist(w) {
  const open = !!(API && w && w.open);
  const form = $('#waitlist-form');
  form.hidden = !open;
  const bot = open && /^[A-Za-z0-9_]{5,32}$/.test(w.bot || '') ? w.bot : '';
  $('#wl-lede').textContent = !open ? WL_LEDE.closed : bot ? WL_LEDE.bot : WL_LEDE.open;
  const link = $('#wl-bot');
  link.hidden = !bot;
  if (bot) link.href = `https://t.me/${bot}?start=wl`;
  $('#wl-or').hidden = !bot;
  $('#wl-count').textContent = open && w.waiting ? `${w.waiting} in line right now.` : '';
  $('#waitlist').classList.toggle('is-open', open);
  renderMySpot();
}
function renderMySpot() {
  const spot = store.get('wl');
  const t = $('#wl-ticket');
  if (!spot || Date.now() - spot.at > 3 * 86400e3) { t.hidden = true; return; }
  t.hidden = false;
  t.replaceChildren(el('b', { text: spot.position ? `#${spot.position}` : 'on the list' }),
    el('span', { text: `${spot.handle} on ${spot.platform}. a host will message you there.` }));
}
function onWaitlistDone(r, data, late = false) {
  store.set('wl', { position: r.position || 0, handle: '@' + data.handle.replace(/^@+/, ''), platform: data.platform, at: Date.now() });
  if (r.state) applyState(r.state);
  renderMySpot();
  buzz();
  const msg = r.already ? 'you were already on the list.' : `you’re on the list. #${r.position} in line.`;
  setMsg($('#wl-msg'), msg, 'ok');
  if (late) return toast(msg, 5000);
  afterSend($('#wl-ticket'));
}
function initWaitlist() {
  const form = $('#waitlist-form'), msg = $('#wl-msg');
  renderWaitlist(null);
  if (!API) return;
  enterToNext(form);
  let sending = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const data = {
      name: form.elements.name.value.trim(), platform: form.elements.platform.value,
      handle: form.elements.handle.value.trim(), size: Number(form.elements.size.value) || 1,
    };
    if (!data.name || !data.handle) {
      setMsg(msg, 'add your name and your @.', 'err');
      (!data.name ? form.elements.name : form.elements.handle).focus();
      return;
    }
    const btn = $('button[type=submit]', form);
    sending = true; btn.disabled = true;
    setMsg(msg, 'sending…');
    const r = await submit({ action: 'waitlist', ...data });
    sending = false; btn.disabled = false;
    if (r.queued) { setMsg(msg, '📶 weak signal. it’s saved on your phone and sends by itself.', 'ok'); return; }
    if (!r.ok) { setMsg(msg, r.error || 'something went wrong. try again.', 'err'); return keepVisible(msg, 0); }
    onWaitlistDone(r, data);
  });
}

// ------------------------------------------------------------------ boot
// NFC cards point at /t/, which redirects here with ?src=nfc
function initTapped() {
  const b = $('#tapped');
  if (b && new URLSearchParams(location.search).get('src') === 'nfc') b.hidden = false;
}

// background footage: pause when reduced motion is on or the tab is hidden
function initSkyVideo() {
  const v = $('#sky-video');
  if (!v) return;
  if (reducedMotion) { v.removeAttribute('autoplay'); v.pause(); return; }
  document.addEventListener('visibilitychange', () => (document.hidden || document.body.classList.contains('past-hero') ? v.pause() : v.play().catch(() => {})));
}

function boot() {
  window.__moshBooted = true;
  initKeyboardAware();
  initTapped();
  initSkyVideo();
  initStatus();
  initReveal();
  renderRoom(CFG.room);
  renderLineup(CFG.lineup);
  $('#friday-when').textContent = CFG.friday || '10pm · room 605 · hyatt regency o’hare';
  initRoomBar();
  initViewer();
  initShare();
  initFlyers();
  initYouTube();
  initRequests();
  initWaitlist();
  if (API) {
    $('#live').className = 'live';
    if ('IntersectionObserver' in window) {
      const seen = new Set();
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
        const was = queueInView;
        queueInView = seen.size > 0;
        if (queueInView && !was && Date.now() - lastRefresh > 8000) refresh().then(schedulePoll);
      }, { rootMargin: '200px 0px' });
      [$('#requests'), $('#waitlist')].forEach((n) => io.observe(n));
    } else {
      queueInView = true;
    }
    refresh().then(schedulePoll);
    renderPending();
    flushOutbox();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastRefresh > 5000) refresh();
      flushOutbox();
    });
    window.addEventListener('online', () => { refresh(); flushOutbox(); });
  }
  window.__mosh = { refresh, flushOutbox, partyStatus, get state() { return state; }, api: API, outbox: outboxItems };
}
boot();
})();
