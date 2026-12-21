(function () {
  const TF = (globalThis.TF = globalThis.TF || {});

  // hp, speeds in tiles/sec, aggro radius, damage per hit, seconds between attacks, hit chance, meat yield
  const SPECIES = {
    deer: { label: 'deer', hp: 2, speed: 1.4, run: 3.0, meat: 6 },
    boar: { label: 'wild boar', hp: 4, speed: 1.2, run: 2.9, aggro: 3.6, dmg: 1, cd: 1.4, hit: 0.6, meat: 5 },
    lion: { label: 'mountain lion', hp: 5, speed: 1.5, run: 3.2, aggro: 7, dmg: 1.2, cd: 1.4, hit: 0.5, meat: 0 },
  };

  class Animal {
    constructor(town, id, kind, x, y) {
      const r = town.rng, s = SPECIES[kind];
      this.town = town; this.id = id; this.kind = kind; this.sp = s;
      this.x = x; this.y = y; this.hx = 1; this.hy = 0; this.face = r.chance(0.5) ? 1 : -1;
      this.hp = s.hp; this.maxHp = s.hp; this.dead = false;
      this.state = 'wander'; this.timer = r.range(0, 4);
      this.tx = x; this.ty = y; this.home = { x, y };
      this.target = null; this.cd = 0; this.moving = false; this.bob = r.range(0, 6);
      this.buck = r.chance(0.5); this.hunter = null; this.warned = false; this.lastHit = null; this.fleeFrom = null;
    }

    // walk one step in a direction, sliding around obstacles; false if boxed in
    step(dx, dy, speed, dt) {
      const len = Math.hypot(dx, dy);
      if (len < 1e-4) return false;
      dx /= len; dy /= len;
      const w = this.town.world;
      for (const a of [0, 0.7, -0.7, 1.4, -1.4]) {
        const c = Math.cos(a), s = Math.sin(a), vx = dx * c - dy * s, vy = dx * s + dy * c;
        const nx = this.x + vx * speed * dt, ny = this.y + vy * speed * dt;
        if (w.passable(Math.floor(nx), Math.floor(ny))) {
          this.x = nx; this.y = ny; this.hx = vx; this.hy = vy; this.moving = true;
          const sdx = vx - vy;
          if (Math.abs(sdx) > 0.05) this.face = sdx > 0 ? 1 : -1;
          return true;
        }
      }
      return false;
    }

    // pick somewhere new to amble to, near home, away from the campfire
    pickWander() {
      const t = this.town, r = t.rng, w = t.world;
      const minFire = this.kind === 'deer' ? 7 : 9, leash = this.kind === 'deer' ? 16 : 11;
      for (let k = 0; k < 10; k++) {
        const x = this.x + r.range(-6, 6), y = this.y + r.range(-6, 6);
        if (!w.passable(Math.floor(x), Math.floor(y))) continue;
        if (Math.hypot(x - this.home.x, y - this.home.y) > leash) continue;
        if (Math.hypot(x - t.fire.x, y - t.fire.y) < minFire) continue;
        this.tx = x; this.ty = y; return;
      }
      this.tx = this.home.x; this.ty = this.home.y;
    }

    wander(dt, speed) {
      this.timer -= dt;
      if (this.state === 'rest') { if (this.timer <= 0) { this.state = 'wander'; this.pickWander(); } return; }
      const d = Math.hypot(this.tx - this.x, this.ty - this.y);
      if (d < 0.5 || this.timer < -12 || !this.step(this.tx - this.x, this.ty - this.y, speed, dt)) {
        this.state = 'rest'; this.timer = this.town.rng.range(2, 7);
      }
    }

    update(dt) {
      this.moving = false; this.bob += dt * 8;
      if (this.cd > 0) this.cd -= dt;
      if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 0.03);   // wounds heal slowly, so a hurt animal doesn't stay frightened forever
      const near = this.town.nearestNpc(this.x, this.y, 12);
      if (this.kind === 'deer') this.updateDeer(dt, near); else this.updatePredator(dt, near);
    }

    updateDeer(dt, near) {
      const s = this.sp;
      if (this.state === 'flee') {
        this.timer -= dt;
        const f = this.fleeFrom;
        if (f) this.step(this.x - f.x, this.y - f.y, s.run, dt); else this.step(this.hx, this.hy, s.run, dt);
        if (this.timer <= 0 && (!near || near.d > 8)) { this.state = 'rest'; this.timer = 2; this.fleeFrom = null; }
        return;
      }
      if (near && near.d < 4.2) { this.state = 'flee'; this.timer = 3.5; this.fleeFrom = { x: near.n.x, y: near.n.y }; return; }
      this.wander(dt, s.speed * 0.55);
    }

    updatePredator(dt, near) {
      const s = this.sp, t = this.town;
      if (this.hp <= Math.ceil(this.maxHp * 0.4) && this.state !== 'flee') { this.state = 'flee'; this.timer = 5; this.target = null; }
      if (this.state === 'flee') {
        this.timer -= dt;
        const f = this.lastHit;
        if (!(f && this.step(this.x - f.x, this.y - f.y, s.run, dt))) this.step(Math.random() - 0.5, Math.random() - 0.5, s.run, dt);   // boxed in: try another way
        if (this.timer <= 0) { this.state = 'rest'; this.timer = 4; }
        return;
      }
      if (this.state === 'chase') {
        const tg = this.target;
        if (!tg || tg.hidden || !t.npcs.includes(tg)) { this.target = null; this.state = 'rest'; this.timer = 3; return; }
        const dx = tg.x - this.x, dy = tg.y - this.y, d = Math.hypot(dx, dy);
        this.timer -= dt;
        if (this.timer <= 0 || d > 13 || t.safeAt(tg.x, tg.y) || Math.hypot(this.x - this.home.x, this.y - this.home.y) > 24) { this.target = null; this.state = 'rest'; this.timer = 4; return; }
        if (d < 1.0) {
          if (this.cd <= 0) {
            this.cd = s.cd;
            if (t.rng.next() < s.hit) { t.hurtNpc(tg, s.dmg, this); if (t.rng.next() < 0.35) { this.target = null; this.state = 'rest'; this.timer = 6; return; } }
          }
        } else {
          // a lion creeps up slowly, then pounces
          const spd = this.kind === 'lion' && d > 4 ? s.speed * 1.15 : s.run;
          if (!this.step(dx, dy, spd, dt)) { this.target = null; this.state = 'rest'; this.timer = 2; }
        }
        return;
      }
      // not hunting: look for prey, otherwise roam
      if (near && near.d < s.aggro && this.cd <= 0) {
        const prey = near.n, provoked = this.lastHit !== null;
        // the settlement is safe ground, and predators avoid anyone with company
        if (provoked || (!t.safeAt(prey.x, prey.y) && t.isAlone(prey))) {
          this.state = 'chase'; this.target = near.n; this.timer = 7;
          if (!this.warned) { this.warned = true; t.log(this.kind === 'lion' ? 'A mountain lion is stalking ' + near.n.name + '!' : 'A wild boar charges at ' + near.n.name + '!'); }
          return;
        }
      }
      this.wander(dt, s.speed * 0.6);
    }
  }

  TF.SPECIES = SPECIES;
  TF.Animal = Animal;
})();
