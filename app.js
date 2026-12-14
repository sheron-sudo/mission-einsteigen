'use strict';
(() => {
  const $ = (s, r = document) => r.querySelector(s);

  /* ------------------------------------------------------------------ */
  /* Daten                                                               */
  /* ------------------------------------------------------------------ */
  const CLIPS = [
    { key: 'walk',  asset: 'assets/01-walk.mp4',  alt: '01-walk.mp4',  label: 'Hinlaufen',  num: 1 },
    { key: 'wait',  asset: 'assets/02-wait.mp4',  alt: '02-wait.mp4',  label: 'Warten',     num: 2, hint: 'läuft einmal durch, startet am Ende neu' },
    { key: 'enter', asset: 'assets/03-enter.mp4', alt: '03-enter.mp4', label: 'Einsteigen', num: 3 },
  ];
  const WEAPONS = [
    'Fäuste', 'Messer', 'Pistole', 'SMG',
    'Schrotflinte', 'Karabiner', 'Sniper', 'RPG',
  ];
  const N = WEAPONS.length;
  const SECTOR = 360 / N;

  const state = {
    phase: 'boot',                 // boot | walk | wait | enter | car
    sources: {},                   // key -> { url, origin }
    images: {},                    // index -> objectURL
    muted: true,
    wheelOpen: false,
    paused: false,
    enterLoading: false,
    selected: -1,
    qDownAt: 0,
    pending: -1,
    pendingAt: 0,
  };

  /* ------------------------------------------------------------------ */
  /* Kleine Helfer                                                       */
  /* ------------------------------------------------------------------ */
  const byId = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let toastTimer = 0;
  function toast(msg) {
    const el = byId('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  /* ------------------------------------------------------------------ */
  /* IndexedDB                                                           */
  /* ------------------------------------------------------------------ */
  let dbPromise = null;
  function db() {
    if (!dbPromise) {
      dbPromise = new Promise((res, rej) => {
        const req = indexedDB.open('clipgame', 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains('files')) d.createObjectStore('files');
        };
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
      });
    }
    return dbPromise;
  }
  async function dbGet(key) {
    try {
      const d = await db();
      return await new Promise((res, rej) => {
        const t = d.transaction('files', 'readonly').objectStore('files').get(key);
        t.onsuccess = () => res(t.result || null);
        t.onerror = () => rej(t.error);
      });
    } catch (e) { return null; }
  }
  async function dbSet(key, val) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('files', 'readwrite').objectStore('files').put(val, key);
      t.onsuccess = () => res(true);
      t.onerror = () => rej(t.error);
    });
  }
  async function dbClear() {
    try {
      const d = await db();
      await new Promise((res, rej) => {
        const t = d.transaction('files', 'readwrite').objectStore('files').clear();
        t.onsuccess = () => res(true);
        t.onerror = () => rej(t.error);
      });
    } catch (e) { /* egal */ }
  }

  /* ------------------------------------------------------------------ */
  /* Dateien prüfen / laden                                              */
  /* ------------------------------------------------------------------ */
  function probeVideo(url) {
    return new Promise((res) => {
      const v = document.createElement('video');
      v.muted = true;
      v.preload = 'metadata';
      let done = false;
      const fin = (ok) => {
        if (done) return;
        done = true;
        v.removeAttribute('src');
        res(ok);
      };
      v.onloadedmetadata = () => fin(true);
      v.onerror = () => fin(false);
      setTimeout(() => fin(false), 8000);
      v.src = url;
    });
  }

  function probeImage(url) {
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => res(true);
      img.onerror = () => res(false);
      img.src = url;
    });
  }

  /* Große Clips liegen in Soße-Teilen im Ordner (03-enter.part1.mp4 …),
     damit sie sich einzeln hochladen lassen. Hier werden sie wieder
     zu einer Datei zusammengesetzt und dem Video übergeben. */
  async function loadParts(base) {
    const bufs = [];
    for (let i = 1; i <= 20; i++) {
      let r;
      try { r = await fetch(base + i + '.mp4', { cache: 'force-cache' }); } catch (e) { return null; }
      if (!r.ok) break;                     // ab dem ersten fehlenden Teil ist Schluss
      try { bufs.push(await r.arrayBuffer()); } catch (e) { return null; }
    }
    if (!bufs.length) return null;
    return { url: URL.createObjectURL(new Blob(bufs, { type: 'video/mp4' })), count: bufs.length };
  }

  // Große Clips in Teilen: erst starten, wenn der Ablauf beginnt – dann im
  // Hintergrund weiterladen, während Hinlaufen und Warten laufen.
  function ensureEnterParts() {
    if (state.partReady && state.partReady.enter) return state.partReady.enter;
    state.partReady = state.partReady || {};
    const cur = state.sources.enter;
    if (cur && cur.origin === 'own') return Promise.resolve(cur.url);
    state.partReady.enter = loadParts('03-enter.part').then((res) => {
      if (res && res.url) {
        state.sources.enter = { url: res.url, origin: 'assets', asset: res.url, name: null, parts: res.count };
        refreshRows();
        return res.url;
      }
      return null;
    }).catch(() => null);
    return state.partReady.enter;
  }

  async function resolveSources() {
    const out = {};
    for (const c of CLIPS) {
      const rec = await dbGet('clip:' + c.key);
      let url = null;
      let origin = null;
      if (rec && rec.blob) {
        url = URL.createObjectURL(rec.blob);
        origin = 'own';
      } else if (await probeVideo(c.asset)) {
        url = c.asset;
        origin = 'assets';
      } else if (c.alt && await probeVideo(c.alt)) {
        url = c.alt;
        origin = 'assets';
      }

      out[c.key] = { url, origin, asset: url && origin === 'assets' ? url : c.asset, name: rec && rec.name ? rec.name : null };
    }

    state.sources = out;
    state.partReady = {};
  }

  async function resolveImages() {
    for (let i = 0; i < N; i++) {
      const rec = await dbGet('wheel:' + i);
      if (rec && rec.blob) {
        state.images[i] = URL.createObjectURL(rec.blob);
        continue;
      }
      const asset = 'assets/wheel/' + (i + 1) + '.png';
      if (await probeImage(asset)) { state.images[i] = asset; continue; }
      const alt = 'wheel-' + (i + 1) + '.png';
      if (await probeImage(alt)) { state.images[i] = alt; continue; }
      const jpgA = 'assets/wheel/' + (i + 1) + '.jpg';
      if (await probeImage(jpgA)) { state.images[i] = jpgA; continue; }
      const jpgB = 'wheel-' + (i + 1) + '.jpg';
      if (await probeImage(jpgB)) state.images[i] = jpgB;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Videowiedergabe                                                     */
  /* ------------------------------------------------------------------ */
  const vids = { a: byId('clipA'), b: byId('clipB') };
  let frontId = 'a';
  const other = (id) => (id === 'a' ? 'b' : 'a');
  const front = () => vids[frontId];

  function ensureSrc(el, url) {
    if (!url) return false;
    if (el.dataset.url !== url) {
      el.dataset.url = url;
      el.src = url;
      el.load();
    }
    return true;
  }

  function waitEvent(el, name, ms = 9000) {
    return new Promise((res) => {
      let done = false;
      const on = () => { if (done) return; done = true; el.removeEventListener(name, on); clearTimeout(t); res(true); };
      const t = setTimeout(() => { if (done) return; done = true; el.removeEventListener(name, on); res(false); }, ms);
      el.addEventListener(name, on);
    });
  }

  async function showClip(key, opts = {}) {
    const src = state.sources[key];
    if (!src || !src.url) return null;
    const fade = opts.fade != null ? opts.fade : 0.35;
    const loop = !!opts.loop;

    const nextId = other(frontId);
    const next = vids[nextId];
    const prev = vids[frontId];

    if (!ensureSrc(next, src.url)) return null;
    next.loop = loop;
    next.muted = state.muted;
    next.style.transitionDuration = fade + 's';
    prev.style.transitionDuration = fade + 's';

    if (next.readyState < 1) await waitEvent(next, 'loadedmetadata', 12000);
    try { next.currentTime = 0; } catch (e) { /* noch nicht bereit */ }

    const p = next.play();
    if (p && p.catch) p.catch(() => { /* Autoplay blockiert: wir versuchen es erneut */ });

    next.classList.add('show');
    prev.classList.remove('show');
    frontId = nextId;

    setTimeout(() => {
      if (vids[nextId] !== vids[frontId]) return; // inzwischen weitergewechselt
      try { prev.pause(); } catch (e) { /* egal */ }
    }, fade * 1000 + 80);

    return next;
  }

  function onTime(v) {
    if (v !== front()) return;
    if (state.phase !== 'walk') return;
    const d = v.duration;
    if (!d || !isFinite(d)) return;
    if (d - v.currentTime <= 0.5) goWait();
  }

  function onEnded(v) {
    if (v !== front()) return;
    if (state.phase === 'walk') { goWait(); return; }
    if (state.phase === 'wait') { restartWait(v); return; }
    if (state.phase === 'enter') { inCar(); }
  }

  // Der Warte-Clip läuft einmal komplett durch. Erst wenn er zu Ende ist,
  // startet er wieder von vorne – keine Endlos-Schleife im Video-Element.
  // So kann er so lange dauern, wie er will, und wird bis F einfach neu gestartet.
  function restartWait(v) {
    if (state.phase !== 'wait') return;
    try { v.currentTime = 0; } catch (e) { /* noch nicht bereit */ }
    const p = v.play();
    if (p && p.catch) p.catch(() => {
      // Manche Browser brauchen nach dem Ende einen neuen Ladevorgang
      try { v.load(); v.play(); } catch (err) { /* egal */ }
    });
  }

  function onError(v) {
    if (v === front()) toast('Clip konnte nicht geladen werden.');
  }

  /* ------------------------------------------------------------------ */
  /* Ablauf                                                              */
  /* ------------------------------------------------------------------ */
  function showPrompt(on) {
    byId('prompt').classList.toggle('hidden', !on);
  }

  function startRun() {
    if (!state.sources.walk || !state.sources.walk.url) {
      toast('Es fehlt noch der Clip „Hinlaufen“.');
      openDrawer();
      return;
    }
    if (!state.sources.wait || !state.sources.wait.url) {
      toast('Es fehlt noch der Clip „Warten“.');
      openDrawer();
      return;
    }
    byId('startScreen').classList.add('gone');
    byId('wheelHint').classList.remove('hidden');
    setPaused(false);
    closeWheel();
    state.phase = 'walk';
    showPrompt(false);
    showClip('walk', { loop: false, fade: 0.15 });
    ensureEnterParts();
  }

  function goWait() {
    if (state.phase !== 'walk') return;
    state.phase = 'wait';
    showClip('wait', { loop: false, fade: 0.4 });
    showPrompt(true);

    // Einsteige-Clip im zweiten Element vorladen, damit F ohne Verzögerung geht
    setTimeout(() => {
      if (state.phase !== 'wait') return;
      const idle = vids[other(frontId)];
      const src = state.sources.enter;
      if (src && src.url) ensureSrc(idle, src.url);
    }, 700);
  }

  function pressF() {
    if (state.wheelOpen) return null;
    if (state.paused) { setPaused(false); return null; }
    if (state.phase === 'wait') return enterCar();
    if (state.phase === 'car') return resetRun();
    return null;
  }

  async function enterCar() {
    if (state.phase !== 'wait') return;
    if (state.enterLoading) return;

    const own = state.sources.enter && state.sources.enter.origin === 'own';
    if (!own && !(state.partReady && state.partReady.enter)) ensureEnterParts();

    // Liegt der große Clip in Teilen vor, warten wir kurz darauf – auch wenn
    // noch eine kleinere Ersatzdatei da ist, damit wirklich der volle Clip läuft.
    if (!own && state.partReady && state.partReady.enter) {
      state.enterLoading = true;
      const hint = setTimeout(() => toast('Einsteigen wird geladen …'), 1200);
      await Promise.race([state.partReady.enter, new Promise((r) => setTimeout(r, 8000))]);
      clearTimeout(hint);
      state.enterLoading = false;
      if (state.phase !== 'wait') return;
    }

    const src = state.sources.enter;
    if (!src || !src.url) { toast('Es fehlt noch der Clip „Einsteigen“.'); return; }
    state.phase = 'enter';
    showPrompt(false);
    showClip('enter', { loop: false, fade: 0.28 });
  }

  function inCar() {
    state.phase = 'car';
    byId('wheelHint').classList.remove('hidden');
    showPrompt(false);
  }

  function resetRun() {
    setPaused(false);
    closeWheel();
    byId('wheelHint').classList.remove('hidden');
    showPrompt(false);
    state.phase = 'walk';
    showClip('walk', { loop: false, fade: 0.3 });
  }

  /* ------------------------------------------------------------------ */
  /* Waffenrad                                                           */
  /* ------------------------------------------------------------------ */
  const slots = [];

  function buildSlots() {
    const host = byId('wheelSlots');
    WEAPONS.forEach((name, i) => {
      const angle = (i * SECTOR - 90) * Math.PI / 180;
      const el = document.createElement('div');
      el.className = 'slot';
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', name);
      el.style.setProperty('--i', i);
      el.style.setProperty('--x', Math.cos(angle).toFixed(5));
      el.style.setProperty('--y', Math.sin(angle).toFixed(5));
      el.innerHTML =
        '<div class="tile">' +
          '<span class="kn">' + (i + 1) + '</span>' +
          '<img alt="" hidden>' +
          '<span class="ph">' + name + '</span>' +
        '</div>';
      el.addEventListener('click', () => commitSel(i));
      host.appendChild(el);
      slots.push(el);
    });
  }

  function applyImage(i, url) {
    const el = slots[i];
    if (!el) return;
    const img = el.querySelector('img');
    const ph = el.querySelector('.ph');
    if (url) {
      img.src = url;
      img.hidden = false;
      ph.style.display = 'none';
    } else {
      img.removeAttribute('src');
      img.hidden = true;
      ph.style.display = '';
    }
  }

  function commitSel(i) {
    i = ((i % N) + N) % N;
    state.selected = i;
    state.pending = -1;
    slots.forEach((el, idx) => el.classList.toggle('sel', idx === i));
    byId('wheelTitle').textContent = WEAPONS[i];
    byId('wpnName').textContent = WEAPONS[i];
    if (state.wheelSeen) byId('wpnHud').classList.remove('hidden');
  }

  const angDist = (a, b) => {
    let d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  };

  function sectorCenter(i) {
    return i * SECTOR - 90;
  }

  function pickIndex(dx, dy) {
    const r = Math.hypot(dx, dy);
    if (r < 40) return -1;                    // Tote Zone in der Mitte
    const deg = Math.atan2(dy, dx) * 180 / Math.PI;

    let best = -1;
    let bestD = 1e9;
    for (let i = 0; i < N; i++) {
      const d = angDist(deg, sectorCenter(i));
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best === state.selected) return best;

    // Hysterese: nur wechseln, wenn der neue Sektor deutlich näher liegt
    if (state.selected >= 0) {
      const dCur = angDist(deg, sectorCenter(state.selected));
      if (dCur - bestD < 8) return state.selected;
    }
    return best;
  }

  function scheduleSel(i) {
    if (i < 0 || i === state.selected || i === state.pending) return;
    state.pending = i;
    state.pendingAt = performance.now();
    setTimeout(() => {
      if (state.pending === i && performance.now() - state.pendingAt >= 55) {
        commitSel(i);
      }
    }, 60);
  }

  function openWheel() {
    if (state.wheelOpen) return;
    if (state.phase === 'boot') return;   // nicht im Startmenü, sonst ab dem Hinlaufen
    state.wheelOpen = true;
    state.openCount = (state.openCount || 0) + 1;
    byId('wheel').classList.add('open');
    state.wheelSeen = true;
    if (state.selected < 0) commitSel(0); else commitSel(state.selected);
    byId('wpnHud').classList.remove('hidden');
  }

  function closeWheel() {
    if (!state.wheelOpen) return;
    state.wheelOpen = false;
    byId('wheel').classList.remove('open');
    state.pending = -1;
  }

  /* ------------------------------------------------------------------ */
  /* Drawer                                                              */
  /* ------------------------------------------------------------------ */
  function originLabel(src) {
    if (!src || !src.url) return { text: 'fehlt', cls: '' };
    if (src.origin === 'own') return { text: 'eigene Datei' + (src.name ? ' · ' + src.name : ''), cls: 'ok' };
    return { text: 'im Ordner · ' + (src.asset || ''), cls: 'ok' };
  }

  function buildRows() {
    const clipHost = byId('clipRows');
    CLIPS.forEach((c) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.dataset.key = c.key;
      row.innerHTML =
        '<div class="num">' + c.num + '</div>' +
        '<div class="meta"><b>' + c.label + '</b><span class="st"></span></div>' +
        '<button class="pick" type="button">Datei</button>' +
        '<input type="file" accept="video/*" hidden>';
      clipHost.appendChild(row);

      const input = row.querySelector('input');
      row.querySelector('.pick').addEventListener('click', () => input.click());
      input.addEventListener('change', async () => {
        const f = input.files && input.files[0];
        input.value = '';
        if (f) await saveClip(c.key, f);
      });
    });

    const wheelHost = byId('wheelRows');
    WEAPONS.forEach((name, i) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.dataset.wheel = i;
      row.innerHTML =
        '<img class="thumb" alt="">' +
        '<div class="meta"><b>' + name + '</b><span class="st">optional</span></div>' +
        '<button class="pick" type="button">Bild</button>' +
        '<input type="file" accept="image/*" hidden>';
      wheelHost.appendChild(row);

      const input = row.querySelector('input');
      row.querySelector('.pick').addEventListener('click', () => input.click());
      input.addEventListener('change', async () => {
        const f = input.files && input.files[0];
        input.value = '';
        if (f) await saveWheel(i, f);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Dateien für den Link herunterladen (feste Namen für GitHub)         */
  /* ------------------------------------------------------------------ */
  const CLIP_FILE = { walk: '01-walk.mp4', wait: '02-wait.mp4', enter: '03-enter.mp4' };

  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
  }

  async function exportForLink() {
    const files = [];
    for (const c of CLIPS) {
      const rec = await dbGet('clip:' + c.key);
      if (rec && rec.blob) files.push({ blob: rec.blob, name: CLIP_FILE[c.key] });
    }
    for (let i = 0; i < N; i++) {
      const rec = await dbGet('wheel:' + i);
      if (rec && rec.blob) {
        const jpg = /jpe?g/i.test((rec.type || '') + ' ' + (rec.name || ''));
        files.push({ blob: rec.blob, name: 'wheel-' + (i + 1) + (jpg ? '.jpg' : '.png') });
      }
    }
    if (!files.length) { toast('Du hast noch keine eigenen Dateien eingefügt.'); return; }
    toast(files.length + (files.length === 1 ? ' Datei wird heruntergeladen …' : ' Dateien werden heruntergeladen …'));
    for (const f of files) {
      downloadBlob(f.blob, f.name);
      await sleep(450);
    }
    setTimeout(() => toast('Fertig — diese Dateien im GitHub-Ordner der Seite hochladen.'), files.length * 450 + 700);
  }

  function refreshRows() {
    CLIPS.forEach((c) => {
      const row = document.querySelector('.row[data-key="' + c.key + '"]');
      if (!row) return;
      const st = row.querySelector('.st');
      const info = originLabel(state.sources[c.key]);
      st.textContent = info.text || 'fehlt';
      st.className = 'st ' + info.cls;
    });
    WEAPONS.forEach((name, i) => {
      const row = document.querySelector('.row[data-wheel="' + i + '"]');
      if (!row) return;
      const thumb = row.querySelector('.thumb');
      const url = state.images[i];
      const st = row.querySelector('.st');
      if (url) {
        thumb.src = url;
        thumb.hidden = false;
        st.textContent = 'Bild gesetzt';
        st.className = 'st ok';
      } else {
        thumb.removeAttribute('src');
        thumb.hidden = true;
        st.textContent = 'Platzhalter';
        st.className = 'st';
      }
    });
    updateStartNote();
  }

  async function saveClip(key, file) {
    try {
      await dbSet('clip:' + key, { blob: file, name: file.name, type: file.type });
      const old = state.sources[key];
      if (old && old.url && old.origin === 'own') URL.revokeObjectURL(old.url);
      state.sources[key] = { url: URL.createObjectURL(file), origin: 'own', name: file.name };
      refreshRows();
      toast(file.name + ' geladen');
      if (state.phase !== 'boot') resetRun();
    } catch (e) {
      toast('Datei konnte nicht gespeichert werden.');
    }
  }

  async function saveWheel(i, file) {
    try {
      await dbSet('wheel:' + i, { blob: file, name: file.name, type: file.type });
      const old = state.images[i];
      if (old && old.startsWith('blob:')) URL.revokeObjectURL(old);
      state.images[i] = URL.createObjectURL(file);
      applyImage(i, state.images[i]);
      refreshRows();
      toast('Bild für ' + WEAPONS[i] + ' gesetzt');
    } catch (e) {
      toast('Bild konnte nicht gespeichert werden.');
    }
  }

  function updateStartNote() {
    const missing = CLIPS.filter((c) => !state.sources[c.key] || !state.sources[c.key].url);
    const note = byId('menuNote');
    note.textContent = missing.length
      ? 'Es fehlen noch: ' + missing.map((c) => c.num + ' · ' + c.label).join(', ')
      : '';
  }

  /* Startmenü: das Screenshot-Bild wird wie im Launcher formatfüllend gelegt,
     der PLAY-Knopf sitzt exakt auf dem gedruckten Knopf im Bild. */
  const IMG_W = 1288;
  const IMG_H = 600;
  const PLAY_RECT = { x: 315, y: 346, w: 270, h: 68 };
  const MENU_FOCUS_X = 0.05;

  function layoutMenu() {
    const stage = byId('stage');
    const vw = stage.clientWidth;
    const vh = stage.clientHeight;
    const scale = Math.max(vw / IMG_W, vh / IMG_H);
    const w = IMG_W * scale;
    const h = IMG_H * scale;
    const left = -(w - vw) * MENU_FOCUS_X;
    const top = (vh - h) / 2;

    const layer = byId('menuLayer');
    layer.style.width = w + 'px';
    layer.style.height = h + 'px';
    layer.style.transform = 'translate(' + left + 'px,' + top + 'px)';

    const b = byId('btnPlay');
    b.style.left = PLAY_RECT.x * scale + 'px';
    b.style.top = PLAY_RECT.y * scale + 'px';
    b.style.width = PLAY_RECT.w * scale + 'px';
    b.style.height = PLAY_RECT.h * scale + 'px';
    b.style.fontSize = Math.round(30 * scale) + 'px';
    b.style.borderRadius = Math.max(2, 3 * scale) + 'px';

    const foot = byId('menuFoot');
    foot.style.fontSize = Math.round(13 * scale) + 'px';
  }

  /* ------------------------------------------------------------------ */
  /* Pause                                                               */
  /* ------------------------------------------------------------------ */
  const PAUSABLE = ['walk', 'wait', 'enter'];

  function setPaused(on) {
    if (!PAUSABLE.includes(state.phase)) return;
    if (on === state.paused) return;
    state.paused = on;
    const v = front();
    if (on) {
      try { v.pause(); } catch (e) { /* egal */ }
    } else {
      const p = v.play();
      if (p && p.catch) p.catch(() => { /* egal */ });
    }
    byId('pauseBadge').classList.toggle('hidden', !on);
    byId('btnPause').classList.toggle('on', on);
    byId('btnPause').innerHTML = on ? 'Weiter <kbd>Leer</kbd>' : 'Pause <kbd>Leer</kbd>';
  }

  function togglePause() {
    setPaused(!state.paused);
  }

  function toggleSound() {
    state.muted = !state.muted;
    vids.a.muted = state.muted;
    vids.b.muted = state.muted;
    byId('btnSound').textContent = state.muted ? 'Ton aus' : 'Ton an';
    byId('btnSound').classList.toggle('on', !state.muted);
    byId('menuSound').textContent = state.muted ? 'Ton an' : 'Ton aus';
  }

  function openDrawer() { byId('drawer').classList.add('open'); }
  function closeDrawer() { byId('drawer').classList.remove('open'); }

  /* ------------------------------------------------------------------ */
  /* Drag & Drop                                                         */
  /* ------------------------------------------------------------------ */
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    document.body.classList.add('dragover');
  });
  window.addEventListener('dragover', (e) => {
    if (!e.dataTransfer || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
  });
  window.addEventListener('dragleave', (e) => {
    if (!e.dataTransfer || !e.dataTransfer.types.includes('Files')) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) document.body.classList.remove('dragover');
  });
  window.addEventListener('drop', async (e) => {
    if (!e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault();
    dragDepth = 0;
    document.body.classList.remove('dragover');

    const files = Array.from(e.dataTransfer.files);
    const videos = files.filter((f) => f.type.startsWith('video/'))
      .sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
    const images = files.filter((f) => f.type.startsWith('image/'))
      .sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));

    if (videos.length) {
      const use = videos.slice(0, CLIPS.length);
      for (let i = 0; i < use.length; i++) await saveClip(CLIPS[i].key, use[i]);
      if (videos.length > CLIPS.length) toast('Nur die ersten drei Videos wurden übernommen.');
      resetRun();
    }
    if (images.length) {
      const use = images.slice(0, N);
      for (let i = 0; i < use.length; i++) await saveWheel(i, use[i]);
    }
    if (!videos.length && !images.length) toast('Bitte Video- oder Bilddateien ablegen.');
  });

  /* ------------------------------------------------------------------ */
  /* Ereignisse                                                          */
  /* ------------------------------------------------------------------ */
  function wireEvents() {
    ['a', 'b'].forEach((k) => {
      const v = vids[k];
      v.addEventListener('timeupdate', () => onTime(v));
      v.addEventListener('ended', () => onEnded(v));
      v.addEventListener('error', () => onError(v));
    });

    byId('btnPlay').addEventListener('click', startRun);

    const hint = byId('wheelHint');
    hint.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      openWheel();
    });
    window.addEventListener('pointerup', closeWheel);
    window.addEventListener('pointercancel', closeWheel);
    byId('menuFiles').addEventListener('click', openDrawer);
    byId('menuSound').addEventListener('click', toggleSound);
    byId('btnAgain').addEventListener('click', resetRun);
    byId('prompt').addEventListener('click', pressF);
    byId('btnSetup').addEventListener('click', () => {
      byId('drawer').classList.contains('open') ? closeDrawer() : openDrawer();
    });
    byId('btnCloseDrawer').addEventListener('click', closeDrawer);

    byId('btnPause').addEventListener('click', togglePause);
    byId('btnExport').addEventListener('click', exportForLink);
    byId('btnSound').addEventListener('click', toggleSound);

    byId('btnFull').addEventListener('click', () => {
      const d = document;
      if (!d.fullscreenElement) {
        (d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen || (() => {})).call(d.documentElement);
      } else {
        (d.exitFullscreen || d.webkitExitFullscreen || (() => {})).call(d);
      }
    });

    byId('btnReset').addEventListener('click', async () => {
      await dbClear();
      location.reload();
    });

    byId('bulkClips').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || [])
        .sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }))
        .slice(0, CLIPS.length);
      e.target.value = '';
      for (let i = 0; i < files.length; i++) await saveClip(CLIPS[i].key, files[i]);
      resetRun();
    });

    // Klick irgendwo = F (wenn gerade gewartet wird)
    byId('stage').addEventListener('click', (e) => {
      if (e.target.closest('button, input, #drawer, #startScreen, #wheel, #topbar')) return;
      if (state.phase === 'wait') pressF();
    });

    window.addEventListener('pointermove', (e) => {
      const dot = byId('cursorDot');
      dot.style.left = e.clientX + 'px';
      dot.style.top = e.clientY + 'px';
      if (!state.wheelOpen) return;
      const dx = e.clientX - window.innerWidth / 2;
      const dy = e.clientY - window.innerHeight / 2;
      scheduleSel(pickIndex(dx, dy));
    }, { passive: true });

    window.addEventListener('wheel', (e) => {
      if (!state.wheelOpen) return;
      e.preventDefault();
      commitSel(state.selected + (e.deltaY > 0 ? 1 : -1));
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const k = e.key.toLowerCase();

      if (state.phase === 'boot' && (k === 'enter' || k === ' ')) {
        e.preventDefault();
        startRun();
        return;
      }
      if (k === 'tab') {
        e.preventDefault();
        if (e.repeat) return;
        openWheel();
        return;
      }
      if (k === ' ' || k === 'spacebar' || e.code === 'Space') { e.preventDefault(); togglePause(); return; }
      if (k === 'f') { e.preventDefault(); pressF(); return; }
      if (k === 'r') { e.preventDefault(); if (state.phase !== 'boot') resetRun(); return; }
      if (k === 'escape') { closeWheel(); closeDrawer(); return; }
      if (k === 'arrowright' || k === 'arrowdown') { e.preventDefault(); commitSel(state.selected + 1); return; }
      if (k === 'arrowleft' || k === 'arrowup') { e.preventDefault(); commitSel(state.selected - 1); return; }
    });

    window.addEventListener('keyup', (e) => {
      if (e.key.toLowerCase() !== 'tab') return;
      e.preventDefault();
      closeWheel();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Start                                                               */
  /* ------------------------------------------------------------------ */
  async function boot() {
    buildSlots();
    buildRows();
    wireEvents();

    await resolveSources();
    await resolveImages();
    Object.keys(state.images).forEach((i) => applyImage(Number(i), state.images[i]));

    layoutMenu();
    window.addEventListener('resize', layoutMenu);
    window.addEventListener('orientationchange', layoutMenu);

    commitSel(0);
    refreshRows();

    // erste beiden Clips vorladen
    if (state.sources.walk && state.sources.walk.url) ensureSrc(vids.a, state.sources.walk.url);
    if (state.sources.wait && state.sources.wait.url) ensureSrc(vids.b, state.sources.wait.url);

    state.phase = 'boot';
  }

  boot();

  /* Debug-Anzeige: nur mit ?debug=1 in der Adresse */
  if (new URLSearchParams(location.search).has('debug')) {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:999;background:rgba(0,0,0,.75);' +
      'color:#6f6;font:12px/1.5 monospace;padding:8px 10px;border-radius:8px;white-space:pre';
    document.body.appendChild(d);
    setInterval(() => {
      d.textContent = 'phase=' + state.phase +
        '\nwheel=' + state.wheelOpen +
        '\nsel=' + state.selected + ' ' + (WEAPONS[state.selected] || '-') +
        '\npend=' + state.pending + '  opens=' + (state.openCount || 0) +
        '\nV=' + [vids.a, vids.b].map((v) => (v.dataset.url || '-').split('/').pop() + ':' + (v.paused ? 'p' : 'r') + ':' + v.currentTime.toFixed(1)).join(' | ');
    }, 200);
  }
})();
