(function () {
  const TF = (globalThis.TF = globalThis.TF || {});
  const CFG = TF.CFG, HW = CFG.TW / 2, HH = CFG.TH / 2;

  const params = new URLSearchParams(location.search);
  const wallpaper = params.get('wallpaper') === '1' || typeof window.wallpaperRegisterAudioListener === 'function';
  const SAVE_KEY = 'townfolk_save_v1';
  const SPEEDS = [0.5, 1, 2, 4, 8, 16, 32, 64];

  const canvas = document.getElementById('c');
  const renderer = new TF.Renderer(canvas);
  let town = null, clock = null;
  let speed = parseFloat(params.get('speed')) || 1, paused = false;
  let acc = 0, last = 0, lastSave = 0, frameGap = 0;
  let lowPower = params.get('lowpower') === '1' || wallpaper;
  // wallpaper cost controls: a frame-rate cap, and a pixel budget so huge monitors are rendered smaller and scaled up by the browser
  let maxFps = parseFloat(params.get('fps')) || 30;
  const QUALITY = { high: 8.5e6, balanced: 3.2e6, low: 1.7e6 };
  let quality = QUALITY[params.get('quality')] ? params.get('quality') : 'high';
  let autoCam = true, idleSince = 0, drag = null;

  renderer.opts.hud = params.get('hud') !== '0' && !wallpaper;
  renderer.opts.speed = speed;

  function resize() {
    let dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 2);
    if (lowPower) dpr = Math.max(0.5, Math.min(dpr, Math.sqrt(QUALITY[quality] / (window.innerWidth * window.innerHeight))));
    renderer.dpr = dpr;
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------------------------------------------------------------- town lifecycle
  function newTown(seed) {
    clock = new TF.Clock();
    town = new TF.Town(seed, clock);
    town.init();
    renderer.setTown(town);
    snapCamera();
    history.replaceState(null, '', '?seed=' + seed + (wallpaper ? '&wallpaper=1' : ''));
  }

  // onlySeed: resume only if the save is for this map (a ?seed= address); otherwise any save is resumed
  function loadSaved(onlySeed) {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (d.v !== 1) return false;
      if (onlySeed !== undefined && (d.seed >>> 0) !== onlySeed) return false;
      clock = new TF.Clock();
      town = TF.Town.fromSave(d, clock);
      renderer.setTown(town);
      snapCamera();
      return true;
    } catch (e) { console.warn('save load failed', e); return false; }
  }

  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(town.serialize())); } catch (e) { /* storage full or blocked */ }
  }

  // ---------------------------------------------------------------- camera
  function townBounds() {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    const grow = (gx, gy, z) => {
      const sx = (gx - gy) * HW, sy = (gx + gy) * HH - z * CFG.ZS;
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    };
    for (const b of town.buildings) {
      if (b.state === 'gone') continue;
      const z = (b.def.wallH || 10) + (b.def.roofH || 8);
      grow(b.x, b.y, z); grow(b.x + b.w, b.y, z); grow(b.x, b.y + b.h, 0); grow(b.x + b.w, b.y + b.h, 0);
    }
    return { x0, x1, y0, y1 };
  }

  function cameraTarget() {
    const b = townBounds();
    const minW = 560, minH = 380;
    let w = b.x1 - b.x0 + 300, h = b.y1 - b.y0 + 240;
    w = Math.max(w, minW); h = Math.max(h, minH);
    const zoom = Math.max(0.55, Math.min(2.4, Math.min(window.innerWidth / w, window.innerHeight / h)));
    return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 + 10, zoom };
  }

  function snapCamera() {
    const t = cameraTarget();
    renderer.cam.x = t.x; renderer.cam.y = t.y; renderer.cam.zoom = t.zoom;
  }

  function updateCamera(dt, time) {
    if (!autoCam) {
      if (idleSince && time - idleSince > 45000) { autoCam = true; idleSince = 0; }
      return;
    }
    const t = cameraTarget(), cam = renderer.cam;
    const k = Math.min(1, dt * 0.6);
    const sway = Math.sin(time / 9000) * 18, swayY = Math.cos(time / 11000) * 8;
    cam.x += (t.x + sway - cam.x) * k;
    cam.y += (t.y + swayY - cam.y) * k;
    cam.zoom += (t.zoom - cam.zoom) * Math.min(1, dt * 0.35);
  }

  // ---------------------------------------------------------------- input
  function setSpeed(i) {
    speed = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i))];
    renderer.opts.speed = speed;
  }
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === ' ') { paused = !paused; renderer.opts.paused = paused; e.preventDefault(); }
    else if (k === '+' || k === '=') setSpeed(SPEEDS.indexOf(speed) + 1);
    else if (k === '-' || k === '_') setSpeed(SPEEDS.indexOf(speed) - 1);
    else if (k === 'h' || k === 'H') renderer.opts.hud = !renderer.opts.hud;
    else if (k === 'c' || k === 'C') { autoCam = !autoCam; idleSince = autoCam ? 0 : performance.now(); }
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
    else if (k === 'R') { localStorage.removeItem(SAVE_KEY); newTown((Math.random() * 1e9) | 0); }
  });
  canvas.addEventListener('mousedown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('mouseup', () => { drag = null; });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const cam = renderer.cam, z = cam.zoom;
    cam.x -= (e.clientX - drag.x) / z; cam.y -= (e.clientY - drag.y) / z;
    drag.x = e.clientX; drag.y = e.clientY;
    autoCam = false; idleSince = performance.now();
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const cam = renderer.cam;
    cam.zoom = Math.max(0.4, Math.min(4, cam.zoom * Math.exp(-e.deltaY * 0.0012)));
    autoCam = false; idleSince = performance.now();
  }, { passive: false });

  // ---------------------------------------------------------------- debug panel (press D)
  function skipHours(hrs) {
    const n = Math.round((hrs * CFG.DAY_SECONDS / 24) / CFG.SIM_DT);
    for (let i = 0; i < n; i++) town.update(CFG.SIM_DT);
  }
  const dbg = document.createElement('div');
  dbg.style.cssText = 'position:fixed;top:14px;right:14px;z-index:9;display:none;font:12px system-ui,sans-serif;color:#fff;background:rgba(14,20,34,.8);padding:10px 12px;border-radius:10px;max-width:260px;user-select:none';
  dbg.innerHTML = '<div style="font-weight:600;margin-bottom:6px;display:flex;justify-content:space-between">Debug <span id="dbg-close" style="cursor:pointer;opacity:.7" title="Close (D)">✕</span></div><div id="dbg-speed"></div><div id="dbg-skip" style="margin-top:6px"></div><div id="dbg-info" style="margin-top:8px;opacity:.8;line-height:1.4"></div>';
  document.body.appendChild(dbg);
  const btn = (label, fn, id) => {
    const b = document.createElement('button');
    b.textContent = label; if (id) b.dataset.id = id;
    b.style.cssText = 'margin:0 4px 4px 0;padding:3px 8px;border:0;border-radius:6px;background:#3a4a6a;color:#fff;cursor:pointer;font:inherit';
    b.addEventListener('click', (e) => { fn(); e.target.blur(); });
    return b;
  };
  const speedBox = dbg.querySelector('#dbg-speed'), skipBox = dbg.querySelector('#dbg-skip'), infoBox = dbg.querySelector('#dbg-info');
  speedBox.appendChild(btn('⏸', () => { paused = !paused; renderer.opts.paused = paused; }));
  SPEEDS.forEach((s) => speedBox.appendChild(btn(s + '×', () => { paused = false; renderer.opts.paused = false; speed = s; renderer.opts.speed = s; }, 's' + s)));
  [['+1 h', 1], ['+6 h', 6], ['+1 day', 24], ['+5 days', 120]].forEach(([l, h]) => skipBox.appendChild(btn(l, () => skipHours(h))));
  // weather: force a type, or switch rain/snow off entirely
  const wxRow = document.createElement('div'); wxRow.style.marginTop = '6px';
  dbg.insertBefore(wxRow, infoBox);
  [['Auto', null], ['Rain', 'rain'], ['Storm', 'storm'], ['Fog', 'fog'], ['Snow', 'snow'], ['Blizzard', 'blizzard']].forEach(([l, v]) =>
    wxRow.appendChild(btn(l, () => { town.forceWeather = v; }, 'w' + v)));
  wxRow.appendChild(btn('⛵ Send boat', () => town.sendBoat(2)));
  wxRow.appendChild(btn('🍞 Famine (food=0)', () => { town.stock.food = 0; }));
  wxRow.appendChild(btn('⏳ +20 yrs', () => { for (const n of town.npcs) n.age += 20; }));
  wxRow.appendChild(btn('🪵 No firewood', () => { town.stock.wood = 0; }));
  wxRow.appendChild(btn('🕵 Make thief', () => { const n = town.npcs.find((q) => !q.criminal && q.role !== 'police'); if (n) { n.criminal = true; n.crimeTonight = true; n.crimeDay = town.clock.dayIndex; } }));
  wxRow.appendChild(btn('🤒 Make 3 ill', () => { if (!CFG.SICKNESS) return; const q = town.npcs.filter((n) => !n.sick && !n.boat && n.role !== 'doctor'); for (let k = 0; k < 3 && q.length; k++) town.fallIll(q.splice((Math.random() * q.length) | 0, 1)[0]); }));
  wxRow.appendChild(btn('🔨 Wear −30', () => { for (const b of town.buildings) if (b.state === 'done' && b.type !== 'shed' && !b.def.field) b.cond = Math.max(5, b.cond - 30); }));
  wxRow.appendChild(btn('⚡ Strike building', () => town.strike(true)));
  wxRow.appendChild(btn('⚡ Strike random', () => town.strike(false)));
  const compassOn = () => !!renderer.opts.compass;
  const compassBtn = btn('🧭 Compass: OFF', () => { renderer.opts.compass = !compassOn(); syncCompassBtn(); });
  function syncCompassBtn() { const on = compassOn(); compassBtn.textContent = '🧭 Compass: ' + (on ? 'ON' : 'OFF'); compassBtn.style.background = on ? '#3a4a6a' : '#a8452f'; }
  wxRow.appendChild(compassBtn); syncCompassBtn();
  // full screen toggle button (the F key does the same); the browser only allows it from a click or key press
  function toggleFullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement) { if (document.exitFullscreen) document.exitFullscreen(); }
    else if (el.requestFullscreen) { const p = el.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
  }
  const fsBtn = btn('⛶ Full screen', () => toggleFullscreen());
  document.addEventListener('fullscreenchange', () => { fsBtn.textContent = document.fullscreenElement ? '⛶ Exit full screen' : '⛶ Full screen'; });
  wxRow.appendChild(fsBtn);
  window.addEventListener('mousemove', (e) => { const r2 = renderer.canvas ? renderer.canvas.getBoundingClientRect() : null; renderer.mouse = r2 ? [(e.clientX - r2.left) * (renderer.W / r2.width), (e.clientY - r2.top) * (renderer.H / r2.height)] : [e.clientX, e.clientY]; });
  const precipBtn = btn('Rain/snow: ON', () => togglePrecip());
  wxRow.appendChild(precipBtn);
  function togglePrecip() {
    town.precipOff = !town.precipOff;
    precipBtn.textContent = 'Rain/snow: ' + (town.precipOff ? 'OFF' : 'ON');
    precipBtn.style.background = town.precipOff ? '#a8452f' : '#3a4a6a';
  }
  // open state is remembered; ?debug=1 forces it open. A small gear button is always there (not in wallpaper mode).
  let dbgOn = params.get('debug') === '1' || localStorage.getItem('townfolk_debug') === '1';
  const gear = document.createElement('button');
  gear.textContent = '🛠'; gear.title = 'Debug panel (D)';
  gear.style.cssText = 'position:fixed;top:14px;right:14px;z-index:8;width:30px;height:30px;border:0;border-radius:8px;background:rgba(14,20,34,.55);color:#fff;font-size:15px;cursor:pointer;opacity:.7';
  if (!wallpaper) document.body.appendChild(gear);
  // a full screen button next to the gear (shown whenever the gear is; the panel has its own full screen button too)
  const fsGear = document.createElement('button');
  fsGear.textContent = '⛶'; fsGear.title = 'Full screen (F)';
  fsGear.style.cssText = gear.style.cssText; fsGear.style.right = '52px';
  fsGear.addEventListener('click', (e) => { toggleFullscreen(); e.target.blur(); });
  if (!wallpaper) document.body.appendChild(fsGear);
  document.addEventListener('fullscreenchange', () => { fsGear.title = document.fullscreenElement ? 'Exit full screen (F)' : 'Full screen (F)'; fsGear.textContent = document.fullscreenElement ? '🗗' : '⛶'; });
  function applyDebug() {
    dbg.style.display = dbgOn ? 'block' : 'none';
    gear.style.display = dbgOn || wallpaper ? 'none' : 'block';
    fsGear.style.display = dbgOn || wallpaper ? 'none' : 'block';
    try { localStorage.setItem('townfolk_debug', dbgOn ? '1' : '0'); } catch (e) { /* ignore */ }
  }
  function toggleDebug() { dbgOn = !dbgOn; applyDebug(); }
  gear.addEventListener('click', (e) => { toggleDebug(); e.target.blur(); });
  dbg.querySelector('#dbg-close').addEventListener('click', toggleDebug);
  applyDebug();
  setInterval(() => {
    if (!dbgOn || !town) return;
    for (const b of speedBox.querySelectorAll('button[data-id]')) b.style.background = 's' + speed === b.dataset.id ? '#4f8cff' : '#3a4a6a';
    for (const b of wxRow.querySelectorAll('button[data-id]')) b.style.background = b.dataset.id === 'w' + town.forceWeather ? '#4f8cff' : '#3a4a6a';
    precipBtn.textContent = 'Rain/snow: ' + (town.precipOff ? 'OFF' : 'ON');
    precipBtn.style.background = town.precipOff ? '#a8452f' : '#3a4a6a';
    const sites = town.sites().length, st = {};
    for (const n of town.npcs) st[n.state] = (st[n.state] || 0) + 1;
    infoBox.textContent = 'Speed ×' + speed + (paused ? ' (paused)' : '') + ' · sites ' + sites + ' · buildings ' + town.buildings.length +
      ' · stuck ' + town.stats.stuck + ' · deaths ' + (town.stats.deaths || 0) + ' · ill ' + town.sickCount + ' · ' + Object.entries(st).map((e) => e[0] + ' ' + e[1]).join(', ');
  }, 300);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'd' || e.key === 'D') toggleDebug();
    else if (e.key === 'p' || e.key === 'P') togglePrecip();
    else if (e.key === ']') skipHours(1);
    else if (e.key === '}') skipHours(24);
    else if (e.key >= '1' && e.key <= '8') { speed = SPEEDS[+e.key - 1]; renderer.opts.speed = speed; paused = false; renderer.opts.paused = false; }
  });

  // Wallpaper Engine integration
  window.wallpaperPropertyListener = {
    applyUserProperties(p) {
      if (p.speed) setSpeed(SPEEDS.indexOf(Number(p.speed.value)) >= 0 ? SPEEDS.indexOf(Number(p.speed.value)) : 1);
      if (p.showhud) renderer.opts.hud = !!p.showhud.value;
      if (p.lowpower) { lowPower = !!p.lowpower.value; resize(); }
      if (p.maxfps) maxFps = Math.max(10, Math.min(60, Number(p.maxfps.value) || 24));
      if (p.quality && QUALITY[p.quality.value]) { quality = p.quality.value; resize(); }
    },
    setPaused(v) { paused = !!v; renderer.opts.paused = paused; },
  };

  // ---------------------------------------------------------------- main loop
  function frame(ts) {
    requestAnimationFrame(frame);
    const gap = lowPower ? 1000 / maxFps : 0;
    if (ts - last < gap - 2) return;
    let dt = Math.min((ts - last) / 1000, 0.1);
    if (!last) dt = 0.016;
    last = ts;
    if (!paused) {
      acc += dt * speed;
      let steps = 0;
      while (acc >= CFG.SIM_DT && steps < CFG.MAX_STEPS) { town.update(CFG.SIM_DT); acc -= CFG.SIM_DT; steps++; }
      if (steps >= CFG.MAX_STEPS) acc = 0;
    }
    updateCamera(dt, ts);
    renderer.draw(dt);
    if (ts - lastSave > 20000) { lastSave = ts; save(); }
  }

  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else last = 0; });

  // ---------------------------------------------------------------- boot
  const seedParam = params.get('seed');
  // the address carries the current town's seed, so reloading or reopening it resumes that town; a different seed starts that map fresh
  if (seedParam !== null) { const sd = parseInt(seedParam, 10) >>> 0; if (!loadSaved(sd)) newTown(sd); }
  else if (!loadSaved()) newTown(((Math.random() * 1e9) | 0) >>> 0);

  // debug / test hook
  TF.app = { get town() { return town; }, renderer, setSpeed, fastForward(days) { const n = days * CFG.DAY_SECONDS / CFG.SIM_DT; for (let i = 0; i < n; i++) town.update(CFG.SIM_DT); snapCamera(); }, set paused(v) { paused = v; renderer.opts.paused = v; } };
  requestAnimationFrame(frame);
})();
