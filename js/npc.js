(function () {
  const TF = (globalThis.TF = globalThis.TF || {});
  const CFG = TF.CFG, T = TF.T;

  const NAMES = ['Aldric', 'Mira', 'Tobin', 'Elsie', 'Bram', 'Wren', 'Hobb', 'Ysolde', 'Corin', 'Maud', 'Piers', 'Linnea',
    'Garrick', 'Dessa', 'Osric', 'Tamsin', 'Fenn', 'Rowan', 'Isolde', 'Harl', 'Petra', 'Joss', 'Nell', 'Cadoc', 'Briar',
    'Edda', 'Wat', 'Sibyl', 'Lorn', 'Hesper', 'Alder', 'Kit', 'Morwen', 'Dunstan', 'Bryn', 'Orla', 'Silas', 'Thea', 'Rue', 'Gideon'];
  const SHIRTS = ['#c2553d', '#d98e3f', '#4a7fb5', '#5a9e5a', '#9b59b6', '#c4a24d', '#4aa3a2', '#b4527a', '#7a8f3f', '#8a6fb0'];
  const HAIR = ['#3a2a1d', '#6b4426', '#c9a24a', '#8c8c8c', '#a1481f', '#1f1f24'];
  const SKIN = ['#f1c9a0', '#e0ac7c', '#c68a5c', '#8d5a3b', '#f6d9b8'];
  TF.ROLE_SHIRT = {
    woodcutter: '#3f8f4a', miner: '#7c8190', farmer: '#d6b445', merchant: '#8e4fb0', keeper: '#b04f4f', miller: '#ece4d2', mayor: '#2f4f8f', fisher: '#3a7ca5', handyman: '#c47d2b', police: '#2c4a8a', dairyman: '#dcd6c4', milkman: '#eef3f8', hunter: '#4a6a3a', doctor: '#f3f5f6', butcher: '#b04a44', carpenter: '#a0703a', arborist: '#4f8a4a', shipwright: '#8a6a4a',
  };

  class NPC {
    constructor(town, id, x, y) {
      const r = town.rng;
      this.town = town; this.id = id;
      this.name = r.pick(NAMES);
      this.x = x; this.y = y;
      this.ox = r.range(-0.22, 0.22); this.oy = r.range(-0.22, 0.22);
      this.speed = CFG.SPEED * r.range(0.9, 1.12);
      this.jit = r.range(-0.5, 0.5);
      this.job = null; this.home = null; this.role = 'laborer';
      this.state = 'idle'; this.path = null; this.pi = 0; this.then = null;
      this.timer = 0; this.kind = ''; this.target = -1; this.carry = null;
      this.hidden = false; this.inside = -1; this.insideKind = '';
      this.lastAct = null; this.bob = r.range(0, 6); this.face = 1;
      this.shirt = r.pick(SHIRTS); this.hair = r.pick(HAIR); this.skin = r.pick(SKIN);
      this.claim = -1; this.siteId = -1; this.walkT = 0;
      this.bad = new Map();
      this.chatBubble = 0;
      this.fight = null;
      this.age = r.range(18, 45); this.lifespan = r.range(62, 86);   // in years
      this.sick = 0; this.treated = false; this.sickTurn = 0; this.immuneUntil = 0; this.patient = null;   // illness (0 healthy .. 1 fatal), and who a doctor is visiting
      this.missed = 0; this.cold = 0;                                // missed meals, exposure (0..1)
      this.warnedHunger = false; this.warnedCold = false;
      this.criminal = false; this.wanted = false; this.thefts = 0; this.crimeTonight = false; this.crimeDay = -1; this.jailUntil = 0; this.crimeTarget = -1;
      this.hp = 5; this.threat = null; this.prey = null; this.engage = null; this.carc = null; this.boat = null;
    }

    // hunger, cold and old age slow people down
    vigor() {
      let v = 1;
      if (this.age > this.lifespan - 15) v *= 0.85;
      if (this.missed >= 3) v *= 0.7;
      if (this.cold > 0.55) v *= 0.8;
      if (this.sick) v *= 0.7;
      if (this.threat) v *= 1.3;   // adrenaline
      if (this.running) v *= CFG.RUN_MULT;
      if (this.wanted) v *= 1.15;
      if (this.role === 'police' && this.town.hasWanted()) v *= 1.6;
      return v;
    }

    // In a crisis people break into a run: fleeing a predator, sheltering from a thunderstorm or blizzard,
    // rushing to a fire, a hunter charging in, or a thief on the lam.
    get running() {
      if (this.state !== 'walk') return false;
      const a = this.lastAct;
      return a === 'flee' || a === 'shelter' || (a === 'firefight' && !!this.fight) || a === 'fight' || a === 'fugitive';   // only those actually in the bucket line run to the fire
    }

    baseAct() {
      const a = TF.activity(this.town.clock.hour, this.jit, this.role);
      if (a === 'sleep' || !this.town.shelterOn || this.role === 'keeper' || this.role === 'miller' || this.role === 'mayor') return a;
      return 'shelter';
    }
    // a burning building calls everyone awake to fight it
    act() {
      const t = this.town, a = this.baseAct();
      if (this.jailUntil > t.time) return 'jailed';
      if (this.wanted) return 'fugitive';
      if (this.sick) return this.threat ? 'flee' : 'sick';   // too ill for anything but bed
      if (this.role === 'doctor' && t.sickUrgent && !this.threat && (a === 'sleep' || a === 'shelter')) return 'work';   // serious cases can't wait for morning or for the storm to pass
      if (a === 'sleep') {
        if (t.fireAlert && t.fireWake.has(this.id)) return 'firefight';   // woken by the alarm
        if (this.threat && (this.role === 'hunter' || this.role === 'police')) return 'fight';   // woken to deal with a predator
        const h = t.clock.hour;
        return this.criminal && this.crimeTonight && (h >= 23.3 || h < 4.2) ? 'crime' : a;
      }
      if (this.role === 'police' && t.hasWanted()) return 'pursue';
      if (this.threat) return this.role === 'hunter' || this.role === 'police' ? 'fight' : 'flee';   // hunters and the constable stand and shoot, everyone else runs
      return this.town.fireAlert ? 'firefight' : a;
    }

    // ---------------------------------------------------------------- state plumbing
    update(dt) {
      const act = this.act();
      if (act !== this.lastAct) { this.lastAct = act; this.interrupt(); }
      this.bob += dt;
      switch (this.state) {
        case 'walk':
          if (this.role === 'police') this.town.tryArrest(this);
          if (this.engage) { // stop and take the shot once the quarry is in range
            if (this.engage.dead) this.engage = null;
            else if (Math.hypot(this.engage.x - this.x, this.engage.y - this.y) <= 5.2) { this.path = null; this.then = null; this.state = 'idle'; break; }
          }
          this.stepWalk(dt); break;
        case 'sail': break;   // aboard a fishing boat; the boat does the moving
        case 'work': this.stepWork(dt); break;
        case 'chat': case 'wait':
          this.timer -= dt; if (this.timer <= 0) this.state = 'idle';
          break;
        case 'inside':
          if (this.insideKind === 'visit') { this.timer -= dt; if (this.timer <= 0) this.exit(); }
          else if (this.insideKind === 'treat') { this.timer -= dt; if (this.timer <= 0) { this.town.treatAt(this, this.inside); this.patient = null; this.exit(); } }
          else if (this.insideKind === 'oncall') { this.timer -= dt; if (this.timer <= 0) { this.timer = 1; if (this.town.findPatient(this)) this.exit(); } }
          else if (this.insideKind === 'jail' && this.town.time >= this.jailUntil) this.town.release(this);
          break;
        default: this.decide();
      }
    }

    interrupt() {
      if (this.boat) { this.boat.recall = true; return; }   // at sea: the boat brings them home first
      for (const fb of this.town.fishBoats) if (fb.owner === this.id && fb.state === 'moored') fb.owner = null;
      if (this.state === 'work' && this.kind === 'hull') this.town.stock.wood += 12;   // refund the timber
      if (this.state === 'work' && this.kind === 'repair') { const rb = this.town.buildings[this.target]; if (rb) rb.fixer = null; }
      this.fight = null; this.engage = null; this.patient = null;
      this.releaseClaim(); this.leaveSite();
      if (this.hidden) this.exit();
      this.path = null; this.then = null; this.state = 'idle'; this.timer = 0;
    }

    releaseClaim() {
      if (this.claim >= 0) { if (this.town.claims.get(this.claim) === this.id) this.town.claims.delete(this.claim); this.claim = -1; }
    }
    leaveSite() {
      if (this.siteId >= 0) { const b = this.town.buildings[this.siteId]; if (b && b.builders > 0) b.builders--; this.siteId = -1; }
    }

    enter(b, kind, time) {
      if (b.fire || b.state === 'ruin' || b.state === 'gone') { this.state = 'idle'; return; }
      this.hidden = true; this.inside = b.id; this.insideKind = kind; this.timer = time || 1e9; this.state = 'inside';
    }
    exit() {
      const b = this.town.buildings[this.inside];
      if (b) { this.x = b.doorX + 0.5 + this.ox; this.y = b.doorY + 0.5 + this.oy; }
      this.hidden = false; this.inside = -1; this.state = 'idle';
    }

    waitFor(t) { this.state = 'wait'; this.timer = t; }

    goTo(tx, ty, then) {
      const sx = Math.floor(this.x), sy = Math.floor(this.y);
      let p;
      if (sx === tx && sy === ty) p = [];
      else p = TF.findPath(this.town.world, sx, sy, tx, ty);
      if (!p) return false;
      this.path = p; this.pi = 0; this.state = 'walk'; this.then = then; this.walkT = 0;
      return true;
    }

    stepWalk(dt) {
      this.walkT += dt;
      if (this.walkT > 150) { // stuck: teleport home
        this.town.stats.stuck++;
        const s = this.town.shed;
        this.x = s.doorX + 0.5; this.y = s.doorY + 0.5;
        this.interrupt(); return;
      }
      const path = this.path;
      if (!path || this.pi >= path.length) { this.finishWalk(); return; }
      const p = path[this.pi];
      const last = this.pi === path.length - 1;
      const tx = p[0] + 0.5 + (last ? this.ox * 0.8 : this.ox), ty = p[1] + 0.5 + (last ? this.oy * 0.8 : this.oy);
      const dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy);
      const w = this.town.world;
      const ti = Math.floor(this.y) * w.n + Math.floor(this.x);
      const tt = w.terrain[ti];
      const step = this.speed * dt * (tt === T.ROAD || tt === T.PLAZA ? 1.2 : tt === T.FIELD ? 0.85 : 1) * this.vigor();
      if (dx - dy !== 0) this.face = dx - dy > 0 ? 1 : -1;
      if (d <= step) { this.x = tx; this.y = ty; this.pi++; if (this.pi >= path.length) this.finishWalk(); }
      else { this.x += (dx / d) * step; this.y += (dy / d) * step; }
    }

    finishWalk() {
      const f = this.then;
      this.path = null; this.then = null; this.state = 'idle';
      if (f) f.call(this);
    }

    startWork(kind, time, target) {
      this.state = 'work'; this.kind = kind; this.timer = time; this.target = target === undefined ? -1 : target;
    }

    stepWork(dt) {
      if (this.kind === 'build') {
        const b = this.town.buildings[this.siteId];
        if (!b || b.state !== 'site') { this.leaveSite(); this.state = 'idle'; return; }
        b.progress += dt * this.town.buildSpeed();
        if (b.progress >= b.def.work) { this.town.finishBuilding(b); this.leaveSite(); this.state = 'idle'; }
        return;
      }
      this.timer -= dt;
      if (this.timer > 0) return;
      const w = this.town.world, i = this.target;
      switch (this.kind) {
        case 'chop':
          if (w.tree[i] === 3) {
            w.chops[i]++;
            if (w.chops[i] >= 2) w.removeTree(i);
            this.carry = { type: 'wood', n: Math.round(3 * CFG.TRIP_BOOST) };
          }
          this.releaseClaim(); break;
        case 'mine':
          if (w.rock[i] > 0) {
            const take = Math.min(Math.round(2 * CFG.TRIP_BOOST), w.rock[i]);
            w.rock[i] -= take;
            this.carry = { type: 'stone', n: take };
          }
          this.releaseClaim(); break;
        case 'repair': {
          const rb = this.town.buildings[i];
          if (rb && rb.state === 'done' && this.town.stock.wood >= 0.5) {
            this.town.stock.wood -= 0.5; rb.cond = Math.min(100, rb.cond + 12);
            if (rb.cond < 96) { this.timer = 3.2; return; }   // keep working until it is as good as new
          }
          if (rb) rb.fixer = null;
          break;
        }
        case 'steal': this.town.commitCrime(this); this.crimeTonight = false; break;
        case 'milk': this.town.addStock('milk', 2, this, true, 'milk'); break;
        case 'shoot': if (this.prey && !this.prey.dead) this.town.shoot(this, this.prey); break;
        case 'butcher': {
          const c = this.carc;
          if (c && !c.gone) { c.gone = true; this.carry = { type: 'food', n: c.meat, icon: 'meat', raw: !!this.town.butcheryFor(this.x, this.y) }; }   // raw: whole carcass bound for the butchery
          this.carc = null; break;
        }
        case 'cleave': {   // the butcher turns hung carcasses into meat, with a bit more yield than field dressing
          const bd = this.town.buildings[this.target];
          if (bd && (bd.hung || 0) > 0.01) { const take = Math.min(bd.hung, 8); bd.hung -= take; this.carry = { type: 'food', n: Math.max(1, Math.round(take * 1.3)), icon: 'meat' }; }
          break;
        }
        case 'saw': {   // 3 wood become 2 boards
          const t = this.town;
          if (t.stock.wood >= 3) { t.stock.wood -= 3; t.addStock('boards', 2, this, false, 'boards'); }
          break;
        }
        case 'plant': if (!w.tree[i] && w.buildable(i % w.n, (i / w.n) | 0)) w.plantTree(i); this.releaseClaim(); break;
        case 'water': if (w.tree[i] && w.tree[i] < 3) w.treeT[i] += 45; this.releaseClaim(); break;
        case 'hull': { const yard = this.town.buildings[i]; if (yard && yard.state === 'done') this.town.launchBoat(yard); break; }
        case 'pick':
          if (w.bush[i] === 2) { w.pickBush(i); this.carry = { type: 'food', n: Math.round(2 * CFG.TRIP_BOOST), icon: 'berry' }; }
          this.releaseClaim(); break;
        case 'fish':
          if (this.town.rng.next() < 0.85) this.carry = { type: 'food', n: Math.round(2 * CFG.TRIP_BOOST), icon: 'fish' };
          this.releaseClaim(); break;
        case 'tend': {
          const t = this.town;
          t.addStock('food', t.farmYield(), this, true);
          break;
        }
        case 'douse': {
          const f = this.fight;
          if (f && f.b.fire === f) {
            f.b.burn -= 0.075;
            if (f.b.burn <= 0) { this.town.extinguish(f.b); this.fight = null; }
            else { this.timer = 2.2; return; } // keep throwing water
          } else this.fight = null;
          break;
        }
        default: break;
      }
      this.state = 'idle';
    }

    // run to the nearest burning building and help put it out (up to 8 per fire)
    joinFire() {
      const t = this.town, w = t.world;
      let best = null, bd = Infinity;
      for (const f of t.fires) {
        if (f.kind !== 'building' || f.fighters >= CFG.FIRE_CREW) continue;
        const d = Math.abs(f.b.doorX - this.x) + Math.abs(f.b.doorY - this.y);
        if (d < bd) { bd = d; best = f; }
      }
      if (!best) return false;
      const b = best.b, cands = [[b.doorX, b.doorY]];
      for (let j = -1; j <= b.h; j++) for (let i = -1; i <= b.w; i++) {
        if (i >= 0 && i < b.w && j >= 0 && j < b.h) continue;
        if (w.passable(b.x + i, b.y + j)) cands.push([b.x + i, b.y + j]);
      }
      const spot = cands[t.rng.int(0, cands.length - 1)];
      best.fighters++; this.fight = best;
      this.releaseClaim();
      if (!this.goTo(spot[0], spot[1], () => { this.face = 1; this.startWork('douse', 2.2); })) { best.fighters--; this.fight = null; return false; }
      return true;
    }

    // ---------------------------------------------------------------- decisions
    decide() {
      const t = this.town;
      let act = this.act();
      if (act === 'jailed') return this.jailed();
      if (act === 'sick') return this.goHome('sickbed');
      if (act === 'fugitive') return this.fugitive();
      if (act === 'crime') return this.crime();
      if (act === 'pursue') return this.pursue();
      if (act === 'flee') return this.evade();
      if (act === 'fight') return this.defend();
      if (act === 'firefight') { if (this.joinFire()) return; act = this.baseAct(); }
      if (act === 'shelter') return this.goShelter();
      if (act === 'sleep') return this.goHome();
      if (act === 'work') {
        if (this.carry && !(this.role === 'milkman' && this.carry.type === 'milk')) return this.goDeposit();
        if (this.job !== null) return this.jobRoutine();
        return this.laborRoutine();
      }
      if (this.carry) return this.goDeposit();
      return this.socialize();
    }

    goHome(kind) {
      const t = this.town;
      let b = this.home !== null ? t.buildings[this.home] : null;
      if (!b || b.state !== 'done' || b.fire) b = (kind === 'sickbed' && t.buildings.find((q) => q.type === 'clinic' && q.state === 'done' && !q.fire)) || t.shed;   // the ill without a home are nursed at the clinic
      if (this.carry) { t.stock[this.carry.type] += this.carry.n; this.carry = null; }
      if (!this.goTo(b.doorX, b.doorY, () => this.enter(b, kind || 'sleep'))) this.waitFor(3);
    }

    // duck into the nearest enclosed building until the storm passes
    goShelter() {
      const t = this.town;
      if (this.carry) { t.stock[this.carry.type] += this.carry.n; this.carry = null; }
      let best = null, bd = Infinity;
      for (const b of t.buildings) {
        if (b.state !== 'done' || b.fire || b.def.walkable || b.type === 'well' || b.type === 'market') continue;
        const d = Math.abs(b.doorX - this.x) + Math.abs(b.doorY - this.y);
        if (d < bd) { bd = d; best = b; }
      }
      if (!best || !this.goTo(best.doorX, best.doorY, () => this.enter(best, 'shelter'))) this.waitFor(3);
    }

    goDeposit() {
      const t = this.town, c = this.carry;
      if (c.raw) {
        const bt = t.butcheryFor(this.x, this.y);
        if (bt) {
          if (!this.goTo(bt.doorX, bt.doorY, () => { bt.hung = (bt.hung || 0) + c.n; this.carry = null; this.startWork('drop', 0.5); })) this.waitFor(3);
          return;
        }
        c.raw = false;   // the butchery closed or burned: it just counts as food
      }
      const b = t.depotFor(c.type, this.x, this.y);
      if (!this.goTo(b.doorX, b.doorY, () => {
        t.addStock(c.type, c.n, this, false, c.icon); this.carry = null; this.startWork('drop', 0.5);
      })) this.waitFor(3);
    }

    jobRoutine() {
      const t = this.town, b = t.buildings[this.job];
      if (!b || b.state !== 'done') { this.job = null; this.role = 'laborer'; return; }
      const cap = 250 + this.town.npcs.length * 4;
      switch (this.role) {
        case 'woodcutter': return t.stock.wood > cap ? this.mill(b) : this.gather('wood', b);
        case 'miner': return t.stock.stone > cap ? this.mill(b) : this.gather('stone', b);
        case 'farmer': return this.farm(b);
        case 'fisher': return this.fish(b);
        case 'hunter': return this.hunt(b);
        case 'butcher': return this.butcher(b);
        case 'doctor': return this.doctor(b);
        case 'shipwright': return this.shipwright(b);
        case 'carpenter': return this.carpenter(b);
        case 'arborist': return this.arborist(b);
        case 'handyman': return this.repair(b);
        case 'police': return this.patrol(b);
        case 'dairyman': return this.dairyman(b);
        case 'milkman': return this.milkman(b);
        case 'merchant': return this.mill(b);
        default: // keeper, miller, mayor: work indoors
          if (!this.goTo(b.doorX, b.doorY, () => this.enter(b, 'work'))) this.waitFor(3);
      }
    }

    // handymen go round the town fixing whatever is most worn out
    repair(b0) {
      const t = this.town, tgt = t.findRepair(this);
      if (!tgt || t.stock.wood < 0.5) return this.mill(b0);
      tgt.fixer = this.id;
      if (!this.goTo(tgt.doorX, tgt.doorY, () => this.startWork('repair', 3.2, tgt.id))) { tgt.fixer = null; this.waitFor(3); }
    }

    // the doctor waits at the clinic until someone is laid up, then goes to their bedside
    doctor(b0) {
      const t = this.town, p = t.findPatient(this);
      if (!p) {
        if (!this.goTo(b0.doorX, b0.doorY, () => { if (t.findPatient(this)) this.state = 'idle'; else { this.enter(b0, 'oncall'); this.timer = 1; } })) this.waitFor(3);
        return;
      }
      const b = t.buildings[p.inside];
      this.patient = p.id;
      if (!this.goTo(b.doorX, b.doorY, () => {
        if (p.sick && p.hidden && p.inside === b.id) this.enter(b, 'treat', 5); else this.patient = null;
      })) { this.patient = null; this.waitFor(3); }
    }

    // the constable walks the night beat between buildings
    patrol(b0) {
      const t = this.town, bs = t.buildings.filter((q) => q.state === 'done' && !q.def.field);
      const stop = bs.length ? t.rng.pick(bs) : b0;
      const spot = t_pick(t, stop.doorX, stop.doorY, 2);
      if (!this.goTo(spot[0], spot[1], () => { this.state = 'chat'; this.timer = t.rng.range(5, 12); })) this.waitFor(3);
    }

    // a would-be thief heads for the shed or someone's door in the dead of night
    crime() {
      const t = this.town;
      const targets = t.buildings.filter((q) => q.state === 'done' && !q.def.field && q.type !== 'well');
      if (!targets.length) { this.crimeTonight = false; return; }
      const shed = t.shed, b = t.rng.chance(0.5) ? shed : t.rng.pick(targets);
      this.crimeTarget = b.id;
      if (!this.goTo(b.doorX, b.doorY, () => this.startWork('steal', 4.5))) this.waitFor(3);
    }

    // a caught thief runs for the dock and leaves the island
    fugitive() {
      const t = this.town, w = t.world, d = t.dock;
      let tx, ty;
      if (d) { tx = d.x; ty = d.y; } else { const a = Math.atan2(this.y - t.cy, this.x - t.cx); tx = Math.max(1, Math.min(w.n - 2, Math.floor(t.cx + Math.cos(a) * 26))); ty = Math.max(1, Math.min(w.n - 2, Math.floor(t.cy + Math.sin(a) * 26))); }
      if (this.carry) { t.stock[this.carry.type] += this.carry.n; this.carry = null; }
      if (!this.goTo(tx, ty, () => t.leaveTown(this, this.name + ' fled the island.'))) this.waitFor(1.5);
    }

    pursue() {
      const t = this.town, c = t.nearestWanted(this);
      if (!c) return this.waitFor(0.5);
      if (Math.hypot(c.x - this.x, c.y - this.y) < 1.5) return t.arrest(c, this);
      if (!this.goTo(Math.floor(c.x), Math.floor(c.y), null)) this.waitFor(0.4);
    }

    // in custody: walk to the cells and wait out the sentence
    jailed() {
      const t = this.town;
      if (this.hidden) return;
      const st = t.buildings.find((q) => q.type === 'police' && q.state === 'done' && !q.fire);
      if (!st) { this.jailUntil = 0; return; }
      if (!this.goTo(st.doorX, st.doorY, () => this.enter(st, 'jail'))) this.waitFor(1);
    }

    // milking: stand in the pasture with the cows
    dairyman(b) {
      const t = this.town, r = t.rng;
      if (t.stock.milk >= 40) return this.mill(b);
      const x = b.x + r.int(0, b.w - 1), y = b.y + r.int(0, b.h - 1);
      if (!this.goTo(x, y, () => this.startWork('milk', r.range(5, 7)))) this.waitFor(3);
    }

    // the milkman loads up at the dairy and leaves bottles on house doorsteps
    milkman(b) {
      const t = this.town;
      if (this.carry && this.carry.type === 'milk') {
        const h = t.pickMilkHouse(this);
        if (!h) { t.stock.milk += this.carry.n; this.carry = null; return this.mill(b); }
        const ok = this.goTo(h.doorX, h.doorY, () => {
          const amt = Math.min(this.carry.n, 4);
          h.milk = (h.milk || 0) + amt; this.carry.n -= amt;
          t.fx.push({ x: this.x, y: this.y, type: 'milk', n: amt, age: 0 });
          if (this.carry.n <= 0.01) this.carry = null;
          this.startWork('drop', 0.6);
        });
        if (!ok) this.waitFor(2);
        return;
      }
      if (t.stock.milk >= 3) {
        const ok = this.goTo(b.doorX, b.doorY, () => {
          const take = Math.min(8, t.stock.milk);
          t.stock.milk -= take; this.carry = { type: 'milk', n: take, icon: 'milk' };
          this.startWork('drop', 0.8);
        });
        if (!ok) this.waitFor(2);
      } else this.mill(b);
    }

    // run for the nearest building, favouring doors that are away from the attacker
    evade() {
      const t = this.town, p = this.threat, w = t.world;
      if (!p) return this.waitFor(0.5);
      if (this.carry) { t.stock[this.carry.type] += this.carry.n; this.carry = null; }
      let best = null, bs = Infinity;
      for (const b of t.buildings) {
        if (b.state !== 'done' || b.fire || b.def.walkable || b.type === 'well' || b.type === 'market') continue;
        const dn = Math.abs(b.doorX - this.x) + Math.abs(b.doorY - this.y);
        if (dn > 16) continue;
        const sc = dn - 0.5 * (Math.abs(b.doorX - p.x) + Math.abs(b.doorY - p.y));
        if (sc < bs) { bs = sc; best = b; }
      }
      if (best && this.goTo(best.doorX, best.doorY, () => this.enter(best, 'shelter'))) return;
      const ax = this.x - p.x, ay = this.y - p.y, l = Math.hypot(ax, ay) || 1;
      const tx = Math.max(1, Math.min(w.n - 2, Math.floor(this.x + (ax / l) * 8))), ty = Math.max(1, Math.min(w.n - 2, Math.floor(this.y + (ay / l) * 8)));
      if (!this.goTo(tx, ty, null)) this.waitFor(0.8);
    }

    // hunters turn and shoot at whatever is attacking, unless they are badly hurt
    defend() {
      const p = this.threat;
      if (!p || p.dead) return this.waitFor(0.4);
      if (this.hp <= 2) return this.evade();
      this.prey = p; this.engage = p;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d <= 5.4) { this.face = (p.x - p.y) - (this.x - this.y) >= 0 ? 1 : -1; return this.startWork('shoot', 0.9); }
      if (!this.goTo(Math.floor(p.x), Math.floor(p.y), null)) this.waitFor(0.5);
    }

    // hunters collect carcasses first, otherwise stalk the nearest deer
    hunt(b) {
      const t = this.town;
      const c = t.findCarcass(this);
      if (c) {
        c.claimed = this.id;
        const ok = this.goTo(Math.floor(c.x), Math.floor(c.y), () => { if (!c.gone) { this.carc = c; this.startWork('butcher', 2.4); } });
        if (!ok) { c.claimed = null; this.waitFor(2); }
        return;
      }
      const prey = t.findPrey(b, this);
      if (!prey) return this.mill(b);
      prey.hunter = this.id; this.prey = prey; this.engage = prey;
      const d = Math.hypot(prey.x - this.x, prey.y - this.y);
      if (d <= 5.2) { this.face = (prey.x - prey.y) - (this.x - this.y) >= 0 ? 1 : -1; return this.startWork('shoot', 0.9); }
      if (!this.goTo(Math.floor(prey.x), Math.floor(prey.y), null)) { prey.hunter = null; this.engage = null; this.waitFor(2); }
    }

    // the butcher works through the carcasses hunters have hung up
    butcher(b) {
      const t = this.town;
      if ((b.hung || 0) < 0.5) return this.mill(b);
      const spots = [[b.doorX, b.doorY], [b.doorX + 1, b.doorY], [b.doorX - 1, b.doorY]].filter((p) => t.world.passable(p[0], p[1]));
      const p = spots[t.rng.int(0, Math.max(0, spots.length - 1))] || [b.doorX, b.doorY];
      if (!this.goTo(p[0], p[1], () => this.startWork('cleave', 6, b.id))) this.waitFor(3);
    }

    // the carpenter saws wood into boards while the town has timber to spare
    carpenter(b) {
      const t = this.town;
      if (t.stock.wood < 3 || t.stock.boards >= 40 + t.npcs.length * 2) return this.mill(b);
      const spots = [[b.doorX, b.doorY], [b.doorX + 1, b.doorY], [b.doorX - 1, b.doorY]].filter((p) => t.world.passable(p[0], p[1]));
      const p = spots[t.rng.int(0, Math.max(0, spots.length - 1))] || [b.doorX, b.doorY];
      if (!this.goTo(p[0], p[1], () => this.startWork('saw', 7))) this.waitFor(3);
    }

    // the arborist waters saplings to speed them up, and plants new ones where the forest has been cut back
    arborist(b) {
      const t = this.town, w = t.world;
      if (t.rng.chance(0.4)) {
        const y = t.findYoungTree(b);
        if (y) {
          t.claims.set(y.i, this.id); this.claim = y.i;
          const adj = [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]].map((d) => [y.x + d[0], y.y + d[1]]).find((p) => w.passable(p[0], p[1]));
          if (adj && this.goTo(adj[0], adj[1], () => this.startWork('water', 3, y.i))) return;
          this.releaseClaim();
        }
      }
      const s = t.findPlantSpot(this);
      if (!s) return this.mill(b);
      t.claims.set(s.i, this.id); this.claim = s.i;
      if (!this.goTo(s.x, s.y, () => this.startWork('plant', 3, s.i))) { this.releaseClaim(); this.waitFor(3); }
    }

    // the shipwright builds a fishing boat whenever there are more fishers than boats
    shipwright(b) {
      const t = this.town;
      const have = t.fishBoats.filter((x) => x.yard === b.id).length;
      if (!b.pier || have >= t.desiredBoats() || t.stock.wood < 12) return this.mill(b);
      const p = b.pier;
      const ok = this.goTo(p.x, p.y, () => {
        if (t.stock.wood < 12) { this.state = 'idle'; return; }
        t.stock.wood -= 12;
        this.aimX = p.wx + 0.5; this.aimY = p.wy + 0.5;
        this.startWork('hull', 18, b.id);
      });
      if (!ok) this.waitFor(3);
    }

    // walk to the nearest bit of shoreline and cast a line
    fish(b) {
      const t = this.town;
      const fb = t.freeFishBoat();   // a boat from the boatyard beats fishing off the shore
      if (fb) { fb.owner = this.id; if (this.goTo(fb.pier.x, fb.pier.y, () => t.boardBoat(fb, this))) return; fb.owner = null; }
      const spot = t.findFishSpot(b, this);
      if (!spot) return this.waitFor(5);
      t.claims.set(spot.i, this.id); this.claim = spot.i;
      const ok = this.goTo(spot.x, spot.y, () => {
        this.aimX = spot.wx + 0.5; this.aimY = spot.wy + 0.5;
        this.startWork('fish', t.rng.range(5, 8), spot.i);
      });
      if (!ok) { this.bad.set(spot.i, t.time + 200); this.releaseClaim(); this.waitFor(3); }
    }

    // stand around a building door chatting / selling
    mill(b) {
      const spot = t_pick(this.town, b.doorX, b.doorY, 1.8);
      if (!this.goTo(spot[0], spot[1], () => { this.state = 'chat'; this.timer = this.town.rng.range(6, 16); })) this.waitFor(3);
    }

    farm(b) {
      const r = this.town.rng;
      const x = b.x + r.int(0, b.w - 1), y = b.y + r.int(0, b.h - 1);
      if (!this.goTo(x, y, () => this.startWork('tend', r.range(6, 9)))) this.waitFor(3);
    }

    gather(kind, b0) {
      const t = this.town, w = t.world;
      const oX = b0 ? b0.doorX : t.shed.doorX, oY = b0 ? b0.doorY : t.shed.doorY;
      const target = t.findResource(kind, oX, oY, this);
      if (!target) return this.waitFor(4);
      t.claims.set(target.i, this.id); this.claim = target.i;
      if (kind === 'berry') { // berry bushes can be walked onto: pick right where they grow
        const ok = this.goTo(target.x, target.y, () => this.startWork('pick', 3.2, target.i));
        if (!ok) { this.bad.set(target.i, t.time + 200); this.releaseClaim(); this.waitFor(2); }
        return;
      }
      const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map((d) => [target.x + d[0], target.y + d[1]])
        .filter((p) => w.passable(p[0], p[1]))
        .sort((a, b) => Math.hypot(a[0] + 0.5 - this.x, a[1] + 0.5 - this.y) - Math.hypot(b[0] + 0.5 - this.x, b[1] + 0.5 - this.y));
      for (let k = 0; k < Math.min(2, adj.length); k++) {
        const a = adj[k];
        const ok = this.goTo(a[0], a[1], () => {
          this.face = (target.x - target.y) - (this.x - this.y) >= 0 ? 1 : -1;
          this.startWork(kind === 'wood' ? 'chop' : 'mine', kind === 'wood' ? 4.5 : 5.5, target.i);
        });
        if (ok) return;
      }
      this.bad.set(target.i, t.time + 200);
      this.releaseClaim();
      this.waitFor(2);
    }

    laborRoutine() {
      const t = this.town;
      const site = t.pickSite(this);
      if (site) return this.goBuild(site);
      const need = t.gatherNeed();
      if (need) return this.gather(need, null);
      this.wander();
    }

    goBuild(site) {
      const w = this.town.world;
      const cands = [[site.doorX, site.doorY]];
      for (let j = -1; j <= site.h; j++) for (let i = -1; i <= site.w; i++) {
        if (i >= 0 && i < site.w && j >= 0 && j < site.h) continue;
        const x = site.x + i, y = site.y + j;
        if (w.passable(x, y) && Math.abs(x - site.doorX) + Math.abs(y - site.doorY) <= 3) cands.push([x, y]);
      }
      const spot = cands[this.town.rng.int(0, cands.length - 1)];
      site.builders++; this.siteId = site.id;
      const ok = this.goTo(spot[0], spot[1], () => this.startWork('build', 0));
      if (!ok) { this.leaveSite(); this.waitFor(3); }
    }

    wander() {
      const t = this.town;
      const spot = t_pick(t, t.fire.x, t.fire.y, 4);
      if (!this.goTo(spot[0], spot[1], () => { this.state = 'chat'; this.timer = t.rng.range(5, 14); })) this.waitFor(3);
    }

    socialize() {
      const t = this.town, r = t.rng;
      const spots = t.socialSpots();
      const evening = this.act() === 'evening';
      let total = 0;
      for (const s of spots) { s.wt = s.b && s.b.type === 'tavern' ? (evening ? 4 : 1.5) : s.b && s.b.type === 'market' ? 1.5 : 1; total += s.wt; }
      let pick = r.next() * total, s = spots[0];
      for (const sp of spots) { pick -= sp.wt; if (pick <= 0) { s = sp; break; } }
      if (s.b && s.b.type === 'tavern' && r.chance(evening ? 0.7 : 0.3)) {
        if (this.goTo(s.b.doorX, s.b.doorY, () => this.enter(s.b, 'visit', r.range(20, 50)))) return;
      }
      const spot = t_pick(t, s.x, s.y, 2.2);
      if (!this.goTo(spot[0], spot[1], () => { this.state = 'chat'; this.timer = r.range(8, 22); })) this.waitFor(3);
    }
  }

  // random passable tile near (x,y), falls back to the point itself
  function t_pick(town, x, y, rad) {
    const w = town.world, r = town.rng;
    for (let k = 0; k < 8; k++) {
      const px = Math.floor(x + r.range(-rad, rad)), py = Math.floor(y + r.range(-rad, rad));
      if (w.passable(px, py)) return [px, py];
    }
    return [Math.floor(x), Math.floor(y)];
  }

  TF.NPC = NPC;
})();
