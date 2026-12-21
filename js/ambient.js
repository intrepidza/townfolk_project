(function () {
  const TF = (globalThis.TF = globalThis.TF || {});
  const T = TF.T, TAU = Math.PI * 2;
  const WATER_Z = -6;   // water sits 6px below the land
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);

  // Purely decorative life: gulls, songbirds, migrating geese, the odd whale and leaping fish.
  // Nothing here touches the simulation; it all runs on real time and is drawn under the day/night tint.
  class Ambient {
    constructor(r) {
      this.r = r; this.town = null;
      this.birds = []; this.geese = null; this.gooseT = rand(25, 60);
      this.whale = null; this.whaleT = rand(35, 80);
      this.fish = []; this.fishT = rand(2, 6);
      this.deep = []; this.shore = [];
      this.clouds = null;
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const g = c.getContext('2d'), gr = g.createRadialGradient(48, 48, 0, 48, 48, 48);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.62, 'rgba(255,255,255,0.96)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
      this.puff = c;
    }

    // ------------------------------------------------------------------ clouds
    // Clouds drift over the island on the wind. Each one is made of overlapping puffs, floats high above the
    // buildings, and casts a matching soft shadow on the ground, offset away from the sun.
    // clouds come in very different sizes: thin wisps, ordinary puffs, tall cumulus, long flat streaks and the occasional giant
    makeCloud(anywhere) {
      const N = this.r.town.world.n, puffs = [];
      const roll = Math.random();
      let n, sc, spread, rr, lift, alt, flat = false;
      if (roll < 0.28) { n = 2 + ((Math.random() * 2) | 0); sc = rand(0.42, 0.7); spread = rand(60, 80); rr = [18, 26]; lift = 3; alt = rand(200, 270); }          // wisp
      else if (roll < 0.58) { n = 4 + ((Math.random() * 3) | 0); sc = rand(0.8, 1.2); spread = rand(80, 100); rr = [25, 36]; lift = 7; alt = rand(160, 230); }      // ordinary puff
      else if (roll < 0.8) { n = 8 + ((Math.random() * 5) | 0); sc = rand(1.3, 1.9); spread = rand(78, 96); rr = [26, 40]; lift = 13; alt = rand(140, 200); }       // tall cumulus
      else if (roll < 0.93) { n = 9 + ((Math.random() * 6) | 0); sc = rand(1.1, 1.7); spread = rand(125, 155); rr = [13, 21]; lift = 1.5; alt = rand(180, 240); flat = true; } // long flat streak
      else { n = 12 + ((Math.random() * 5) | 0); sc = rand(2.0, 2.7); spread = rand(80, 95); rr = [26, 38]; lift = 14; alt = rand(130, 180); }                       // giant
      for (let i = 0; i < n; i++) {
        const f = (i - (n - 1) / 2) / n;
        puffs.push({
          dx: f * spread * (n > 7 ? 1.25 : 1),
          dy: flat ? rand(-2.5, 2.5) : rand(-5, 5) - (1 - Math.abs(f) * 2) * lift,
          r: rand(rr[0], rr[1]) * (flat ? 1 - Math.abs(f) * 0.35 : 1 - Math.abs(f) * 0.55),
        });
      }
      // small, high clouds are carried faster by the wind than the big low ones
      const spd = (sc < 0.8 ? rand(1.1, 1.5) : sc > 1.8 ? rand(0.6, 0.85) : rand(0.8, 1.2));
      // clouds live in a box around wherever the camera is looking, so an overcast sky is actually overhead
      const bx = this.cloudBox();
      let x, y;
      if (anywhere) { x = rand(bx.cx - bx.h, bx.cx + bx.h); y = rand(bx.cy - bx.h, bx.cy + bx.h); }
      else if (Math.random() < 0.68) { x = bx.cx - bx.h - rand(0, 10); y = rand(bx.cy - bx.h, bx.cy + bx.h); }   // blown in from upwind
      else { y = bx.cy - bx.h - rand(0, 10); x = rand(bx.cx - bx.h, bx.cx + bx.h); }
      return { x, y, alt, sc, puffs, fade: 0, spd };
    }

    // the patch of sky (in tile coordinates) that clouds are kept within: centred on the camera, bigger when zoomed out
    cloudBox() {
      const cam = this.r.cam, wx = cam.x, wy = cam.y;
      // clouds are drawn high above their ground position, so the patch of sky sits ~6 tiles 'south' of the camera
      // for the raised clouds to appear over the part of the island being looked at
      const hw = TF.CFG.TW / 2, hh = TF.CFG.TH / 2;
      return { cx: (wx / hw + wy / hh) / 2 + 6, cy: (wy / hh - wx / hw) / 2 + 6, h: clamp(36 / Math.max(0.4, cam.zoom) + 8, 18, 46) };
    }

    updateClouds(dt) {
      const r = this.r, N = r.town.world.n, wx = r.wx;
      if (!this.clouds) { this.clouds = []; for (let i = 0; i < 26; i++) this.clouds.push(this.makeCloud(true)); }
      const cover = clamp(wx.cloud + wx.rain * 0.3, 0, 1), count = 3 + cover * 21;
      // never still: a gentle but clearly visible drift even in dead calm, picking up steadily as the wind rises (storms really move them)
      const sp = 0.4 + Math.pow(clamp(wx.wind, 0, 1), 1.5) * 2.2;
      const bx = this.cloudBox();
      this.clouds.forEach((c, i) => {
        c.x += sp * c.spd * 0.9 * dt; c.y += sp * c.spd * 0.42 * dt;
        // drifted out the far side, or the camera has moved well away: bring in a fresh cloud from upwind
        if (c.x > bx.cx + bx.h + 4 || c.y > bx.cy + bx.h + 4 || c.x < bx.cx - bx.h * 1.7 || c.y < bx.cy - bx.h * 1.7) Object.assign(c, this.makeCloud(c.x < bx.cx - bx.h * 1.7 || c.y < bx.cy - bx.h * 1.7), { fade: 0 });
        const target = clamp(count - i, 0, 1);
        c.fade += (target - c.fade) * Math.min(1, dt * 0.6);
      });
    }

    drawCloudShadows() {
      if (!this.clouds) return;
      const r = this.r, ctx = r.ctx, zm = r.zm, s = r.sun;
      if (!s || s.elev < 0.04) return;
      const strength = clamp(s.elev * 1.6, 0, 1) * 0.34;
      for (const c of this.clouds) {
        if (c.fade < 0.02) continue;
        // the shadow lands away from the sun, further for higher clouds
        const ox = s.dx * s.L * c.alt * zm * 0.5, oy = s.dy * s.L * c.alt * zm * 0.5;
        const gx = r.px(c.x, c.y) + ox, gy = r.py(c.x, c.y, 0) + oy;
        ctx.globalAlpha = strength * c.fade * (0.6 + 0.4 * r.wx.cloud);
        for (const p of c.puffs) {
          const rr = p.r * c.sc * zm * 1.5;
          ctx.drawImage(r.cloudSprite, gx + p.dx * c.sc * zm - rr, gy + p.dy * 0.25 * c.sc * zm - rr * 0.5, rr * 2, rr);
        }
      }
      ctx.globalAlpha = 1;
    }

    drawClouds() {
      if (!this.clouds) return;
      const r = this.r, ctx = r.ctx, zm = r.zm, wx = r.wx;
      const gray = clamp(wx.rain * 0.6 + wx.storm * 0.5 + wx.cloud * 0.25, 0, 0.85);
      const top = Math.round(255 - gray * 120), mid = Math.round(236 - gray * 120), low = Math.round(206 - gray * 110);
      for (const c of this.clouds) {
        if (c.fade < 0.02) continue;
        const X = r.px(c.x, c.y), Y = r.py(c.x, c.y, c.alt);
        if (X < -260 * zm || X > r.W + 260 * zm || Y < -160 * zm || Y > r.H + 160 * zm) continue;
        ctx.globalAlpha = 0.82 * c.fade;
        // grey underside first, then the brighter tops
        for (const p of c.puffs) { const rr = p.r * c.sc * zm; ctx.drawImage(this.tinted(low), X + p.dx * c.sc * zm - rr * 1.08, Y + p.dy * c.sc * zm + rr * 0.45 - rr * 0.8, rr * 2.16, rr * 1.7); }
        for (const p of c.puffs) {
          const rr = p.r * c.sc * zm;
          ctx.globalAlpha = 0.9 * c.fade;
          ctx.drawImage(this.tinted(mid), X + p.dx * c.sc * zm - rr * 1.05, Y + p.dy * c.sc * zm - rr * 0.95, rr * 2.1, rr * 1.9);
        }
        for (const p of c.puffs) {
          const rr = p.r * c.sc * zm * 0.78;
          ctx.globalAlpha = 0.95 * c.fade;
          ctx.drawImage(this.tinted(top), X + p.dx * c.sc * zm - rr * 1.0 - rr * 0.18, Y + p.dy * c.sc * zm - rr * 1.15, rr * 2, rr * 1.7);
        }
      }
      ctx.globalAlpha = 1;
    }

    // the puff sprite recoloured to a grey level, cached
    tinted(v) {
      this.tcache = this.tcache || {};
      const key = v >> 2;
      if (this.tcache[key]) return this.tcache[key];
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const g = c.getContext('2d'); g.drawImage(this.puff, 0, 0);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(' + (key << 2) + ',' + Math.min(255, (key << 2) + 3) + ',' + Math.min(255, (key << 2) + 8) + ')'; g.fillRect(0, 0, 96, 96);
      return (this.tcache[key] = c);
    }


    prepare() {
      const w = this.r.town.world, N = w.n;
      this.town = this.r.town; this.deep = []; this.shore = []; this.birds = []; this.geese = null; this.whale = null; this.fish = [];
      for (let y = 1; y < N - 1; y++) {
        for (let x = 1; x < N - 1; x++) {
          const i = y * N + x;
          if (w.terrain[i] !== T.WATER) continue;
          let open = true;
          for (let j = -1; j <= 1 && open; j++) for (let k = -1; k <= 1; k++) if (w.terrain[(y + j) * N + x + k] !== T.WATER) { open = false; break; }
          if (open) this.deep.push(i);
          else if (w.terrain[i + 1] !== T.WATER || w.terrain[i - 1] !== T.WATER || w.terrain[i + N] !== T.WATER || w.terrain[i - N] !== T.WATER) this.shore.push(i);
        }
      }
      // flood-fill the water from the map edge: whales only live in the open ocean, not inland lakes
      const sea = new Uint8Array(N * N), q = [];
      for (let k = 0; k < N; k++) for (const i of [k, (N - 1) * N + k, k * N, k * N + N - 1]) if (w.terrain[i] === T.WATER && !sea[i]) { sea[i] = 1; q.push(i); }
      while (q.length) {
        const i = q.pop(), x = i % N, y = (i / N) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const j = ny * N + nx;
          if (w.terrain[j] === T.WATER && !sea[j]) { sea[j] = 1; q.push(j); }
        }
      }
      this.ocean = this.deep.filter((i) => sea[i]);
      for (let k = 0; k < 7; k++) this.birds.push({ k: 'gull', x: 0, y: 0, z: 40, ang: rand(0, TAU), rad: rand(1.6, 3.2), spd: rand(0.5, 0.9) * (k % 2 ? 1 : -1), cx: 0, cy: 0, ncx: 0, ncy: 0, flap: rand(0, 6), timer: rand(8, 25), off: 0, init: false, dir: 1, alpha: 1 });
      for (let k = 0; k < 9; k++) this.birds.push({ k: 'song', x: 0, y: 0, z: 30, tx: 0, ty: 0, u: 0, dur: 1, perched: true, timer: rand(1, 8), flap: 0, off: 0, init: false, dir: 1, alpha: 1, hue: k % 3 });
    }

    // random tile from a list that is currently on screen (so ambient life gets seen)
    visibleFrom(list) {
      const r = this.r, N = r.town.world.n;
      for (let k = 0; k < 30 && list.length; k++) {
        const i = list[(Math.random() * list.length) | 0], x = i % N, y = (i / N) | 0;
        const sx = r.px(x + 0.5, y + 0.5), sy = r.py(x + 0.5, y + 0.5, WATER_Z);
        if (sx > 90 && sx < r.W - 90 && sy > 70 && sy < r.H - 70) return [x, y];
      }
      return null;
    }
    visibleTree() {
      const r = this.r, w = r.town.world, N = w.n;
      for (let k = 0; k < 80; k++) {
        const i = (Math.random() * N * N) | 0;
        if (w.tree[i] !== 3 || w.hgt[i]) continue;
        const x = i % N, y = (i / N) | 0, sx = r.px(x + 0.5, y + 0.5), sy = r.py(x + 0.5, y + 0.5, 0);
        if (sx > 90 && sx < r.W - 90 && sy > 90 && sy < r.H - 40) return [x, y];
      }
      return null;
    }
    onScreen(x, y, z) {
      const r = this.r, sx = r.px(x, y), sy = r.py(x, y, z);
      return sx > -40 && sx < r.W + 40 && sy > -60 && sy < r.H + 40;
    }

    // ------------------------------------------------------------------ update
    update(dt) {
      const r = this.r;
      if (!r.town) return;
      if (this.town !== r.town) this.prepare();
      const wx = r.wx, calm = 1 - Math.max(wx.storm, wx.rain * 0.6, wx.snow * 0.7);
      const day = clamp(1 - r.night * 1.7, 0, 1);
      this.updateClouds(dt);

      for (const b of this.birds) {
        b.alpha = clamp(day * calm, 0, 1);
        if (b.k === 'gull') this.updateGull(b, dt); else this.updateSong(b, dt);
      }

      // geese migrating across the island
      this.gooseT -= dt;
      if (!this.geese && this.gooseT <= 0 && day > 0.8 && calm > 0.8) this.spawnGeese();
      if (this.geese) {
        const g = this.geese, N = r.town.world.n;
        g.x += g.dx * g.speed * dt; g.y += g.dy * g.speed * dt; g.flap += dt * 7;
        if (g.x < -14 || g.y < -14 || g.x > N + 14 || g.y > N + 14) { this.geese = null; this.gooseT = rand(70, 150); }
      }

      this.updateWhale(dt, calm);

      // leaping fish
      this.fishT -= dt;
      if (this.fishT <= 0) {
        this.fishT = rand(4, 11);
        const p = this.visibleFrom(Math.random() < 0.6 ? this.shore : this.deep);
        if (p) { const a = rand(0, TAU); this.fish.push({ x: p[0] + 0.5, y: p[1] + 0.5, dx: Math.cos(a), dy: Math.sin(a), t: 0, life: rand(0.8, 1.1), big: Math.random() < 0.25 }); }
      }
      for (let i = this.fish.length - 1; i >= 0; i--) { this.fish[i].t += dt; if (this.fish[i].t > this.fish[i].life + 0.7) this.fish.splice(i, 1); }
    }

    updateGull(b, dt) {
      const r = this.r;
      if (!b.init) {
        const p = this.visibleFrom(this.shore.length ? this.shore : this.deep);
        if (!p) return;
        b.cx = b.ncx = p[0] + 0.5; b.cy = b.ncy = p[1] + 0.5; b.init = true; b.off = 0;
      }
      b.timer -= dt;
      if (b.timer <= 0) {
        b.timer = rand(12, 28);
        const boats = r.town.boats;
        if (boats.length && Math.random() < 0.5) b.follow = boats[(Math.random() * boats.length) | 0];
        else { b.follow = null; const p = this.visibleFrom(Math.random() < 0.7 ? this.shore : this.deep); if (p) { b.ncx = p[0] + 0.5; b.ncy = p[1] + 0.5; } }
      }
      if (b.follow) { if (b.follow.x === undefined || !r.town.boats.includes(b.follow)) b.follow = null; else { b.ncx = b.follow.x; b.ncy = b.follow.y; } }
      const k = Math.min(1, dt * 0.45);
      b.cx += (b.ncx - b.cx) * k; b.cy += (b.ncy - b.cy) * k;
      b.ang += b.spd * dt; b.flap += dt * (Math.sin(r.t * 0.7 + b.ang) > 0.5 ? 3 : 9); // glide, then flap
      const nx = b.cx + Math.cos(b.ang) * b.rad, ny = b.cy + Math.sin(b.ang) * b.rad * 0.8;
      const sx0 = r.px(b.x, b.y), sx1 = r.px(nx, ny);
      if (Math.abs(sx1 - sx0) > 0.05) b.dir = sx1 > sx0 ? 1 : -1;
      b.x = nx; b.y = ny; b.z = 42 + Math.sin(r.t * 0.8 + b.ang) * 6;
      if (!this.onScreen(b.x, b.y, b.z)) { b.off += dt; if (b.off > 10) b.init = false; } else b.off = 0;
    }

    updateSong(b, dt) {
      const r = this.r, w = r.town.world, N = w.n;
      if (!b.init) {
        const p = this.visibleTree();
        if (!p) return;
        b.x = b.tx = p[0] + 0.5; b.y = b.ty = p[1] + 0.5; b.z = 34; b.perched = true; b.timer = rand(1, 6); b.init = true; b.off = 0;
      }
      if (b.perched) {
        b.timer -= dt; b.flap = Math.sin(r.t * 3 + b.hue) * 0.3;
        // flit away when a villager walks close
        let spooked = false;
        for (const n of r.town.npcs) if (!n.hidden && Math.abs(n.x - b.x) + Math.abs(n.y - b.y) < 2.2) { spooked = true; break; }
        if (b.timer <= 0 || spooked) {
          for (let k = 0; k < 40; k++) {
            const i = ((b.y + rand(-9, 9)) | 0) * N + ((b.x + rand(-9, 9)) | 0);
            if (i < 0 || i >= N * N || w.tree[i] !== 3 || w.hgt[i]) continue;
            b.tx = (i % N) + 0.5; b.ty = ((i / N) | 0) + 0.5; b.sx = b.x; b.sy = b.y;
            b.dur = Math.max(0.8, Math.hypot(b.tx - b.x, b.ty - b.y) / 4.5); b.u = 0; b.perched = false; break;
          }
          b.timer = rand(3, 11);
        }
      } else {
        b.u += dt / b.dur; b.flap += dt * 38;
        const u = Math.min(1, b.u);
        b.x = b.sx + (b.tx - b.sx) * u; b.y = b.sy + (b.ty - b.sy) * u; b.z = 34 + Math.sin(Math.PI * u) * 12;
        const sdx = r.px(b.tx, b.ty) - r.px(b.sx, b.sy); if (Math.abs(sdx) > 1) b.dir = sdx > 0 ? 1 : -1;
        if (u >= 1) { b.perched = true; b.z = 34; }
      }
      if (!this.onScreen(b.x, b.y, b.z)) { b.off += dt; if (b.off > 8) b.init = false; } else b.off = 0;
    }

    spawnGeese() {
      const N = this.r.town.world.n, side = (Math.random() * 4) | 0, o = rand(N * 0.2, N * 0.8);
      const dirs = [[1, rand(-0.25, 0.25)], [-1, rand(-0.25, 0.25)], [rand(-0.25, 0.25), 1], [rand(-0.25, 0.25), -1]][side];
      const len = Math.hypot(dirs[0], dirs[1]);
      const sx = side === 0 ? -12 : side === 1 ? N + 12 : o, sy = side === 2 ? -12 : side === 3 ? N + 12 : o;
      this.geese = { x: sx, y: sy, dx: dirs[0] / len, dy: dirs[1] / len, speed: rand(3.2, 4.4), n: 5 + ((Math.random() * 5) | 0), flap: 0 };
    }

    updateWhale(dt, calm) {
      const r = this.r;
      if (!this.whale) {
        this.whaleT -= dt;
        if (this.whaleT <= 0) {
          this.whaleT = rand(15, 30);
          const p = calm > 0.6 ? this.visibleFrom(this.ocean) : null;
          if (p) {
            const w = r.town.world, N = w.n;
            const hs = [[1, 0], [0, 1], [-1, 0], [0, -1], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7]];
            for (let k = 0; k < 8; k++) {
              const h = hs[(Math.random() * 8) | 0], ex = p[0] + 0.5 + h[0] * 3.2, ey = p[1] + 0.5 + h[1] * 3.2, bx = p[0] + 0.5 - h[0] * 1.6, by = p[1] + 0.5 - h[1] * 1.6;
              if (w.terrain[(ey | 0) * N + (ex | 0)] === T.WATER && w.terrain[(by | 0) * N + (bx | 0)] === T.WATER) {
                const len = Math.hypot(h[0], h[1]);
                this.whale = { x: p[0] + 0.5, y: p[1] + 0.5, hx: h[0] / len, hy: h[1] / len, t: 0, life: 10, spouts: [] };
                this.whaleT = rand(70, 170);
                break;
              }
            }
          }
        }
        return;
      }
      const wh = this.whale; wh.t += dt;
      const move = wh.t < 7.5 ? 0.38 : 0.2;
      wh.x += wh.hx * move * dt; wh.y += wh.hy * move * dt;
      if (wh.t >= wh.life) this.whale = null;
    }

    // ------------------------------------------------------------------ draw
    draw() {
      const r = this.r;
      if (!r.town || this.town !== r.town) return;
      this.drawFish();
      this.drawWhale();
      for (const b of this.birds) if (b.init && b.alpha > 0.02) this.drawBird(b);
      if (this.geese) this.drawGeese();
    }

    bird(x, y, z, flap, dir, col, tip, span, alpha, perched) {
      const r = this.r, ctx = r.ctx, zm = r.zm * span, X = r.px(x, y), Y = r.py(x, y, z);
      ctx.globalAlpha = alpha;
      if (z > 8) { // soft shadow on the ground far below
        const sa = r.sun ? r.sun.alpha : 0.2;
        ctx.fillStyle = 'rgba(16,20,40,' + (0.5 * sa * alpha) + ')';
        ctx.beginPath(); ctx.ellipse(r.px(x, y) + 3 * zm, r.py(x, y, 0), 3.2 * zm, 1.2 * zm, 0, 0, TAU); ctx.fill();
      }
      if (perched) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(X, Y - 1.6 * zm, 2.2 * zm, 1.7 * zm, dir * -0.3, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(X + dir * 1.8 * zm, Y - 3.4 * zm, 1.1 * zm, 0, TAU); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = zm * 0.7; ctx.beginPath(); ctx.moveTo(X - dir * 1.6 * zm, Y - 1.2 * zm); ctx.lineTo(X - dir * 4 * zm, Y - 0.2 * zm); ctx.stroke();
        ctx.fillStyle = tip; ctx.beginPath(); ctx.ellipse(X + dir * 0.8 * zm, Y - 1 * zm, 1.2 * zm, 0.8 * zm, 0, 0, TAU); ctx.fill();
      } else {
        const f = Math.sin(flap), wy = -f * 4.2 * zm;
        ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = 1.5 * zm;
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.quadraticCurveTo(X - 3.4 * zm, Y + wy - 1.4 * zm, X - 6.6 * zm, Y + wy * 1.5); ctx.moveTo(X, Y); ctx.quadraticCurveTo(X + 3.4 * zm, Y + wy - 1.4 * zm, X + 6.6 * zm, Y + wy * 1.5); ctx.stroke();
        ctx.strokeStyle = tip; ctx.lineWidth = 1.1 * zm;
        ctx.beginPath(); ctx.moveTo(X - 5 * zm, Y + wy * 1.2); ctx.lineTo(X - 6.9 * zm, Y + wy * 1.55); ctx.moveTo(X + 5 * zm, Y + wy * 1.2); ctx.lineTo(X + 6.9 * zm, Y + wy * 1.55); ctx.stroke();
        ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(X, Y + 0.2 * zm, 1.9 * zm, 1.2 * zm, dir * 0.15, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(X + dir * 2.1 * zm, Y - 0.2 * zm, 0.9 * zm, 0, TAU); ctx.fill();
        ctx.lineCap = 'butt';
      }
      ctx.globalAlpha = 1;
    }

    drawBird(b) {
      if (b.k === 'gull') this.bird(b.x, b.y, b.z, b.flap, b.dir, '#f4f6f8', '#6e7681', 1.15, b.alpha, false);
      else {
        const cols = ['#7a4a2e', '#4a5568', '#a8552d'];
        this.bird(b.x, b.y, b.z, b.flap, b.dir, cols[b.hue], '#e8d9b8', 0.85, b.alpha, b.perched);
      }
    }

    drawGeese() {
      const g = this.geese, r = this.r, px = -g.dy, py = g.dx;
      for (let k = 0; k < g.n; k++) {
        const row = Math.ceil(k / 2), side = k === 0 ? 0 : k % 2 ? 1 : -1;
        const x = g.x - g.dx * row * 0.95 + px * side * row * 0.55, y = g.y - g.dy * row * 0.95 + py * side * row * 0.55;
        const sdx = r.px(g.x + g.dx, g.y + g.dy) - r.px(g.x, g.y);
        this.bird(x, y, 120 + Math.sin(g.flap * 0.4 + k) * 2, g.flap + k * 0.7, sdx >= 0 ? 1 : -1, '#4e4b46', '#f1efe9', 1.3, 0.95 * clamp(1 - r.night * 1.7, 0, 1), false);
      }
    }

    // ------------------------------------------------------------------ whale
    drawWhale() {
      const wh = this.whale; if (!wh) return;
      const r = this.r, ctx = r.ctx, zm = r.zm, t = wh.t;
      const surf = t < 1.5 ? t / 1.5 : t > 6.6 ? Math.max(0, 1 - (t - 6.6) / 1.4) : 1;       // how far it has risen
      const hump = (7 + Math.sin(t * 1.1) * 1.2) * surf;
      const P = (s, z) => [wh.x + wh.hx * s, wh.y + wh.hy * s, z];
      // expanding ripples around the body
      for (let k = 0; k < 3; k++) {
        const u = ((t * 0.5 + k / 3) % 1), a = (1 - u) * 0.5 * Math.min(1, surf * 2);
        ctx.strokeStyle = 'rgba(235,245,255,' + a + ')'; ctx.lineWidth = zm;
        ctx.beginPath(); ctx.ellipse(r.px(wh.x, wh.y), r.py(wh.x, wh.y, WATER_Z), (16 + u * 26) * zm, (7 + u * 11) * zm, 0, 0, TAU); ctx.stroke();
      }
      if (surf > 0.02) {
        // the back: a hump above the waterline along the heading, tail (s=-1.4) to head (s=+1.4)
        const top = [], bot = [];
        for (let k = 0; k <= 14; k++) {
          const s = -1.4 + (2.8 * k) / 14, prof = Math.pow(Math.sin(Math.PI * (k / 14)), 0.7);
          const p = P(s, WATER_Z + hump * prof), q = P(s, WATER_Z);
          top.push([r.px(p[0], p[1]), r.py(p[0], p[1], p[2])]); bot.push([r.px(q[0], q[1]), r.py(q[0], q[1], q[2])]);
        }
        ctx.fillStyle = '#2d4157'; ctx.beginPath(); top.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(150,185,210,0.55)'; ctx.lineWidth = 1.2 * zm; ctx.beginPath(); top.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1] + zm) : ctx.moveTo(p[0], p[1] + zm))); ctx.stroke();
        // pale belly stripe and eye near the head
        ctx.fillStyle = '#c9d6e0'; const hd = top[12]; ctx.beginPath(); ctx.arc(hd[0], hd[1] + 3.4 * zm, 0.8 * zm, 0, TAU); ctx.fill();
        // dorsal fin
        const f = P(0.35, WATER_Z + hump * 0.9), f2 = P(0.0, WATER_Z + hump * 0.95), fx = r.px(f[0], f[1]), fy = r.py(f[0], f[1], f[2]);
        ctx.fillStyle = '#243649'; ctx.beginPath(); ctx.moveTo(r.px(f2[0], f2[1]), r.py(f2[0], f2[1], f2[2])); ctx.lineTo(fx, fy - 5 * zm * surf); ctx.lineTo(fx + 1.5 * zm, fy); ctx.closePath(); ctx.fill();
        // spout from the blowhole
        const spoutPhase = (t > 1.6 && t < 3.0) || (t > 4.4 && t < 5.4);
        if (spoutPhase) {
          const bl = P(0.85, WATER_Z + hump * 0.8), bx = r.px(bl[0], bl[1]), by = r.py(bl[0], bl[1], bl[2]), u = ((t - 1.6) % 1.4) / 1.4;
          ctx.strokeStyle = 'rgba(240,248,255,0.8)'; ctx.lineWidth = 1.3 * zm; ctx.beginPath();
          for (let k = -5; k <= 5; k++) {
            const sp = k / 5, h = (22 + 8 * (1 - Math.abs(sp))) * Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.05));
            ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + sp * 5 * zm, by - h * zm * 1.1, bx + sp * 11 * zm, by - Math.max(0, h - 10) * zm);
          }
          ctx.stroke();
          ctx.fillStyle = 'rgba(240,248,255,0.7)'; for (let k = 0; k < 8; k++) { const a = k * 1.7 + t * 3; ctx.beginPath(); ctx.arc(bx + Math.cos(a) * 8 * zm * u, by - (18 + Math.sin(a) * 6) * zm * (1 - u * 0.5), 0.9 * zm, 0, TAU); ctx.fill(); }
        }
      }
      // tail flukes lift as it dives
      if (t > 6.0 && t < 8.6) {
        const k = Math.sin(Math.PI * clamp((t - 6.0) / 2.6, 0, 1)), tp = P(-1.5, WATER_Z), X = r.px(tp[0], tp[1]), Y = r.py(tp[0], tp[1], WATER_Z);
        ctx.fillStyle = '#2d4157';
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - 2 * zm, Y - 10 * zm * k); ctx.lineTo(X - 9 * zm, Y - 15 * zm * k); ctx.quadraticCurveTo(X - 4 * zm, Y - 11 * zm * k, X, Y - 12 * zm * k);
        ctx.quadraticCurveTo(X + 4 * zm, Y - 11 * zm * k, X + 9 * zm, Y - 15 * zm * k); ctx.lineTo(X + 2 * zm, Y - 10 * zm * k); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(235,245,255,' + 0.6 * k + ')'; ctx.lineWidth = zm; ctx.beginPath(); ctx.ellipse(X, Y, (8 + 6 * k) * zm, 3 * zm, 0, 0, TAU); ctx.stroke();
      }
    }

    // ------------------------------------------------------------------ jumping fish
    drawFish() {
      const r = this.r, ctx = r.ctx, zm = r.zm;
      for (const f of this.fish) {
        const u = f.t / f.life;
        const ring = (x, y, k) => {
          if (k < 0 || k > 1) return;
          ctx.strokeStyle = 'rgba(235,245,255,' + 0.6 * (1 - k) + ')'; ctx.lineWidth = zm * 0.9;
          ctx.beginPath(); ctx.ellipse(r.px(x, y), r.py(x, y, WATER_Z), (2 + k * 9) * zm, (0.9 + k * 4) * zm, 0, 0, TAU); ctx.stroke();
        };
        const x0 = f.x, y0 = f.y, x1 = f.x + f.dx * 0.8, y1 = f.y + f.dy * 0.8;
        ring(x0, y0, f.t / 0.7);                       // splash where it leaves the water
        if (u > 1) ring(x1, y1, (f.t - f.life) / 0.7); // and where it lands
        if (u >= 0 && u <= 1) {
          const pos = (v) => { const gx = x0 + (x1 - x0) * v, gy = y0 + (y1 - y0) * v, z = WATER_Z + 15 * (f.big ? 1.3 : 1) * 4 * v * (1 - v); return [r.px(gx, gy), r.py(gx, gy, z)]; };
          const a = pos(Math.max(0, u - 0.03)), b = pos(Math.min(1, u + 0.03)), p = pos(u), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
          const s = (f.big ? 1.5 : 1) * zm;
          ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(ang);
          ctx.fillStyle = '#9cc4de'; ctx.beginPath(); ctx.ellipse(0, 0, 5 * s, 2.3 * s, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#e7f2f8'; ctx.beginPath(); ctx.ellipse(0.4 * s, 1 * s, 3.8 * s, 1.1 * s, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#5e8fb0'; ctx.beginPath(); ctx.moveTo(-4.2 * s, 0); ctx.lineTo(-8 * s, -2.6 * s); ctx.lineTo(-8 * s, 2.6 * s); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#10243a'; ctx.beginPath(); ctx.arc(3 * s, -0.5 * s, 0.5 * s, 0, TAU); ctx.fill();
          ctx.restore();
          // drops flicked off the body
          ctx.fillStyle = 'rgba(240,248,255,0.85)';
          for (let k = 1; k <= 4; k++) { const q = pos(Math.max(0, u - k * 0.05)); ctx.beginPath(); ctx.arc(q[0] + Math.sin(k * 5 + f.x) * 3 * zm, q[1] + k * 1.6 * zm, 0.8 * zm, 0, TAU); ctx.fill(); }
        }
      }
    }
  }

  TF.Ambient = Ambient;
})();
