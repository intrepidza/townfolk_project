(function () {
  const TF = (globalThis.TF = globalThis.TF || {});
  const CFG = TF.CFG, T = TF.T, BDEF = TF.BDEF;

  // where each building likes to be (distance from town centre) and how strongly
  const SITE_PREF = {
    hut: { d: 4, wd: 1, cluster: true }, house: { d: 7, wd: 1 }, farm: { d: 11, wd: 0.7 },
    woodcutter: { d: 12, wd: 0.3, near: 'tree' }, quarry: { d: 13, wd: 0.3, near: 'rock' },
    well: { d: 4.5, wd: 1.2 }, market: { d: 5, wd: 1.2 }, tavern: { d: 6, wd: 1.2 },
    windmill: { d: 15, wd: 0.6 }, townhall: { d: 6.5, wd: 1.4 }, fishery: { d: 13, wd: 0.15, near: 'water' },
    workshop: { d: 7, wd: 1 }, police: { d: 5.5, wd: 1.2 }, clinic: { d: 6, wd: 1.2 }, dairy: { d: 13, wd: 0.5 },
    hunter: { d: 12, wd: 0.3, near: 'tree' }, butchery: { d: 8.5, wd: 0.9 }, boatyard: { d: 14, wd: 0.12, near: 'water' },
  };

  class Town {
    constructor(seed, clock) {
      this.seed = seed >>> 0;
      this.clock = clock;
      this.world = new TF.World(this.seed);
      this.rng = TF.makeRng(this.seed ^ 0x51ed270b);
      this.buildings = [];
      this.npcs = [];
      this.lamps = [];
      this.claims = new Map();
      this.fx = [];
      this.logs = [];
      this.stock = Object.assign({ wood: 0, stone: 0, food: 0, milk: 0 }, CFG.START_STOCK);
      this.stage = 0; this.time = 0; this.planT = 1; this.immT = 25;
      this.lastMeal = -1; this.hungryAt = -999;
      this.stats = { stuck: 0, arrived: 0, built: 0 };
      this.nextNpcId = 0;
      // weather is simulated (not just drawn) so villagers can react to it
      this.weather = { type: 'clear', rain: 0, snow: 0, fog: 0, storm: 0, cloud: 0.1, wind: 0.25, label: '' };
      this.forceWeather = null;   // debug: 'rain' | 'storm' | 'fog' | 'snow' | 'blizzard'
      this.precipOff = false;     // debug: suppress all rain/snow
      this.shelterOn = false;
      // lightning & fire
      this.animals = []; this.carcasses = []; this.arrows = []; this.nextAnimalId = 0; this.wildT = 20; this.threatT = 0;
      this.fishBoats = []; this.nextFishBoatId = 0;
      this.sickRng = TF.makeRng(this.seed ^ 0x51c4);   // its own stream, so illness doesn't reshuffle every other chance event of a seed
      this.vitalT = 0; this.unheated = false; this.sickUrgent = false; this.sickCount = 0;
      this.boats = []; this.dock = null; this.incoming = 0; this.nextBoatId = 0;
      this.fires = []; this.treeFires = new Map(); this.strikes = [];
      this.strikeT = 8; this.fireT = 0; this.fireAlert = false; this.fireWake = new Set();
      this.shed = null; this.fire = { x: 0, y: 0 };
    }

    // ------------------------------------------------------------------ setup
    init() {
      const N = this.world.n, w = this.world;
      const x0 = N / 2 - 1, y0 = N / 2 - 1;
      const b = this.placeBuilding('shed', x0, y0, x0 + 1, y0 + 2, 'y', null, true);
      this.shed = b;
      // little plaza in front of the shed with a campfire
      for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) {
        const x = b.doorX + i, y = b.doorY + j;
        if (w.inb(x, y) && w.terrain[w.idx(x, y)] === T.GRASS && w.occ[w.idx(x, y)] < 0) w.terrain[w.idx(x, y)] = T.PLAZA;
      }
      this.fire = { x: b.doorX + 1, y: b.doorY + 2 };
      const fi = w.idx(this.fire.x, this.fire.y);
      w.block[fi] = 1; w.tree[fi] = 0; w.rock[fi] = 0;
      for (let k = 0; k < CFG.START_VILLAGERS; k++) this.addNpc(b.doorX + 0.5, b.doorY + 1.5);
      this.initAnimals();
      this.log('A few settlers have arrived in the valley.');
    }

    // ------------------------------------------------------------------ wildlife
    initAnimals() {
      if (!CFG.ANIMALS) return;
      for (let k = 0; k < CFG.DEER; k++) this.spawnAnimal('deer');
      for (let k = 0; k < CFG.BOAR; k++) this.spawnAnimal('boar');
    }

    spawnAnimal(kind) {
      const w = this.world, N = w.n, r = this.rng, minD = kind === 'deer' ? 10 : kind === 'boar' ? 14 : 18;
      for (let k = 0; k < 60; k++) {
        const x = r.range(3, N - 3), y = r.range(3, N - 3);
        if (!w.passable(Math.floor(x), Math.floor(y))) continue;
        if (Math.hypot(x - this.fire.x, y - this.fire.y) < minD) continue;
        if (kind !== 'deer') { // predators like cover
          let trees = 0;
          for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (w.inb(Math.floor(x) + i, Math.floor(y) + j) && w.tree[(Math.floor(y) + j) * N + Math.floor(x) + i] >= 2) trees++;
          if (trees < 2 && k < 40) continue;
        }
        const a = new TF.Animal(this, this.nextAnimalId++, kind, x, y);
        this.animals.push(a);
        return a;
      }
      return null;
    }

    // nearest villager out in the open, for animals to react to
    nearestNpc(x, y, maxD) {
      let best = null, bd = maxD;
      for (const n of this.npcs) {
        if (n.hidden) continue;
        const d = Math.hypot(n.x - x, n.y - y);
        if (d < bd) { bd = d; best = n; }
      }
      return best ? { n: best, d: bd } : null;
    }

    updateWildlife(dt) {
      if (!CFG.ANIMALS) return;
      for (const a of this.animals) a.update(dt);
      for (let i = this.arrows.length - 1; i >= 0; i--) { this.arrows[i].age += dt; if (this.arrows[i].age > 0.3) this.arrows.splice(i, 1); }
      for (let i = this.carcasses.length - 1; i >= 0; i--) {
        const c = this.carcasses[i]; c.age += dt;
        if (c.gone || c.age > (c.meat > 0 ? 220 : 30)) this.carcasses.splice(i, 1);
      }
      // who is currently in danger?
      this.threatT -= dt;
      if (this.threatT <= 0) {
        this.threatT = 0.25;
        const prev = new Map();
        for (const n of this.npcs) { prev.set(n, n.threat); n.threat = null; }
        for (const a of this.animals) {
          if (a.kind === 'deer' || a.dead) continue;
          const r = a.kind === 'lion' ? 9 : 6;
          for (const n of this.npcs) {
            // someone hiding in a building must keep their fear, or they would pop straight back out and run in again
            if ((n.hidden && n.insideKind !== 'shelter') || n.threat) continue;
            const d = Math.hypot(n.x - a.x, n.y - a.y);
            if (a.state !== 'chase' && d > 6 && (n.braveUntil || 0) > this.time) continue;   // they've waited it out and carry on unless it comes for them
            // people notice predators before being targeted, and don't come back out until it has moved well away
            if (d < (prev.get(n) === a ? r + 2.5 : r)) n.threat = a;
          }
        }
        // hiding from a predator that isn't actually after anyone gets old: after a while people get on with their day
        for (const n of this.npcs) {
          if (n.threat && n.threat.state !== 'chase') { n.fearT = (n.fearT || 0) + 0.25; if (n.fearT > 45) { n.braveUntil = this.time + 90; n.fearT = 0; n.threat = null; } }
          else if (!n.threat) n.fearT = 0;
        }
        // hunters and the constable go out to drive off any predator that is frightening the villagers
        this.menace = this.animals.filter((a) => a.kind !== 'deer' && !a.dead && this.npcs.some((n) => n.threat === a && n.role !== 'hunter' && n.role !== 'police'));
        if (this.menace.length) {
          for (const d of this.npcs) {
            if ((d.role !== 'hunter' && d.role !== 'police') || d.jailUntil > this.time || d.wanted || d.sick || d.hp <= 2) continue;
            let best = null, bd = 34;
            for (const a of this.menace) { const dd = Math.hypot(a.x - d.x, a.y - d.y); if (dd < bd) { bd = dd; best = a; } }
            if (best) d.threat = best;
          }
        }
      }
      // wildlife slowly repopulates away from the town
      this.wildT -= dt;
      if (this.wildT <= 0) {
        this.wildT = 60;
        const cnt = (k) => this.animals.filter((a) => a.kind === k).length;
        if (cnt('deer') < CFG.DEER) this.spawnAnimal('deer');
        if (cnt('boar') < CFG.BOAR && this.rng.chance(0.4)) this.spawnAnimal('boar');
        if (cnt('lion') < CFG.LION && this.clock.dayIndex >= CFG.PREDATOR_DAY && this.rng.chance(0.6)) this.spawnAnimal('lion');
      }
    }

    // inside the village or near the fire, predators keep their distance
    safeAt(x, y) {
      if (Math.hypot(x - this.fire.x, y - this.fire.y) < 4.5) return true;
      for (const b of this.buildings) {
        if (b.state !== 'done' && b.state !== 'site') continue;
        if (x > b.x - 2.5 && x < b.x + b.w + 2.5 && y > b.y - 2.5 && y < b.y + b.h + 2.5) return true;
      }
      return false;
    }

    isAlone(n) {
      for (const o of this.npcs) if (o !== n && !o.hidden && Math.abs(o.x - n.x) < 4.5 && Math.abs(o.y - n.y) < 4.5) return false;
      return true;
    }

    hurtNpc(n, dmg, a) {
      n.hp -= dmg;
      this.fx.push({ x: n.x, y: n.y, type: 'hurt', n: dmg, age: 0 });
      if (n.hp > 0) return;
      if (CFG.DEATH_ANIMAL) this.killNpc(n, 'animal', n.name + ' was killed by a ' + a.sp.label + '.');
      else n.hp = 1;
    }

    // a hunter looses an arrow
    shoot(n, a) {
      if (!a || a.dead) return;
      this.arrows.push({ x0: n.x, y0: n.y, x1: a.x, y1: a.y, age: 0 });
      const d = Math.hypot(n.x - a.x, n.y - a.y);
      if (this.rng.next() > (d > 4.2 ? 0.62 : 0.78)) return;
      a.hp -= 1; a.lastHit = { x: n.x, y: n.y };
      if (a.hp <= 0) return this.killAnimal(a, n);
      if (a.kind === 'deer') { a.state = 'flee'; a.timer = 4; a.fleeFrom = { x: n.x, y: n.y }; }
      else { a.state = 'chase'; a.target = n; a.timer = 10; }   // a wounded boar or lion goes for the shooter
    }

    killAnimal(a, by) {
      a.dead = true;
      const k = this.animals.indexOf(a);
      if (k >= 0) this.animals.splice(k, 1);
      this.carcasses.push({ x: a.x, y: a.y, kind: a.kind, meat: a.sp.meat, age: 0, claimed: null, gone: false, face: a.face });
      if (a.kind !== 'deer' && by) this.log(by.name + ' killed a ' + a.sp.label + '.');
      for (const n of this.npcs) if (n.threat === a) n.threat = null;
    }

    findPrey(b, npc) {
      let best = null, bd = 26;
      for (const a of this.animals) {
        if (a.kind !== 'deer' || a.dead) continue;
        if (a.hunter !== null && a.hunter !== npc.id && this.npcs.some((n) => n.id === a.hunter)) continue;
        const d = Math.hypot(a.x - b.doorX, a.y - b.doorY);
        if (d < bd) { bd = d; best = a; }
      }
      return best;
    }

    findCarcass(npc) {
      let best = null, bd = 30;
      for (const c of this.carcasses) {
        if (c.gone || c.meat <= 0) continue;
        if (c.claimed !== null && c.claimed !== npc.id && this.npcs.some((n) => n.id === c.claimed)) continue;
        const d = Math.hypot(c.x - npc.x, c.y - npc.y);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    }

    // ------------------------------------------------------------------ boatyard & fishing boats
    // the shore tile where a boatyard's boats tie up, and the water tile they float on
    findPier(dx, dy, rect) {
      const w = this.world, N = w.n, dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      let best = null, bd = 1e9;
      for (let y = dy - 3; y <= dy + 3; y++) {
        for (let x = dx - 3; x <= dx + 3; x++) {
          if (!w.inb(x, y)) continue;
          const i = y * N + x;
          if (w.terrain[i] === T.WATER || !w.passable(x, y) || w.occ[i] >= 0) continue;
          if (rect && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h) continue;
          if (this.dock && this.dock.x === x && this.dock.y === y) continue;
          for (const d of dirs) {
            const wx = x + d[0], wy = y + d[1];
            if (!w.inb(wx, wy) || w.terrain[wy * N + wx] !== T.WATER) continue;
            const mx = wx + d[0], my = wy + d[1];
            const out = w.inb(mx, my) && w.terrain[my * N + mx] === T.WATER ? [mx, my] : [wx, wy];
            const dd = Math.abs(x - dx) + Math.abs(y - dy);
            if (dd < bd) { bd = dd; best = { x, y, wx, wy, dx: d[0], dy: d[1], mx: out[0], my: out[1] }; }
            break;
          }
        }
      }
      return best;
    }

    // open-water tiles (a 3x3 patch of water, off the shore) actually reachable by boat from a mooring
    openWaterSpots(mx, my) {
      const w = this.world, N = w.n, seen = new Set([my * N + mx]), out = [], q = [[mx, my]];
      while (q.length) {
        const [x, y] = q.pop();
        if (Math.hypot(x - mx, y - my) >= 3.5) {
          let open = true;
          for (let j = -1; j <= 1 && open; j++) for (let i = -1; i <= 1; i++) if (!w.inb(x + i, y + j) || w.terrain[(y + j) * N + x + i] !== T.WATER) { open = false; break; }
          if (open) out.push([x, y]);
        }
        for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + d[0], ny = y + d[1], k = ny * N + nx;
          if (!w.inb(nx, ny) || seen.has(k) || w.terrain[k] !== T.WATER || Math.hypot(nx - mx, ny - my) > 12) continue;
          seen.add(k); q.push([nx, ny]);
        }
      }
      return out;
    }
    openWater(mx, my) { return this.openWaterSpots(mx, my).length; }

    desiredBoats() {
      let fishers = 0;
      for (const b of this.buildings) if (b.type === 'fishery' && b.state === 'done') fishers += b.workers.length;
      return Math.min(6, fishers);
    }

    launchBoat(yard) {
      if (!yard.pier) return;
      const p = yard.pier;
      this.fishBoats.push({
        id: this.nextFishBoatId++, yard: yard.id, pier: p, state: 'moored', owner: null, crew: null, recall: false,
        x: p.mx + 0.5, y: p.my + 0.5, ha: Math.atan2(p.dy, p.dx) + Math.PI / 2, path: null, pi: 0, speed: 2.0,
        small: true, pass: 0, unloaded: 0, timer: 0, catch: 0, id2: 0,
      });
      this.log('A new fishing boat was launched.');
    }

    freeFishBoat() { return this.fishBoats.find((b) => b.state === 'moored' && b.owner === null && !(b.cooldown > this.time)) || null; }

    waterCost() {
      const w = this.world, N = w.n;
      return (x, y) => (x >= 0 && y >= 0 && x < N && y < N && w.terrain[y * N + x] === T.WATER ? 1 : Infinity);
    }

    // somewhere out on the water, clear of the shore, for the boat to fish
    boardBoat(fb, n) {
      if (fb.owner !== n.id || fb.state !== 'moored') { n.state = 'idle'; return; }
      const w = this.world, N = w.n, cost = this.waterCost(), p = fb.pier, r = this.rng;
      const spots = this.openWaterSpots(p.mx, p.my).filter((g) => !this.fishBoats.some((o) => o !== fb && o.goal && Math.hypot(o.goal[0] - g[0], o.goal[1] - g[1]) < 2.5));
      let path = null;
      for (let k = 0; k < 6 && spots.length && !path; k++) {
        const g = spots[r.int(0, spots.length - 1)];
        path = TF.findPath(w, p.mx, p.my, g[0], g[1], { cost, hmin: 1, maxNodes: 6000, includeStart: true });
        if (path) fb.goal = g;
      }
      if (!path) { fb.owner = null; fb.cooldown = this.time + 20; n.state = 'idle'; return; }
      n.hidden = true; n.boat = fb; n.state = 'sail'; n.inside = -1;
      fb.crew = n.id; fb.path = path; fb.pi = 0; fb.state = 'out'; fb.catch = 0; fb.recall = false;
    }

    sailHome(fb) {
      const p = fb.pier, w = this.world;
      const path = TF.findPath(w, Math.floor(fb.x), Math.floor(fb.y), p.mx, p.my, { cost: this.waterCost(), hmin: 1, maxNodes: 6000, includeStart: true });
      fb.path = path || [[p.mx, p.my]]; fb.pi = 0; fb.state = 'back'; fb.goal = null;
    }

    updateFishBoats(dt) {
      for (const fb of this.fishBoats) {
        if (fb.state === 'moored') continue;
        let crew = null;
        if (fb.crew !== null) { crew = this.npcs.find((n) => n.id === fb.crew) || null; if (!crew) { fb.crew = null; fb.recall = true; } }
        if (fb.state === 'fishing') {
          fb.timer -= dt;
          if (fb.recall || fb.timer <= 0) { fb.catch = fb.recall ? 0 : (this.rng.next() < 0.9 ? 4 : 0); this.sailHome(fb); }
          continue;
        }
        if (fb.state === 'out' && fb.recall) { this.sailHome(fb); continue; }
        const p = fb.path && fb.path[fb.pi];
        if (!p) {
          if (fb.state === 'out') { fb.state = 'fishing'; fb.timer = this.rng.range(8, 11); }
          else this.dockFishBoat(fb, crew);
          continue;
        }
        const tx = p[0] + 0.5, ty = p[1] + 0.5, dx = tx - fb.x, dy = ty - fb.y, d = Math.hypot(dx, dy), step = fb.speed * dt;
        if (d > 0.01) { let da = Math.atan2(dy, dx) - fb.ha; da = Math.atan2(Math.sin(da), Math.cos(da)); fb.ha += da * Math.min(1, dt * 4); }
        if (d <= step) { fb.x = tx; fb.y = ty; fb.pi++; } else { fb.x += (dx / d) * step; fb.y += (dy / d) * step; }
      }
    }

    dockFishBoat(fb, crew) {
      const p = fb.pier;
      fb.x = p.mx + 0.5; fb.y = p.my + 0.5; fb.state = 'moored'; fb.owner = null; fb.recall = false; fb.goal = null; fb.path = null;
      fb.ha = Math.atan2(p.dy, p.dx) + Math.PI / 2;
      if (crew) {
        crew.hidden = false; crew.boat = null; crew.x = p.x + 0.5; crew.y = p.y + 0.5; crew.state = 'idle';
        if (fb.catch > 0) crew.carry = { type: 'food', n: fb.catch, icon: 'fish' };
      }
      fb.crew = null; fb.catch = 0;
    }

    addNpc(x, y) {
      const n = new TF.NPC(this, this.nextNpcId++, x, y);
      this.npcs.push(n);
      return n;
    }

    log(msg) {
      this.logs.push({ msg, ts: Date.now() });
      if (this.logs.length > 30) this.logs.shift();
    }

    get cx() { return this.world.n / 2; }
    get cy() { return this.world.n / 2; }

    // ------------------------------------------------------------------ main step
    update(dt) {
      this.time += dt;
      this.clock.update(dt);
      this.world.frost = this.clock.season === 3;
      this.world.tickTrees(dt);
      this.updateWeather(dt);
      this.updateFires(dt);
      this.updateBoats(dt);
      this.updateFishBoats(dt);
      this.updateWildlife(dt);
      this.meals();
      this.updateVitals(dt);
      this.planT -= dt;
      if (this.planT <= 0) {
        this.planT = 2;
        this.updateStage(); this.assignHomes(); this.assignJobs(); this.relocateFarms(); this.plan();
      }
      this.immT -= dt;
      if (this.immT <= 0) {
        this.immT = this.rng.range(CFG.IMMIGRATE_MIN, CFG.IMMIGRATE_MAX) / (1 + this.stage * 0.12);
        this.tryImmigrate();
      }
      for (let i = 0; i < this.npcs.length; i++) this.npcs[i].update(dt);
      if (this.fx.length > 60) this.fx.splice(0, this.fx.length - 60);
    }

    // Each day rolls a weather type from the seed; it builds up and fades through the day.
    updateWeather(dt) {
      const c = this.clock, day = c.dayIndex, h = c.hour, seed = this.seed;
      const r = TF.hash2(day, 7, seed), r2 = TF.hash2(day, 11, seed), r3 = TF.hash2(day, 19, seed);
      let type, amt;
      if (this.forceWeather) { type = this.forceWeather; amt = 1; }
      else {
        if (c.season === 3) type = r < 0.3 ? 'snow' : r < 0.38 ? 'blizzard' : r < 0.5 ? 'fog' : 'clear';
        else type = r < 0.14 ? 'rain' : r < 0.22 ? 'storm' : r < 0.36 ? 'fog' : 'clear';
        if (type === 'clear') amt = 0;
        else if (type === 'fog') amt = h > 3.5 && h < 11 ? Math.sin((Math.PI * (h - 3.5)) / 7.5) : 0;
        else {
          const start = 6 + r2 * 6, len = 4 + r3 * 4;
          amt = h > start && h < start + len ? Math.min(1, Math.sin((Math.PI * (h - start)) / len) * 1.8) : 0;
        }
      }
      const precip = !this.precipOff;
      const tgt = {
        rain: precip ? (type === 'rain' ? amt : type === 'storm' ? Math.min(1, amt * 1.2) : 0) : 0,
        storm: precip && type === 'storm' ? amt : 0,
        snow: precip && (type === 'snow' || type === 'blizzard') ? amt : 0,
        fog: type === 'fog' ? amt * 0.9 : type === 'blizzard' && precip ? amt * 0.5 : 0,
      };
      const base = this.forceWeather ? 0 : r3 * 0.35;
      tgt.cloud = Math.max(base, tgt.rain, tgt.storm, tgt.snow * 0.9, tgt.fog * 0.5);
      tgt.wind = Math.min(1, 0.22 + 0.15 * Math.sin(this.time * 0.02) + tgt.storm * 0.6 + (precip && type === 'blizzard' ? amt * 0.6 : 0) + tgt.rain * 0.1);
      const w = this.weather, k = Math.min(1, dt * 0.4);
      for (const key in tgt) w[key] += (tgt[key] - w[key]) * k;
      w.type = type;
      w.label = w.storm > 0.3 ? 'Thunderstorm' : w.snow > 0.6 && w.wind > 0.6 ? 'Blizzard' : w.snow > 0.2 ? 'Snow' : w.rain > 0.2 ? 'Rain' : w.fog > 0.25 ? 'Fog' : '';
      // villagers run for cover in a storm or blizzard
      const severity = Math.max(w.storm, w.snow > 0.6 && w.wind > 0.6 ? w.snow : 0);
      if (severity > 0.55) this.shelterOn = true; else if (severity < 0.3) this.shelterOn = false;
      // lightning during thunderstorms
      if (!this.precipOff && w.storm > 0.4) {
        this.strikeT -= dt;
        if (this.strikeT <= 0) { this.strike(false); this.strikeT = this.rng.range(7, 18) / w.storm; }
      }
    }

    // ------------------------------------------------------------------ lightning & fire
    // Lightning hits a building, a tree or open ground; buildings and trees may catch fire.
    strike(forceBuilding) {
      const w = this.world, N = w.n, r = this.rng;
      const cands = this.buildings.filter((b) => (b.state === 'done' || b.state === 'site') && !b.def.field && b.type !== 'well' && b.type !== 'shed');
      let hit = 'ground', x = 0, y = 0, b = null, ti = -1;
      const roll = forceBuilding ? 0 : r.next();
      if (roll < 0.5 && cands.length) { b = r.pick(cands); hit = 'building'; x = b.x + b.w / 2; y = b.y + b.h / 2; }
      else if (roll < 0.8) {
        for (let k = 0; k < 40; k++) { const i = Math.floor(r.next() * N * N); if (w.tree[i] >= 2) { ti = i; break; } }
        if (ti >= 0) { hit = 'tree'; x = (ti % N) + 0.5; y = ((ti / N) | 0) + 0.5; }
      }
      if (hit === 'ground') {
        for (let k = 0; k < 60; k++) {
          const px = r.int(2, N - 3), py = r.int(2, N - 3);
          if (w.terrain[py * N + px] !== T.WATER) { x = px + 0.5; y = py + 0.5; break; }
        }
        w.scorchTile(Math.floor(y) * N + Math.floor(x));
      }
      this.strikes.push({ x, y, hit });
      if (this.strikes.length > 8) this.strikes.shift();
      if (hit === 'building') {
        this.log('Lightning struck the ' + b.def.name + '!');
        if (forceBuilding || r.next() < 0.4) this.ignite(b);
      } else if (hit === 'tree' && r.next() < 0.6) this.igniteTree(ti);
    }

    ignite(b) {
      if (b.fire || (b.state !== 'done' && b.state !== 'site') || b.type === 'shed') return;
      b.fire = { kind: 'building', b, fighters: 0 };
      b.burn = Math.max(b.burn, 0.06);
      this.fires.push(b.fire);
      this.log('Fire! The ' + b.def.name + ' is burning!');
      // the alarm wakes the nearest sleepers if it breaks out at night
      const hr = this.clock.hour;
      if (hr < 5.8 || hr >= 21.3) {
        const dist = (n) => { const hm = n.home !== null ? this.buildings[n.home] : this.shed; return Math.abs(hm.doorX - b.doorX) + Math.abs(hm.doorY - b.doorY); };
        for (const n of this.npcs.slice().sort((p, q) => dist(p) - dist(q)).slice(0, 9)) if (n.hidden) this.fireWake.add(n.id);
      }
      // everyone inside is driven out, but some don't make it (sleepers are most at risk)
      for (const n of this.npcs.slice()) {
        if (n.inside !== b.id) continue;
        const risk = (n.insideKind === 'sleep' || n.insideKind === 'sickbed' ? 2 : 1) * CFG.FIRE_TRAP_RISK;
        if (CFG.DEATH_FIRE && this.rng.next() < risk) this.killNpc(n, 'fire', n.name + ' died in the fire at the ' + b.def.name + '.');
        else n.interrupt();
      }
    }

    igniteTree(i) {
      const w = this.world;
      if (this.treeFires.has(i) || !w.tree[i]) return;
      const f = { kind: 'tree', i, t: 0, life: this.rng.range(16, 30) };
      this.treeFires.set(i, f); this.fires.push(f);
      this.claims.delete(i);
    }

    extinguish(b) {
      const k = this.fires.indexOf(b.fire);
      if (k >= 0) this.fires.splice(k, 1);
      b.fire = null; b.burn = 0;
      this.log('The fire at the ' + b.def.name + ' was put out.');
    }

    destroy(b, msg) {
      const k = this.fires.indexOf(b.fire);
      if (k >= 0) this.fires.splice(k, 1);
      b.fire = null; b.state = 'ruin'; b.burn = 1; b.ruinT = 0;
      for (const n of this.npcs) {
        if (n.job === b.id) { n.job = null; n.role = 'laborer'; }
        if (n.home === b.id) n.home = null;
        if (n.siteId === b.id || n.inside === b.id) n.interrupt();
      }
      b.workers = []; b.residents = []; b.builders = 0;
      const w = this.world;
      for (let j = -1; j <= b.h; j++) for (let i = -1; i <= b.w; i++) if (w.inb(b.x + i, b.y + j)) w.scorchTile((b.y + j) * w.n + b.x + i);
      this.log(msg || ('The ' + b.def.name + ' burned down.'));
    }

    freeRuin(b) {
      const w = this.world;
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
        const k = (b.y + j) * w.n + b.x + i;
        w.occ[k] = -1; w.block[k] = 0;
      }
      b.state = 'gone';
    }

    // fire spreads to neighbouring trees and buildings; rain damps it
    spread(x, y, bw, bh, selfId, chance) {
      if (this.rng.next() > chance * (1 - this.weather.rain * 0.85)) return;
      const w = this.world, N = w.n, cands = [], seen = new Set();
      for (let yy = y - 2; yy < y + bh + 2; yy++) for (let xx = x - 2; xx < x + bw + 2; xx++) {
        if (!w.inb(xx, yy)) continue;
        const i = yy * N + xx;
        if (w.tree[i] > 0 && !this.treeFires.has(i)) cands.push({ tree: i });
        const o = w.occ[i];
        if (o >= 0 && o !== selfId && !seen.has(o) && xx >= x - 1 && xx <= x + bw && yy >= y - 1 && yy <= y + bh) {
          seen.add(o);
          const ob = this.buildings[o];
          if (!ob.fire && (ob.state === 'done' || ob.state === 'site') && ob.type !== 'shed' && !ob.def.field) cands.push({ b: ob });
        }
      }
      if (!cands.length) return;
      const c = this.rng.pick(cands);
      if (c.b) this.ignite(c.b); else this.igniteTree(c.tree);
    }

    updateFires(dt) {
      const w = this.weather, wor = this.world, N = wor.n;
      this.fireT += dt;
      const tick = this.fireT >= 1;
      if (tick) this.fireT -= 1;
      let alert = false;
      // headcount of who is really fighting each fire (people get interrupted, so never trust a running tally)
      for (const f of this.fires) if (f.kind === 'building') f.fighters = 0;
      for (const n of this.npcs) if (n.fight) n.fight.fighters++;
      for (let k = this.fires.length - 1; k >= 0; k--) {
        const f = this.fires[k];
        if (f.kind === 'building') {
          const b = f.b;
          b.burn += dt * (1 / 45 - 0.016 * w.rain);
          if (b.burn >= 1) { this.destroy(b); continue; }
          if (b.burn <= 0) { this.extinguish(b); continue; }
          alert = true;   // stays on while anything burns; the crew size limit is enforced when people try to join
          if (tick) this.spread(b.x, b.y, b.w, b.h, b.id, 0.08);
        } else {
          f.t += dt * (1 + w.rain * 1.5);
          if (tick) this.spread(f.i % N, (f.i / N) | 0, 1, 1, -1, 0.05);
          if (f.t >= f.life) {
            wor.removeTree(f.i); wor.scorchTile(f.i);
            this.treeFires.delete(f.i); this.fires.splice(k, 1);
          }
        }
      }
      if (tick && CFG.DEATH_FIRE && this.fires.length) {
        for (const n of this.npcs.slice()) {
          if (n.state === 'work' && n.kind === 'douse' && this.rng.next() < CFG.FIRE_FIGHT_RISK * (1 + w.storm)) this.killNpc(n, 'fire', n.name + ' died fighting the fire.');
        }
      }
      this.fireAlert = alert;
      if (!this.fires.some((q) => q.kind === 'building')) this.fireWake.clear();
      for (const b of this.buildings) if (b.state === 'ruin') { b.ruinT += dt; if (b.ruinT > 260) this.freeRuin(b); }
    }

    meals() {
      const h = this.clock.hour, d = this.clock.dayIndex;
      const meals = [7, 12.5, 19];
      for (let k = 0; k < 3; k++) {
        const id = d * 3 + k;
        if (h >= meals[k] && this.lastMeal < id) {
          this.lastMeal = id;
          this.feed();
          this.heat();
        }
      }
    }

    // everyone eats in random order; when the food runs out the last in line go hungry
    feed() {
      const order = this.npcs.slice();
      for (let i = order.length - 1; i > 0; i--) { const j = this.rng.int(0, i); const t = order[i]; order[i] = order[j]; order[j] = t; }
      let short = false;
      for (const n of order) {
        const hm = n.home !== null ? this.buildings[n.home] : null;
        if (hm && hm.milk >= 0.5) { hm.milk -= 0.5; if (n.missed > 0) n.missed--; }   // a bottle from the doorstep delivery
        else if (this.stock.food >= CFG.FOOD_PER_MEAL) { this.stock.food -= CFG.FOOD_PER_MEAL; if (n.missed > 0) n.missed--; }
        else { n.missed++; short = true; }
      }
      if (short) {
        this.stock.food = Math.max(0, this.stock.food);
        if (this.time - this.hungryAt > 120) this.log('Food has run out! People are going hungry.');
        this.hungryAt = this.time;
      }
    }

    // winter: homes burn firewood; without it they go cold
    heat() {
      if (this.clock.season !== 3) { this.unheated = false; return; }
      const need = this.npcs.length * CFG.HEAT_WOOD;
      if (this.stock.wood >= need) {
        this.stock.wood -= need;
        if (this.unheated) { this.unheated = false; this.log('Firewood restored: homes are warm again.'); }
      } else {
        this.stock.wood = 0;
        if (!this.unheated) { this.unheated = true; this.log('Out of firewood! Homes are growing cold.'); }
      }
    }

    // once per sim second: ageing, hunger and exposure
    updateVitals(dt) {
      this.vitalT += dt;
      if (this.vitalT < 1) return;
      const step = this.vitalT; this.vitalT = 0;
      const c = this.clock, h = c.hour, w = this.weather, winter = c.season === 3, night = h >= 20 || h < 6;
      if (!winter) this.unheated = false;
      const yrs = step / (CFG.DAY_SECONDS * CFG.DAYS_PER_YEAR);
      const outdoor = winter ? 0.0018 * (night ? 1.6 : 1) * (1 + w.snow * 0.8 + w.wind * 0.6) : 0;
      const dead = [];
      for (const n of this.npcs) {
        n.age += yrs;
        if (!n.threat && n.hp < 5) n.hp = Math.min(5, n.hp + 0.03 * step);
        if (CFG.DEATH_AGE && n.age >= n.lifespan) { dead.push([n, 'age', n.name + ' died of old age at ' + Math.floor(n.age) + '.']); continue; }
        if (CFG.DEATH_STARVE) {
          if (n.missed >= CFG.STARVE_MEALS) { dead.push([n, 'starve', n.name + ' starved to death.']); continue; }
          if (n.missed >= 4 && !n.warnedHunger) { n.warnedHunger = true; this.log(n.name + ' is starving!'); }
          if (n.missed < 2) n.warnedHunger = false;
        }
        if (CFG.DEATH_FREEZE) {
          let d;
          if (n.hidden) {
            const b = this.buildings[n.inside];
            const heated = b && b.type !== 'shed' && !this.unheated;   // the shed is never heated
            d = heated ? -0.012 : winter ? 0.0009 * (this.unheated ? 1.3 : 1) : -0.004;
          } else if (Math.hypot(n.x - this.fire.x, n.y - this.fire.y) < 3.2) d = -0.004;   // warming up at the campfire
          else d = winter ? outdoor : -0.003;
          n.cold = Math.max(0, Math.min(1.2, n.cold + d * step));
          if (n.cold > 0.55 && !n.warnedCold) { n.warnedCold = true; this.log(n.name + ' is freezing!'); }
          if (n.cold < 0.3) n.warnedCold = false;
          if (n.cold >= 1) dead.push([n, 'freeze', n.name + ' froze to death.']);
        }
      }
      this.updateSickness(step, dead);
      this.updateDecay(step); this.updateCrime(step);
      for (const d of dead) this.killNpc(d[0], d[1], d[2]);
    }

    // ------------------------------------------------------------------ sickness and the doctor
    // An illness worsens for a day and a half to three days, then the body fights it off. A visit from the doctor turns it round at once.
    // The healthy pull through alone; the old, starving and freezing may not.
    updateSickness(step, dead) {
      if (!CFG.SICKNESS) {
        if (this.sickCount) { for (const n of this.npcs) n.sick = 0; this.sickCount = 0; this.sickUrgent = false; }
        return;
      }
      const days = step / CFG.DAY_SECONDS, winter = this.clock.season === 3, wards = new Set();
      for (const n of this.npcs) if (n.sick && !n.treated && n.hidden) wards.add(n.inside);
      let count = 0, urgent = false;
      const room = this.npcs.length >= CFG.SICK_MIN_POP && this.sickCount < Math.max(2, this.npcs.length * 0.15);   // never so many at once that the town can't cope
      for (const n of this.npcs) {
        const frail = (n.age > 58 ? 0.35 : 0) + (n.missed >= 3 ? 0.5 : 0) + (n.cold > 0.55 ? 0.3 : 0);
        if (!n.sick) {
          if (!room || n.immuneUntil > this.time || n.boat) continue;
          let p = CFG.SICK_PER_DAY * (winter ? 2 : 1) * (1 + frail * 1.5);
          if (n.hidden && wards.has(n.inside)) p += CFG.SICK_SPREAD;
          if (this.sickRng.next() < p * days) this.fallIll(n);
        } else if (n.treated) n.sick -= 0.7 * days;
        else if (this.time < n.sickTurn) n.sick += 0.2 * (1 + frail) * (n.hidden ? 1 : 1.3) * days;
        else n.sick -= 0.3 * days;
        if (!n.sick) continue;
        if (n.sick <= 0.05) {
          n.sick = 0; n.treated = false; n.immuneUntil = this.time + CFG.DAY_SECONDS * 8;
          this.stats.recovered = (this.stats.recovered || 0) + 1;
          continue;
        }
        if (n.sick >= 1) {
          if (CFG.DEATH_SICK && !dead.some((d) => d[0] === n)) { dead.push([n, 'sick', n.name + ' died of illness.']); continue; }
          n.sick = 0.99;
        }
        count++;
        if (!n.treated && n.sick > 0.6) urgent = true;
      }
      this.sickCount = count; this.sickUrgent = urgent;
    }

    fallIll(n) {
      n.sick = 0.25; n.sickTurn = this.time + CFG.DAY_SECONDS * this.sickRng.range(1.5, 3);
      n.treated = n.role === 'doctor';   // physician, heal thyself
      this.stats.ill = (this.stats.ill || 0) + 1;
      this.log(n.name + ' has fallen ill.');
    }

    // the worst case the doctor can reach that no other doctor is already on the way to
    findPatient(doc) {
      if (!this.sickCount) return null;
      let best = null, bs = -Infinity;
      for (const n of this.npcs) {
        if (!n.sick || n.treated || !n.hidden || n === doc) continue;
        const b = this.buildings[n.inside];
        if (!b || b.state !== 'done' || b.fire) continue;
        if (this.npcs.some((d) => d !== doc && d.role === 'doctor' && d.patient === n.id)) continue;
        const sc = n.sick * 40 - Math.abs(b.doorX - doc.x) - Math.abs(b.doorY - doc.y);
        if (sc > bs) { bs = sc; best = n; }
      }
      return best;
    }

    // one visit sees to everyone laid up under that roof
    treatAt(doc, bid) {
      const b = this.buildings[bid], got = [];
      for (const n of this.npcs) if (n.sick && !n.treated && n.hidden && n.inside === bid) { n.treated = true; got.push(n); }
      if (!got.length || !b) return;
      this.stats.treated = (this.stats.treated || 0) + got.length;
      this.fx.push({ x: b.doorX + 0.5, y: b.doorY + 0.5, type: 'heal', n: got.length, age: 0 });
      this.log('Dr. ' + doc.name + ' treated ' + (got.length > 1 ? got.length + ' patients.' : got[0].name + '.'));
    }

    // ------------------------------------------------------------------ upkeep, crime and milk
    roleFor(b) {   // buildings with two kinds of job hand out whichever role is vacant
      if (!b.def.roles) return b.def.role;
      for (const r of b.def.roles) {
        if (!b.workers.some((id) => { const q = this.npcs.find((n) => n.id === id); return q && q.role === r; })) return r;
      }
      return b.def.role;
    }

    // buildings wear out, faster in bad weather; at zero they fall down
    updateDecay(step) {
      if (!CFG.DECAY) return;
      const w = this.weather, winter = this.clock.season === 3;
      const rate = (CFG.DECAY_PER_DAY / CFG.DAY_SECONDS) * (1 + w.rain * 0.7 + w.storm * 0.8 + (winter ? 0.25 : 0)) * step;
      for (const b of this.buildings) {
        if (b.state !== 'done' || b.type === 'shed' || b.def.field) continue;
        if (this.time - (b.doneAt || 0) < CFG.DAY_SECONDS * CFG.DECAY_GRACE_DAYS) continue;   // new buildings are left alone for a while
        b.cond -= rate;
        if (b.cond <= 0) this.destroy(b, 'The ' + b.def.name + ' collapsed from neglect.');
      }
    }

    findRepair(npc) {
      let best = null, bs = Infinity;
      for (const b of this.buildings) {
        if (b.state !== 'done' || b.cond >= 88 || b.fire || b.type === 'shed' || b.def.field) continue;
        if (b.fixer !== null && b.fixer !== undefined && b.fixer !== npc.id && this.npcs.some((n) => n.id === b.fixer)) continue;
        const sc = b.cond + 0.8 * (Math.abs(b.doorX - npc.x) + Math.abs(b.doorY - npc.y));
        if (sc < bs) { bs = sc; best = b; }
      }
      return best;
    }

    pickMilkHouse(npc) {
      let best = null, bd = Infinity;
      for (const b of this.buildings) {
        if (b.state !== 'done' || !b.def.beds || b.fire || !b.residents.length) continue;
        if ((b.milk || 0) >= b.residents.length * 1.5) continue;
        const d = Math.abs(b.doorX - npc.x) + Math.abs(b.doorY - npc.y);
        if (d < bd) { bd = d; best = b; }
      }
      return best;
    }

    hasWanted() { return CFG.CRIME && this.npcs.some((n) => n.wanted && !n.hidden); }
    nearestWanted(p) {
      let best = null, bd = Infinity;
      for (const n of this.npcs) { if (!n.wanted || n.hidden) continue; const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } }
      return best;
    }
    tryArrest(p) { const c = this.nearestWanted(p); if (c && Math.hypot(c.x - p.x, c.y - p.y) < 1.5) this.arrest(c, p); }

    arrest(c, cop) {
      c.wanted = false; c.crimeTonight = false; c.jailUntil = this.time + 360;   // a day and a half in the cells
      c.interrupt();
      this.stats.arrests = (this.stats.arrests || 0) + 1;
      this.log(c.name + ' was arrested by ' + cop.name + '.');
    }

    release(n) {
      n.exit(); n.jailUntil = 0; n.thefts = 0;
      const reformed = this.rng.next() < 0.65;
      n.criminal = !reformed;
      this.log(n.name + ' was released' + (reformed ? ' and has turned over a new leaf.' : '.'));
    }

    spotted(n) {
      n.wanted = true; n.crimeTonight = false;
      n.interrupt();
      this.log(n.name + ' was caught stealing!' + (this.npcs.some((p) => p.role === 'police') ? ' The constable gives chase.' : ''));
    }

    commitCrime(n) {
      const s = this.stock, took = [];
      const take = (k, a) => { if (s[k] === undefined) return; const v = Math.min(s[k], a); if (v > 0) { s[k] -= v; took.push(k); } };
      take('food', 8); take('wood', 8); take('stone', 4); take('boards', 3);
      n.thefts++; this.stats.thefts = (this.stats.thefts || 0) + 1;
      const b = this.buildings[n.crimeTarget];
      if (b && b.state === 'done' && b.type !== 'shed') b.cond = Math.max(1, b.cond - 18);   // smashed a door or two
      this.log(took.length ? 'Thieves raided the stores in the night!' : 'A break-in was reported, but nothing was taken.');
      if (n.thefts >= 4) n.wanted = true;   // has had enough of this town: slips away with the loot
    }

    leaveTown(n, msg) { this.killNpc(n, 'left', msg); }

    // once a day at dusk someone may turn to crime; thieves are seen by passers-by and by the constable
    updateCrime(step) {
      if (!CFG.CRIME) return;
      const h = this.clock.hour, day = this.clock.dayIndex;
      if (h >= 21 && this.crimeDay !== day) {
        this.crimeDay = day;
        if (this.npcs.length >= 12 && !this.npcs.some((n) => n.criminal) && this.rng.next() < 0.3) {
          const pool = this.npcs.filter((n) => n.role !== 'police' && n.role !== 'keeper' && n.jailUntil <= this.time);
          if (pool.length) { const n = this.rng.pick(pool); n.criminal = true; n.thefts = 0; n.wanted = false; }
        }
      }
      for (const n of this.npcs) {
        if (!n.criminal) continue;
        if (h >= 22.5 && n.crimeDay !== day) { n.crimeDay = day; n.crimeTonight = this.rng.next() < 0.6; }
        if (n.wanted || n.hidden || n.jailUntil > this.time) continue;
        if (!(n.state === 'work' && n.kind === 'steal')) continue;
        for (const o of this.npcs) {
          if (o === n || o.hidden || o.criminal) continue;
          const d = Math.hypot(o.x - n.x, o.y - n.y);
          if ((o.role === 'police' && d < 8) || (d < 5 && this.rng.next() < 0.35)) { this.spotted(n); break; }
        }
      }
    }

    killNpc(n, cause, text) {
      const k = this.npcs.indexOf(n);
      if (k < 0) return;
      if (n.carry) { this.stock[n.carry.type] += n.carry.n; n.carry = null; }
      if (n.boat) { n.boat.crew = null; n.boat.owner = null; n.boat.recall = true; n.boat = null; n.hidden = false; }
      n.interrupt();   // frees tree claims, building slots, firefighting, and gets them out of any building
      const j = this.buildings[n.job], hm = this.buildings[n.home];
      if (n.job !== null && j) j.workers = j.workers.filter((id) => id !== n.id);
      if (n.home !== null && hm) hm.residents = hm.residents.filter((id) => id !== n.id);
      this.npcs.splice(k, 1);
      if (cause !== 'left') {   // leaving town is not dying
        this.fx.push({ x: n.x, y: n.y, type: 'rip', n: 0, age: 0 });
        this.stats.deaths = (this.stats.deaths || 0) + 1;
        this.stats['deaths_' + cause] = (this.stats['deaths_' + cause] || 0) + 1;
      }
      this.log(text);
    }

    updateStage() {
      let s = 0;
      for (let i = 0; i < TF.STAGES.length; i++) if (this.npcs.length >= TF.STAGES[i].pop) s = i;
      if (s > this.stage) { this.stage = s; this.log('The settlement has grown into a ' + TF.STAGES[s].name + '!'); this.stageUp = Date.now(); }
      else if (s < this.stage) this.stage = s;
    }

    addStock(type, n, npc, atNpc, icon) {
      this.stock[type] += n;
      if (npc) this.fx.push({ x: npc.x, y: npc.y, type: icon || type, n, age: 0 });
    }

    farmYield() {
      const mills = this.countDone('windmill');
      const season = [1, 1.2, 1.3, 0.55][this.clock.season];
      // rain waters the crops; snow, frost and fog stunt them
      const w = this.weather;
      const wx = Math.max(0.2, 1 + w.rain * 0.25 - w.snow * 0.35 - w.fog * 0.1);
      return Math.min(1.7, 1 + 0.3 * mills) * season * wx * CFG.TRIP_BOOST;
    }

    // construction is slowed by bad weather
    buildSpeed() {
      const w = this.weather;
      return Math.max(0.3, 1 - w.rain * 0.3 - w.snow * 0.4 - w.fog * 0.1 - w.storm * 0.2);
    }

    // ------------------------------------------------------------------ queries
    countType(type) { let c = 0; for (const b of this.buildings) if (b.type === type && b.state !== 'ruin' && b.state !== 'gone') c++; return c; }
    countDone(type) { let c = 0; for (const b of this.buildings) if (b.type === type && b.state === 'done') c++; return c; }
    sites() { return this.buildings.filter((b) => b.state === 'site'); }
    beds(includeSites) { let c = 0; for (const b of this.buildings) if (b.def.beds && (b.state === 'done' || (includeSites && b.state === 'site'))) c += b.def.beds; return c; }
    unemployed() { let c = 0; for (const n of this.npcs) if (n.job === null) c++; return c; }
    openSlots() {
      let c = 0;
      for (const b of this.buildings) if (b.def.jobs && (b.state === 'done' || b.state === 'site')) c += b.def.jobs - b.workers.length;
      return c;
    }

    // the nearest working butchery (open, staffed and not on fire) that hunters can bring carcasses to
    butcheryFor(x, y) {
      let best = null, bd = Infinity;
      for (const b of this.buildings) {
        if (b.type !== 'butchery' || b.state !== 'done' || b.fire || !b.workers.length) continue;
        const d = Math.abs(b.doorX - x) + Math.abs(b.doorY - y);
        if (d < bd) { bd = d; best = b; }
      }
      return best;
    }

    depotFor(res, x, y) {
      let best = this.shed, bd = Infinity;
      for (const b of this.buildings) {
        if (b.state !== 'done' || !b.def.depots || !b.def.depots[res]) continue;
        const d = Math.abs(b.doorX - x) + Math.abs(b.doorY - y);
        if (d < bd) { bd = d; best = b; }
      }
      return best;
    }

    socialSpots() {
      const out = [{ x: this.fire.x, y: this.fire.y, b: null }];
      for (const b of this.buildings) if (b.state === 'done' && b.def.social) out.push({ x: b.doorX, y: b.doorY, b });
      return out;
    }

    pickSite(npc) {
      let best = null, bd = Infinity;
      for (const b of this.buildings) {
        if (b.state !== 'site' || b.builders >= 3) continue;
        const d = Math.abs(b.doorX - npc.x) + Math.abs(b.doorY - npc.y) + b.builders * 6;
        if (d < bd) { bd = d; best = b; }
      }
      return best;
    }

    gatherNeed() {
      const s = this.stock, pop = this.npcs.length;
      const woodWant = 50 + pop * 3, stoneWant = 25 + pop * 1.5;
      if (s.food < 12 + pop * 2.5 && this.world.ripeCount > 0) return 'berry'; // low on food: go foraging
      const rocksLeft = this.stoneAvailable();
      if (s.stone < 12 && s.wood >= 30 && rocksLeft) return 'stone';
      if (s.wood < woodWant) return 'wood';
      if (s.stone < stoneWant && rocksLeft) return 'stone';
      if (s.wood < woodWant * 2) return 'wood';
      return null;
    }
    stoneAvailable() {
      if (this._rockCheck === undefined || this.time - this._rockCheck > 30) {
        this._rockCheck = this.time;
        let any = false; const r = this.world.rock, hg = this.world.hgt;
        for (let i = 0; i < r.length; i++) if (r[i] > 0 && hg[i] === 0) { any = true; break; }
        this._rocksLeft = any;
      }
      return this._rocksLeft;
    }

    findResource(kind, ox, oy, npc) {
      const w = this.world, N = w.n, R = kind === 'wood' ? 18 : 32;
      let best = null, bd = Infinity;
      const x0 = Math.max(0, Math.floor(ox - R)), x1 = Math.min(N - 1, Math.floor(ox + R));
      const y0 = Math.max(0, Math.floor(oy - R)), y1 = Math.min(N - 1, Math.floor(oy + R));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * N + x;
        if (!(kind === 'wood' ? w.tree[i] === 3 : kind === 'stone' ? w.rock[i] > 0 : w.bush[i] === 2)) continue;
        if (w.hgt[i] > 0) continue; // hilltops are out of reach
        const c = this.claims.get(i);
        if (c !== undefined && c !== npc.id) continue;
        if (this.treeFires.has(i)) continue;
        const bad = npc.bad.get(i);
        if (bad !== undefined && bad > this.time) continue;
        const d = Math.hypot(x - ox, y - oy) + 0.6 * Math.hypot(x + 0.5 - npc.x, y + 0.5 - npc.y);
        if (d < bd) { bd = d; best = { i, x, y }; }
      }
      return best;
    }

    // a bare patch of grass near the woodcutters where the arborist can plant
    findPlantSpot(npc) {
      const w = this.world, N = w.n, r = this.rng;
      if (w.treeCount >= w.maxTrees) return null;
      const cutters = this.buildings.filter((b) => b.type === 'woodcutter' && b.state === 'done');
      for (let k = 0; k < 40; k++) {
        const o = cutters.length && r.chance(0.7) ? cutters[r.int(0, cutters.length - 1)] : this.shed;
        const x = Math.floor(o.doorX + r.range(-12, 12)), y = Math.floor(o.doorY + r.range(-12, 12));
        if (!w.buildable(x, y) || w.nearStructure(x, y)) continue;
        const i = y * N + x;
        if (this.claims.has(i)) continue;
        return { i, x, y };
      }
      return null;
    }

    // a young tree the arborist can water to speed it up
    findYoungTree(b) {
      const w = this.world, N = w.n; let best = null, bd = 16;
      for (const i of w.growing) {
        const x = i % N, y = (i / N) | 0, c = this.claims.get(i);
        if (c !== undefined || w.hgt[i]) continue;
        const d = Math.hypot(x - b.doorX, y - b.doorY);
        if (d < bd) { bd = d; best = { i, x, y }; }
      }
      return best;
    }

    // a land tile next to water where a fisher can stand, nearest to their hut
    findFishSpot(b, npc) {
      const w = this.world, N = w.n, R = 12;
      let best = null, bd = Infinity;
      const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      for (let y = Math.max(1, b.doorY - R); y <= Math.min(N - 2, b.doorY + R); y++) {
        for (let x = Math.max(1, b.doorX - R); x <= Math.min(N - 2, b.doorX + R); x++) {
          const i = y * N + x;
          if (w.terrain[i] === T.WATER || !w.passable(x, y)) continue;
          const c = this.claims.get(i);
          if (c !== undefined && c !== npc.id) continue;
          const bad = npc.bad.get(i);
          if (bad !== undefined && bad > this.time) continue;
          let wx = -1, wy = -1;
          for (const d of dirs) if (w.terrain[(y + d[1]) * N + x + d[0]] === T.WATER) { wx = x + d[0]; wy = y + d[1]; break; }
          if (wx < 0) continue;
          const dd = Math.hypot(x - b.doorX, y - b.doorY) + 0.5 * Math.hypot(x + 0.5 - npc.x, y + 0.5 - npc.y);
          if (dd < bd) { bd = dd; best = { i, x, y, wx, wy }; }
        }
      }
      return best;
    }

    // ------------------------------------------------------------------ people
    assignHomes() {
      const homeless = this.npcs.filter((n) => n.home === null);
      if (!homeless.length) return;
      for (const b of this.buildings) {
        if (b.state !== 'done' || !b.def.beds) continue;
        while (b.residents.length < b.def.beds && homeless.length) {
          let bi = 0, bd = Infinity;
          for (let k = 0; k < homeless.length; k++) {
            const d = Math.abs(homeless[k].x - b.doorX) + Math.abs(homeless[k].y - b.doorY);
            if (d < bd) { bd = d; bi = k; }
          }
          const n = homeless.splice(bi, 1)[0];
          n.home = b.id; b.residents.push(n.id);
        }
      }
    }

    assignJobs() {
      const reserve = Math.max(1, Math.ceil(this.npcs.length * 0.18));
      let free = this.npcs.filter((n) => n.job === null);
      let spare = free.length - reserve;
      if (spare <= 0) return;
      const jobsB = this.buildings.filter((b) => b.state === 'done' && b.def.jobs && b.workers.length < b.def.jobs)
        .sort((a, b) => a.def.prio - b.def.prio);
      for (const b of jobsB) {
        while (spare > 0 && b.workers.length < b.def.jobs) {
          let bi = 0, bd = Infinity;
          for (let k = 0; k < free.length; k++) {
            const d = Math.abs(free[k].x - b.doorX) + Math.abs(free[k].y - b.doorY);
            if (d < bd) { bd = d; bi = k; }
          }
          const n = free.splice(bi, 1)[0];
          n.role = this.roleFor(b); n.job = b.id; b.workers.push(n.id);
          n.interrupt();
          spare--;
        }
      }
    }

    // ------------------------------------------------------------------ arrivals by boat
    // Newcomers sail in from the open sea to a jetty on the shore nearest the town.
    seaPath(wx, wy) {
      const w = this.world, N = w.n;
      const cost = (x, y) => (x >= 0 && y >= 0 && x < N && y < N && w.terrain[y * N + x] === T.WATER ? 1 : Infinity);
      for (let k = 0; k < 14; k++) {
        const side = this.rng.int(0, 3), o = this.rng.int(2, N - 3);
        const sx = side === 0 ? 0 : side === 1 ? N - 1 : o, sy = side === 2 ? 0 : side === 3 ? N - 1 : o;
        if (cost(sx, sy) === Infinity) continue;
        const p = TF.findPath(w, sx, sy, wx, wy, { cost, hmin: 1, maxNodes: 30000, includeStart: true });
        if (p) return p;
      }
      return null;
    }

    chooseDock() {
      const w = this.world, N = w.n, sx = this.shed.doorX, sy = this.shed.doorY, cands = [];
      const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
        const i = y * N + x;
        if (w.terrain[i] === T.WATER || !w.passable(x, y) || w.occ[i] >= 0) continue;
        for (const d of dirs) {
          if (w.terrain[(y + d[1]) * N + x + d[0]] !== T.WATER) continue;
          cands.push({ x, y, wx: x + d[0], wy: y + d[1], dx: d[0], dy: d[1], dist: Math.hypot(x - sx, y - sy) });
          break;
        }
      }
      cands.sort((a, b) => a.dist - b.dist);
      for (let k = 0; k < Math.min(60, cands.length); k++) {
        const c = cands[k];
        if (!TF.findPath(w, c.x, c.y, sx, sy, { maxNodes: 8000 })) continue;
        // the boat ties up one tile further out when there is open water there
        const ox = c.wx + c.dx, oy = c.wy + c.dy;
        const out = w.inb(ox, oy) && w.terrain[oy * N + ox] === T.WATER ? [ox, oy] : [c.wx, c.wy];
        if (!this.seaPath(out[0], out[1])) continue;
        this.dock = { x: c.x, y: c.y, wx: c.wx, wy: c.wy, dx: c.dx, dy: c.dy, ox: out[0], oy: out[1] };
        // a track from the landing to the town
        const rp = this.roadPath(c.x, c.y, null);
        w.terrain[c.y * N + c.x] = T.ROAD; w.bush[c.y * N + c.x] = 0;
        if (rp) for (const p of rp) { const q = p[1] * N + p[0]; if (w.terrain[q] === T.GRASS && w.occ[q] < 0) { w.terrain[q] = T.ROAD; w.bush[q] = 0; } }
        return this.dock;
      }
      return null;
    }

    sendBoat(n) {
      if (!this.dock && !this.chooseDock()) return false;
      const d = this.dock, path = this.seaPath(d.ox, d.oy);
      if (!path) return false;
      const a = path[0], b = path[Math.min(1, path.length - 1)];
      this.boats.push({
        path, pi: 0, x: a[0] + 0.5, y: a[1] + 0.5, ha: Math.atan2(b[1] - a[1], b[0] - a[0]), speed: 2.3,
        state: 'sail', pass: n, unloaded: 0, t: 0, id: this.nextBoatId++,
      });
      this.incoming += n;
      return true;
    }

    updateBoats(dt) {
      for (let k = this.boats.length - 1; k >= 0; k--) {
        const b = this.boats[k];
        if (b.state === 'dock') {
          b.t += dt;
          if (b.unloaded < b.pass && b.t >= 0.8 + b.unloaded * 0.9) this.unload(b);
          if (b.unloaded >= b.pass && b.t > 1.5 + b.pass * 0.9 + 2.5) { b.state = 'leave'; b.path = b.path.slice().reverse(); b.pi = 0; }
          continue;
        }
        const p = b.path[b.pi];
        if (!p) { if (b.state === 'sail') { b.state = 'dock'; b.t = 0; } else this.boats.splice(k, 1); continue; }
        const tx = p[0] + 0.5, ty = p[1] + 0.5, dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy), step = b.speed * dt;
        if (d > 0.01) { let da = Math.atan2(dy, dx) - b.ha; da = Math.atan2(Math.sin(da), Math.cos(da)); b.ha += da * Math.min(1, dt * 4); }
        if (d <= step) { b.x = tx; b.y = ty; b.pi++; } else { b.x += (dx / d) * step; b.y += (dy / d) * step; }
      }
    }

    unload(b) {
      b.unloaded++; this.incoming = Math.max(0, this.incoming - 1);
      const n = this.addNpc(this.dock.x + 0.5, this.dock.y + 0.5);
      this.stats.arrived++;
      this.log(n.name + ' arrived by boat.');
      n.goTo(this.shed.doorX, this.shed.doorY, null);
    }

    tryImmigrate() {
      const pop = this.npcs.length + this.incoming;
      if (pop >= CFG.MAX_POP) return;
      const free = this.beds(false) - pop;
      if (free <= 0) return;
      if (this.stock.food < pop * 1.5 + 3) return;
      if (this.boats.length >= 2) return;
      const n = Math.min(free, this.rng.int(1, 3), CFG.MAX_POP - pop);
      if (this.sendBoat(n)) return;
      this.spawnOverland();   // no sea route to this island: they walk in instead
    }

    spawnOverland() {
      const w = this.world, N = w.n, c = N / 2;
      let spawn = null;
      for (let k = 0; k < 14 && !spawn; k++) {
        const a = this.rng.range(0, Math.PI * 2), d = this.rng.range(0.55, 0.9) * c;
        const x = Math.floor(c + Math.cos(a) * d), y = Math.floor(c + Math.sin(a) * d);
        if (!w.passable(x, y)) continue;
        const p = TF.findPath(w, x, y, this.shed.doorX, this.shed.doorY);
        if (p) spawn = [x, y];
      }
      const n = spawn ? this.addNpc(spawn[0] + 0.5, spawn[1] + 0.5) : this.addNpc(this.shed.doorX + 0.5, this.shed.doorY + 0.5);
      this.stats.arrived++;
      this.log(n.name + ' has moved to town.');
      if (spawn) n.goTo(this.shed.doorX, this.shed.doorY, null);
    }

    // ------------------------------------------------------------------ planner
    plan() {
      const pop = this.npcs.length;
      const maxSites = Math.min(4, 1 + Math.floor(this.unemployed() / 3));
      if (this.sites().length >= maxSites) return;
      const bedsAll = this.beds(true), st = this.stage, s = this.stock;
      const n = (t) => this.countType(t);
      const reserve = Math.max(1, Math.ceil(pop * 0.18));
      const freeHands = this.unemployed() - Math.max(0, this.openSlots());
      const jobOK = (t) => freeHands - BDEF[t].jobs >= reserve;
      const houseType = st >= 1 && s.stone >= BDEF.house.cost.stone && s.boards >= BDEF.house.cost.boards ? 'house' : 'hut';
      const farmsWanted = Math.ceil((pop + 3) / 9);

      const rules = [
        { type: houseType, ok: bedsAll < pop, crit: true },
        { type: 'workshop', ok: CFG.DECAY && pop >= 6 && n('workshop') < 1 && this.buildings.some((q) => q.state === 'done' && q.cond < 65) && jobOK('workshop'), crit: true },
        { type: 'farm', ok: n('farm') + 0.8 * n('fishery') < farmsWanted && s.food < 120 + pop * 5 && jobOK('farm'), crit: true },
        { type: 'woodcutter', ok: n('woodcutter') < 1 && pop >= 4 && jobOK('woodcutter'), crit: true },
        { type: 'quarry', ok: n('quarry') < 1 && pop >= 5 && jobOK('quarry') && this.stoneAvailable(), crit: true },
        { type: 'quarry', ok: n('quarry') < 1 + Math.floor(pop / 12) && pop >= 10 && jobOK('quarry') && this.stoneAvailable(), crit: true },
        { type: 'fishery', ok: pop >= 6 && n('fishery') < 1 + Math.floor(pop / 28) && s.food < 150 + pop * 6 && jobOK('fishery') },
        { type: 'carpenter', ok: st >= 1 && n('carpenter') < 1 + Math.floor(pop / 45) && jobOK('carpenter'), crit: true },
        { type: 'arborist', ok: pop >= 10 && n('woodcutter') >= 1 && n('arborist') < 1 + Math.floor(pop / 40) && jobOK('arborist') },
        { type: 'workshop', ok: CFG.DECAY && pop >= 8 && n('workshop') < 1 + Math.floor(pop / 40) && jobOK('workshop') },
        { type: 'police', ok: CFG.CRIME && st >= 1 && pop >= 14 && n('police') < 1 && jobOK('police') },
        { type: 'clinic', ok: CFG.SICKNESS && st >= 1 && pop >= 12 && n('clinic') < 1 + Math.floor(pop / 80) && jobOK('clinic'), crit: true },
        { type: 'dairy', ok: CFG.DAIRY && st >= 1 && pop >= 12 && n('dairy') < 1 + Math.floor(pop / 45) && jobOK('dairy') },
        { type: 'hunter', ok: pop >= 8 && this.animals.some((a) => a.kind === 'deer') && n('hunter') < 1 + Math.floor(pop / 35) && jobOK('hunter') },
        // once there are hunters, a butchery turns their catch into more food than they could dress in the field
        { type: 'butchery', ok: CFG.BUTCHERY !== false && st >= 1 && pop >= 12 && n('butchery') < 1 && this.buildings.some((q) => q.type === 'hunter' && q.state === 'done' && q.workers.length) && jobOK('butchery') },
        { type: 'boatyard', ok: pop >= 14 && n('fishery') >= 1 && n('boatyard') < 1 && jobOK('boatyard') },
        // civic buildings: save up for these before building yet more housing
        { type: 'well', ok: pop >= 6 && n('well') < 1 + Math.floor(pop / 40), crit: true },
        { type: 'market', ok: st >= 1 && n('market') < 1 + Math.floor(pop / 30) && jobOK('market'), crit: true },
        { type: 'tavern', ok: st >= 1 && pop >= 10 && n('tavern') < 1 + Math.floor(pop / 28) && jobOK('tavern'), crit: true },
        { type: 'windmill', ok: st >= 2 && n('farm') >= 2 && n('windmill') < 1 + Math.floor(n('farm') / 5) && jobOK('windmill'), crit: true },
        { type: 'townhall', ok: st >= 2 && pop >= 20 && n('townhall') < 1 && jobOK('townhall'), crit: true },
        { type: houseType, ok: bedsAll < pop + 2, crit: true },
        { type: 'woodcutter', ok: n('woodcutter') < 1 + Math.floor(pop / 16) && jobOK('woodcutter') },
        { type: houseType, ok: pop < CFG.MAX_POP && bedsAll < pop + 3 + Math.floor(pop / 12) },
      ];
      for (const r of rules) {
        if (!r.ok) continue;
        const def = BDEF[r.type];
        if (def.stage > st) continue;
        const afford = Object.keys(def.cost).every((k) => s[k] >= def.cost[k]);
        if (!afford) {
          // boards only come from a staffed carpenter: don't stall the whole town waiting for one that isn't there
          if (def.cost.boards && s.boards < def.cost.boards && !this.buildings.some((q) => q.type === 'carpenter' && q.state === 'done' && q.workers.length)) continue;
          const needStone = def.cost.stone && s.stone < def.cost.stone;
          if (needStone && !this.stoneAvailable()) continue;
          if (r.crit) return;
          continue;
        }
        if (this.tryPlace(r.type)) return;
      }
      this.placeLamp();
    }

    tryPlace(type) {
      const site = this.findSite(type);
      if (!site) return false;
      for (const k in BDEF[type].cost) this.stock[k] -= BDEF[type].cost[k];
      this.placeBuilding(type, site.x0, site.y0, site.doorX, site.doorY, site.side, site.path, false);
      return true;
    }

    roadPath(sx, sy, rect) {
      const w = this.world, N = w.n;
      const cost = (x, y) => {
        if (x < 0 || y < 0 || x >= N || y >= N) return Infinity;
        if (rect && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h) return Infinity;
        const i = y * N + x, t = w.terrain[i];
        if (w.block[i] || t === T.WATER || w.tree[i] >= 2 || w.rock[i] > 0 || w.hgt[i] > 0) return Infinity;
        if (t === T.ROAD || t === T.PLAZA) return 0.2;
        if (t === T.FIELD) return 1.6;
        return 1;
      };
      const goal = (x, y) => { const t = w.terrain[y * N + x]; return t === T.ROAD || t === T.PLAZA; };
      return TF.findPath(w, sx, sy, 0, 0, { diag: false, cost, goalFn: goal, hmin: 0.2, includeStart: true, maxNodes: 5000 });
    }

    findSite(type) {
      const w = this.world, def = BDEF[type], N = w.n, cx = this.cx, cy = this.cy;
      // farmland belongs on the outskirts: never inside the built-up area, and it prefers to sit just beyond it
      const farmMin = def.field ? this.farmRadius() : 0;
      const reach0 = CFG.KEEP_PATHS && !def.walkable ? this.flood(null) : null;   // what can be walked to right now
      const pref = def.field ? { d: farmMin + 2.5, wd: 0.7 } : (SITE_PREF[type] || { d: 8, wd: 1 });
      // huts are packed tightly: sometimes touching, sometimes with a gap
      const m = def.field ? 0 : type === 'hut' && this.rng.next() < CFG.HUT_TOUCH_CHANCE ? 0 : 1;
      const cands = [];
      for (let y0 = 2; y0 < N - def.h - 2; y0++) {
        for (let x0 = 2; x0 < N - def.w - 2; x0++) {
          const dist = Math.hypot(x0 + def.w / 2 - cx, y0 + def.h / 2 - cy);
          if (dist > 30 || dist < farmMin) continue;
          let ok = true;
          for (let j = 0; j < def.h && ok; j++) for (let i = 0; i < def.w; i++) if (!w.buildable(x0 + i, y0 + j)) { ok = false; break; }
          if (!ok) continue;
          for (let j = -m; j < def.h + m && ok; j++) for (let i = -m; i < def.w + m; i++) {
            const xx = x0 + i, yy = y0 + j;
            if (w.inb(xx, yy) && w.occ[yy * N + xx] >= 0) { ok = false; break; }
          }
          if (!ok) continue;
          let score = Math.abs(dist - pref.d) * pref.wd + this.rng.next() * 2;
          if (pref.cluster) { // like being near other homes
            let homes = 0;
            for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
              const xx = x0 + i, yy = y0 + j;
              if (!w.inb(xx, yy)) continue;
              const o = w.occ[yy * N + xx];
              if (o >= 0 && this.buildings[o].def.beds) homes++;
            }
            score -= Math.min(homes, 6) * 0.7;
          }
          if (pref.near === 'water') { // fishing huts must stand close to the shore
            let wet = 0;
            for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
              const xx = x0 + i, yy = y0 + j;
              if (w.inb(xx, yy) && w.terrain[yy * N + xx] === T.WATER) wet++;
            }
            if (!wet) continue;
            score -= Math.min(wet, 24) * 0.5;
          } else if (pref.near) {
            let cnt = 0;
            const arr = pref.near === 'tree' ? w.tree : w.rock, want = pref.near === 'tree' ? 3 : 1;
            for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
              const xx = x0 + i, yy = y0 + j;
              if (!w.inb(xx, yy)) continue;
              const v = arr[yy * N + xx];
              if (want === 3 ? v === 3 : v > 0) cnt++;
            }
            score -= Math.min(cnt, 22) * (pref.near === 'tree' ? 0.4 : 0.7);
          }
          cands.push({ x0, y0, score });
        }
      }
      if (!cands.length) return null;
      cands.sort((a, b) => a.score - b.score);
      let best = null;
      for (let k = 0; k < Math.min(12, cands.length); k++) {
        const c = cands[k];
        const rect = { x: c.x0, y: c.y0, w: def.w, h: def.h };
        if (reach0 && this.cutsOff(rect, reach0)) continue;   // would seal off a passage
        const doors = [
          { x: c.x0 + def.w, y: c.y0 + Math.floor(def.h / 2), side: 'x' },
          { x: c.x0 + Math.floor(def.w / 2), y: c.y0 + def.h, side: 'y' },
        ];
        for (const d of doors) {
          if (!w.inb(d.x, d.y)) continue;
          const di = d.y * N + d.x;
          if (w.terrain[di] === T.WATER || w.occ[di] >= 0 || w.block[di] || w.tree[di] >= 2 || w.rock[di] > 0 || w.hgt[di] > 0) continue;
          if (type === 'boatyard') { // needs a slipway on a shore with real open water to fish
            const pr = this.findPier(d.x, d.y, rect);
            if (!pr || this.openWater(pr.mx, pr.my) < 14) continue;
            if (!TF.findPath(w, d.x, d.y, pr.x, pr.y, { maxNodes: 5000 })) continue;   // someone must be able to walk there
          }
          const path = this.roadPath(d.x, d.y, rect);
          if (!path) continue;
          const total = c.score + path.length * 0.6;
          if (!best || total < best.total) best = { total, x0: c.x0, y0: c.y0, doorX: d.x, doorY: d.y, side: d.side, path };
        }
      }
      return best;
    }

    // how far out the settled part of town reaches (85th percentile of building distances, so a lone
    // woodcutter's lodge in the forest doesn't push the farms out with it); farms sit beyond this
    // flood-fill of everything walkable from the shed's door, optionally with a footprint treated as solid
    flood(rect) {
      const w = this.world, N = w.n, vis = new Uint8Array(N * N), q = new Int32Array(N * N);
      const sx = this.shed.doorX, sy = this.shed.doorY;
      const blocked = (x, y) => !w.passable(x, y) || (rect && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h);
      let head = 0, tail = 0;
      if (blocked(sx, sy)) return { vis, count: 0 };
      vis[sy * N + sx] = 1; q[tail++] = sy * N + sx;
      while (head < tail) {
        const i = q[head++], x = i % N, y = (i / N) | 0;
        if (x + 1 < N && !vis[i + 1] && !blocked(x + 1, y)) { vis[i + 1] = 1; q[tail++] = i + 1; }
        if (x > 0 && !vis[i - 1] && !blocked(x - 1, y)) { vis[i - 1] = 1; q[tail++] = i - 1; }
        if (y + 1 < N && !vis[i + N] && !blocked(x, y + 1)) { vis[i + N] = 1; q[tail++] = i + N; }
        if (y > 0 && !vis[i - N] && !blocked(x, y - 1)) { vis[i - N] = 1; q[tail++] = i - N; }
      }
      return { vis, count: tail };
    }

    // would a solid building on this footprint make any walkable ground unreachable that is reachable now?
    cutsOff(rect, base) {
      const N = this.world.n;
      let fp = 0;
      for (let j = 0; j < rect.h; j++) for (let i = 0; i < rect.w; i++) if (base.vis[(rect.y + j) * N + rect.x + i]) fp++;
      return this.flood(rect).count < base.count - fp;
    }

    farmRadius() {
      const ds = [];
      for (const b of this.buildings) {
        if (b.def.field || b.state === 'ruin' || b.state === 'gone' || b.type === 'shed') continue;
        ds.push(Math.hypot(b.x + b.w / 2 - this.cx, b.y + b.h / 2 - this.cy));
      }
      if (ds.length < 3) return 7;
      ds.sort((a, b) => a - b);
      return Math.max(7, Math.min(22, ds[Math.floor(ds.length * 0.85)] + 2));
    }

    // when the town has grown out to meet a farm, clear it and rebuild it further out
    relocateFarms() {
      this.farmMoveT = (this.farmMoveT || 0) - 2;
      if (this.farmMoveT > 0 || this.stock.food < 25) return;
      const R = this.farmRadius();
      for (const b of this.buildings) {
        if (!b.def.field || b.state !== 'done' || b.fire) continue;
        if (Math.hypot(b.x + b.w / 2 - this.cx, b.y + b.h / 2 - this.cy) >= R - 2) continue;
        const def = b.def;
        if (!Object.keys(def.cost).every((k) => this.stock[k] >= def.cost[k])) return;   // wait until the new one can be paid for
        const site = this.findSite(b.type);   // the old land is still occupied here, so the new spot is genuinely elsewhere
        if (!site) continue;
        this.demolish(b);
        for (const k in def.cost) this.stock[k] -= def.cost[k];
        this.placeBuilding(b.type, site.x0, site.y0, site.doorX, site.doorY, site.side, site.path, false);
        this.log('The ' + def.name.toLowerCase() + ' was cleared as the town grew; a new one is going up on the outskirts.');
        this.farmMoveT = 90;
        return;
      }
    }

    // tear a building down on purpose: its land goes back to grass and half the timber is recovered
    demolish(b) {
      const w = this.world;
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
        const k = (b.y + j) * w.n + b.x + i;
        w.occ[k] = -1; w.block[k] = 0;
        if (w.terrain[k] === T.FIELD) w.terrain[k] = T.GRASS;
      }
      for (const n of this.npcs) if (n.job === b.id) { n.job = null; n.role = 'laborer'; n.interrupt(); }
      b.workers = []; b.state = 'gone';
      if (b.def.cost.wood) this.stock.wood += Math.floor(b.def.cost.wood * 0.5);
    }

    placeBuilding(type, x, y, doorX, doorY, side, roadPath, instant) {
      const def = BDEF[type], w = this.world;
      const b = {
        id: this.buildings.length, type, def, x, y, w: def.w, h: def.h, doorX, doorY, side,
        state: instant ? 'done' : 'site', progress: instant ? def.work : 0, builders: 0,
        workers: [], residents: [], seed: this.rng.next(), t0: this.time, fire: null, burn: 0, ruinT: 0, cond: 100, milk: 0, fixer: null,
      };
      for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) {
        const k = (y + j) * w.n + x + i;
        w.occ[k] = b.id;
        if (!def.walkable) w.block[k] = 1;
        if (def.field) w.terrain[k] = T.FIELD;
      }
      this.buildings.push(b);
      if (type === 'boatyard') this.setupPier(b);
      if (roadPath) for (const p of roadPath) {
        const k = p[1] * w.n + p[0];
        if (w.terrain[k] === T.GRASS && w.occ[k] < 0) { w.terrain[k] = T.ROAD; w.bush[k] = 0; }
      }
      return b;
    }

    // a boatyard's pier: reserve the shore tile and link it to the town by track
    setupPier(b) {
      b.pier = this.findPier(b.doorX, b.doorY);
      if (!b.pier) return;
      const w = this.world, N = w.n, p = b.pier;
      w.terrain[p.y * N + p.x] = T.ROAD; w.bush[p.y * N + p.x] = 0;
      const rp = this.roadPath(p.x, p.y, { x: b.x, y: b.y, w: b.w, h: b.h });
      if (rp) for (const q of rp) { const i = q[1] * N + q[0]; if (w.terrain[i] === T.GRASS && w.occ[i] < 0) { w.terrain[i] = T.ROAD; w.bush[i] = 0; } }
    }

    finishBuilding(b) {
      b.state = 'done'; b.progress = b.def.work; b.doneAt = this.time; b.cond = 100;
      this.stats.built++;
      this.log(b.def.name + ' completed.');
      this.assignHomes(); this.assignJobs();
    }

    placeLamp() {
      if (this.stage < 2) return;
      const w = this.world, N = w.n;
      const roads = [];
      for (let i = 0; i < N * N; i++) if (w.terrain[i] === T.ROAD) roads.push(i);
      if (this.lamps.length >= Math.min(45, Math.floor(roads.length / 5))) return;
      for (let k = 0; k < 12; k++) {
        const i = roads[this.rng.int(0, roads.length - 1)];
        const x = i % N, y = (i / N) | 0;
        if (this.lamps.some((l) => Math.abs(l.x - x) + Math.abs(l.y - y) < 6)) continue;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const d = dirs[this.rng.int(0, 3)];
        const lx = x + d[0], ly = y + d[1];
        if (!w.buildable(lx, ly)) continue;
        const bi = ly * N + lx;
        w.block[bi] = 1;
        this.lamps.push({ x: lx, y: ly });
        return;
      }
    }

    // ------------------------------------------------------------------ save / load
    serialize() {
      const w = this.world;
      return {
        v: 1, seed: this.seed, clockT: this.clock.t, time: this.time, stock: this.stock, lastMeal: this.lastMeal,
        stage: this.stage, nextNpcId: this.nextNpcId, stats: this.stats, fire: this.fire,
        world: {
          terrain: Array.from(w.terrain), tree: Array.from(w.tree), chops: Array.from(w.chops), rock: Array.from(w.rock),
          block: Array.from(w.block), occ: Array.from(w.occ), bush: Array.from(w.bush),
        },
        buildings: this.buildings.map((b) => ({ type: b.type, x: b.x, y: b.y, doorX: b.doorX, doorY: b.doorY, side: b.side, state: b.state, progress: b.progress, seed: b.seed, cond: b.cond, milk: b.milk, hung: b.hung || 0 })),
        lamps: this.lamps,
        npcs: this.npcs.map((n) => ({ id: n.id, name: n.name, x: n.x, y: n.y, role: n.role, job: n.job, home: n.home, shirt: n.shirt, hair: n.hair, skin: n.skin, jit: n.jit, speed: n.speed, ox: n.ox, oy: n.oy, age: n.age, lifespan: n.lifespan, missed: n.missed, cold: n.cold, sick: n.sick, treated: n.treated, sickTurn: n.sickTurn, immuneUntil: n.immuneUntil })),
      };
    }

    static fromSave(d, clock) {
      const t = new Town(d.seed, clock);
      const w = t.world;
      clock.t = d.clockT; t.time = d.time; t.stock = Object.assign({ wood: 0, stone: 0, food: 0, boards: 0, milk: 0 }, d.stock); t.lastMeal = d.lastMeal; t.stage = d.stage;
      t.nextNpcId = d.nextNpcId; t.stats = d.stats; t.fire = d.fire;
      w.terrain.set(d.world.terrain); w.tree.set(d.world.tree); w.chops.set(d.world.chops);
      w.rock.set(d.world.rock); w.block.set(d.world.block); w.occ.set(d.world.occ);
      // older saves predate hills: never raise land that is already built on
      if (d.world.bush) w.bush.set(d.world.bush);
      for (let i = 0; i < w.hgt.length; i++) {
        if (w.occ[i] >= 0 || w.terrain[i] !== T.GRASS || w.block[i]) w.hgt[i] = 0;
        if (w.occ[i] >= 0 || w.terrain[i] !== T.GRASS || w.block[i] || w.tree[i] || w.rock[i]) w.bush[i] = 0;
      }
      w.rebuildBushes();
      w.growing.clear(); w.treeCount = 0;
      for (let i = 0; i < w.tree.length; i++) if (w.tree[i]) { w.treeCount++; if (w.tree[i] < 3) { w.growing.add(i); w.treeT[i] = w.tree[i] === 1 ? 0 : 60; } }
      for (const sb of d.buildings) {
        const def = BDEF[sb.type];
        const b = { id: t.buildings.length, type: sb.type, def, x: sb.x, y: sb.y, w: def.w, h: def.h, doorX: sb.doorX, doorY: sb.doorY, side: sb.side, state: sb.state, progress: sb.progress, builders: 0, workers: [], residents: [], seed: sb.seed, t0: 0, fire: null, burn: 0, ruinT: sb.state === 'ruin' ? 100 : 0, cond: sb.cond === undefined ? 100 : sb.cond, milk: sb.milk || 0, hung: sb.hung || 0, fixer: null };
        t.buildings.push(b);
      }
      t.shed = t.buildings[0];
      for (const b of t.buildings) if (b.type === 'boatyard' && b.state !== 'ruin' && b.state !== 'gone') b.pier = t.findPier(b.doorX, b.doorY);
      t.lamps = d.lamps || [];
      for (const sn of d.npcs) {
        const n = new TF.NPC(t, sn.id, sn.x, sn.y);
        Object.assign(n, { name: sn.name, role: sn.role, job: sn.job, home: sn.home, shirt: sn.shirt, hair: sn.hair, skin: sn.skin, jit: sn.jit, speed: sn.speed, ox: sn.ox, oy: sn.oy });
        if (sn.age !== undefined) Object.assign(n, { age: sn.age, lifespan: sn.lifespan, missed: sn.missed || 0, cold: sn.cold || 0 });
        if (sn.sick !== undefined) Object.assign(n, { sick: sn.sick, treated: !!sn.treated, sickTurn: sn.sickTurn || 0, immuneUntil: sn.immuneUntil || 0 });
        t.npcs.push(n);
        if (n.job !== null && t.buildings[n.job]) t.buildings[n.job].workers.push(n.id);
        if (n.home !== null && t.buildings[n.home]) t.buildings[n.home].residents.push(n.id);
      }
      t.initAnimals();
      t.log('Welcome back to the town.');
      return t;
    }
  }

  TF.Town = Town;
})();
