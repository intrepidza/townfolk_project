(function () {
  const TF = (globalThis.TF = globalThis.TF || {});
  const T = TF.T, CFG = TF.CFG;

  class World {
    constructor(seed) {
      const N = CFG.MAP;
      this.n = N;
      this.seed = seed >>> 0;
      const S = N * N;
      this.terrain = new Uint8Array(S);          // T.*
      this.occ = new Int16Array(S).fill(-1);     // building id occupying the tile
      this.block = new Uint8Array(S);            // 1 = impassable structure
      this.tree = new Uint8Array(S);             // 0 none, 1 sapling, 2 young, 3 mature
      this.treeT = new Float32Array(S);          // growth timer
      this.chops = new Uint8Array(S);
      this.kind = new Uint8Array(S);             // visual variant
      this.rock = new Uint8Array(S);             // stone remaining
      this.vari = new Uint8Array(S);             // ground colour variation 0..4
      this.growing = new Set();
      this.bush = new Uint8Array(S);             // 0 none, 1 bare berry bush, 2 ripe (forageable)
      this.meadow = new Uint8Array(S);           // 0 none, 1 long grass, 2 wildflowers (decoration only; hidden under anything built)
      this.bushT = new Float32Array(S);          // regrowth timer for bare bushes
      this.bushBare = new Set();
      this.ripeCount = 0;
      this.frost = false;                        // no regrowth in winter
      this.hgt = new Uint8Array(S);             // hill level: 0 flat, 1-2 raised plateau (impassable, unbuildable)
      this.scorch = new Uint8Array(S);           // burnt-ground intensity, fades over time
      this.scorched = new Set();
      this.growAcc = 0;
      this.treeCount = 0;
      this.maxTrees = 800;
      this.rng = TF.makeRng(this.seed ^ 0x9e3779b9);
      this.generate();
    }

    idx(x, y) { return y * this.n + x; }
    inb(x, y) { return x >= 0 && y >= 0 && x < this.n && y < this.n; }

    cost(x, y) {
      if (x < 0 || y < 0 || x >= this.n || y >= this.n) return Infinity;
      const i = y * this.n + x;
      const t = this.terrain[i];
      if (t === T.WATER || this.block[i] || this.tree[i] >= 2 || this.rock[i] > 0 || this.hgt[i] > 0) return Infinity;
      return t === T.ROAD ? 0.55 : t === T.PLAZA ? 0.6 : t === T.FIELD ? 1.25 : 1;
    }
    passable(x, y) { return this.cost(x, y) !== Infinity; }
    buildable(x, y) {
      if (x < 0 || y < 0 || x >= this.n || y >= this.n) return false;
      const i = y * this.n + x;
      return this.terrain[i] === T.GRASS && this.occ[i] < 0 && !this.block[i] && this.tree[i] === 0 && this.rock[i] === 0 && this.hgt[i] === 0 && this.bush[i] === 0;
    }

    removeTree(i) {
      if (this.tree[i]) this.treeCount--;
      this.tree[i] = 0; this.chops[i] = 0; this.growing.delete(i);
    }

    generate() {
      const N = this.n, c = N / 2, seed = this.seed, r = TF.makeRng(seed);
      const o1 = r.range(0, 500), o2 = r.range(0, 500), o3 = r.range(0, 500);

      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const i = y * N + x;
          const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / c;
          const n = TF.fbm(x * 0.08 + o1, y * 0.08 + o1, seed);
          let water = d + (n - 0.5) * 0.55 > 0.9;
          if (!water && d > 0.32) {
            const l = TF.fbm(x * 0.1 + o2, y * 0.1 + o2, seed + 3);
            if (l > 0.72) water = true;
          }
          this.terrain[i] = water ? T.WATER : T.GRASS;
          this.vari[i] = Math.floor(r.next() * 5);
          this.kind[i] = Math.floor(r.next() * 3);
        }
      }

      const blobs = [], rocks = [];
      for (let k = 0; k < 3; k++) {
        const a = r.range(0, Math.PI * 2) + k * 2.1, d = r.range(9, 15);
        blobs.push({ x: c + Math.cos(a) * d, y: c + Math.sin(a) * d, r: r.range(4, 6.5) });
      }
      for (let k = 0; k < 3; k++) {
        const a = r.range(0, Math.PI * 2) + k * 2.2, d = r.range(10, 18);
        rocks.push({ x: c + Math.cos(a) * d, y: c + Math.sin(a) * d, r: r.range(3.2, 4.6) });
      }

      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const i = y * N + x;
          if (this.terrain[i] !== T.GRASS) continue;
          const dc = Math.hypot(x + 0.5 - c, y + 0.5 - c);
          if (dc < 6.5) continue;
          const f = TF.fbm(x * 0.17 + o3, y * 0.17 + o3, seed + 5);
          let treeP = f > 0.6 ? 0.65 : f > 0.52 ? 0.2 : 0.012;
          let rockP = 0.004;
          const wob = (TF.noise2(x * 0.5, y * 0.5, seed + 9) - 0.5) * 2;
          for (const b of blobs) {
            const dd = Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y) + wob;
            if (dd < b.r) treeP = Math.max(treeP, 0.8 * (1 - (dd / b.r) * 0.5));
          }
          for (const b of rocks) {
            const dd = Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y) + wob;
            if (dd < b.r) rockP = 0.7;
          }
          if (r.next() < rockP) this.rock[i] = r.int(12, 20);
          else if (r.next() < treeP) { this.tree[i] = r.chance(0.85) ? 3 : 2; this.treeCount++; if (this.tree[i] === 2) { this.growing.add(i); this.treeT[i] = 60; } }
        }
      }
      this.generateHills();
      this.generateBushes();
      this.generateMeadows();
    }

    // soft-edged patches of long grass and wildflowers; uses noise only so it never disturbs the random stream
    generateMeadows() {
      if (TF.CFG.MEADOWS === false) return;
      const N = this.n, c = N / 2, seed = this.seed;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x;
        if (this.terrain[i] !== T.GRASS || this.hgt[i] || this.rock[i]) continue;
        if (Math.hypot(x + 0.5 - c, y + 0.5 - c) < 4) continue;
        const a = TF.fbm(x * 0.13 + 71, y * 0.13 + 33, seed + 77);
        if (a > 0.6) this.meadow[i] = TF.fbm(x * 0.11 + 9, y * 0.11 + 140, seed + 91) > 0.52 ? 2 : 1;
      }
    }

    generateBushes() {
      const N = this.n, c = N / 2, seed = this.seed, r = TF.makeRng(seed ^ 0xb0b5), o = r.range(0, 500);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x;
        if (this.terrain[i] !== T.GRASS || this.hgt[i] || this.tree[i] || this.rock[i]) continue;
        const dc = Math.hypot(x + 0.5 - c, y + 0.5 - c);
        if (dc < 4.5) continue;
        let p = TF.fbm(x * 0.22 + o, y * 0.22 + o, seed + 41) > 0.64 ? 0.3 : 0.01;
        if (dc > 6 && dc < 14) p = Math.max(p, 0.03);   // always a few within reach of the first settlers
        if (r.next() < p) {
          if (r.next() < 0.8) { this.bush[i] = 2; this.ripeCount++; }
          else { this.bush[i] = 1; this.bushT[i] = r.range(0, 120); this.bushBare.add(i); }
        }
      }
    }

    pickBush(i) {
      if (this.bush[i] !== 2) return;
      this.bush[i] = 1; this.bushT[i] = 0; this.bushBare.add(i); this.ripeCount--;
    }

    rebuildBushes() {
      this.bushBare.clear(); this.ripeCount = 0;
      for (let i = 0; i < this.bush.length; i++) {
        if (this.bush[i] === 2) this.ripeCount++;
        else if (this.bush[i] === 1) this.bushBare.add(i);
      }
    }

    // the arborist plants a sapling
    plantTree(i) {
      if (this.tree[i]) return;
      this.tree[i] = 1; this.treeT[i] = 0; this.chops[i] = 0; this.growing.add(i); this.treeCount++;
    }

    scorchTile(i) {
      if (this.terrain[i] !== T.GRASS) return;
      this.scorch[i] = 255; this.scorched.add(i);
    }

    // a few raised plateaus with cliff sides, kept away from the town centre
    generateHills() {
      const N = this.n, c = N / 2, seed = this.seed, r = TF.makeRng(seed ^ 0x5bd1e995);
      const count = r.chance(0.5) ? 4 : 3;
      for (let k = 0; k < count; k++) {
        let hx = c + 14, hy = c, rad = 4;
        for (let tries = 0; tries < 40; tries++) {
          const a = r.range(0, Math.PI * 2) + k * 1.6, d = r.range(12, 21);
          const x = c + Math.cos(a) * d, y = c + Math.sin(a) * d;
          if (x > 3 && y > 3 && x < N - 3 && y < N - 3 && this.terrain[Math.floor(y) * N + Math.floor(x)] === T.GRASS) { hx = x; hy = y; rad = r.range(3.2, 5.4); break; }
        }
        for (let y = Math.floor(hy - rad - 2); y <= hy + rad + 2; y++) for (let x = Math.floor(hx - rad - 2); x <= hx + rad + 2; x++) {
          if (!this.inb(x, y)) continue;
          const i = y * N + x;
          if (this.terrain[i] !== T.GRASS || Math.hypot(x + 0.5 - c, y + 0.5 - c) < 10) continue;
          const v = 1 - Math.hypot(x + 0.5 - hx, y + 0.5 - hy) / rad + (TF.noise2(x * 0.45 + k * 17, y * 0.45, seed + 31) - 0.5) * 0.45;
          const lvl = v > 0.5 ? 2 : v > 0.12 ? 1 : 0;
          if (lvl > this.hgt[i]) this.hgt[i] = lvl;
        }
      }
      // remove isolated specks
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N * N; i++) {
        if (!this.hgt[i]) continue;
        const x = i % N, y = (i / N) | 0;
        let nb = 0;
        if (x > 0 && this.hgt[i - 1]) nb++; if (x < N - 1 && this.hgt[i + 1]) nb++;
        if (y > 0 && this.hgt[i - N]) nb++; if (y < N - 1 && this.hgt[i + N]) nb++;
        if (nb < 2) this.hgt[i] = 0;
      }
    }

    // grow saplings, slowly plant new ones next to mature trees
    tickTrees(dt) {
      this.growAcc += dt;
      if (this.growAcc < 2) return;
      const step = this.growAcc; this.growAcc = 0;
      if (!this.frost) for (const i of this.bushBare) {
        this.bushT[i] += step;
        if (this.bushT[i] > 150) { this.bush[i] = 2; this.bushBare.delete(i); this.ripeCount++; }
      }
      for (const i of this.scorched) { if (this.scorch[i] <= 1) { this.scorch[i] = 0; this.scorched.delete(i); } else this.scorch[i]--; }
      for (const i of this.growing) {
        this.treeT[i] += step;
        const s = this.tree[i];
        if (s === 1 && this.treeT[i] > 50) this.tree[i] = 2;
        else if (s === 2 && this.treeT[i] > 130) { this.tree[i] = 3; this.growing.delete(i); }
      }
      if (this.treeCount >= this.maxTrees || this.rng.next() > 0.35) return;
      const N = this.n;
      for (let k = 0; k < 25; k++) {
        const i = Math.floor(this.rng.next() * N * N);
        if (this.tree[i] !== 3) continue;
        const x = (i % N) + this.rng.int(-2, 2), y = ((i / N) | 0) + this.rng.int(-2, 2);
        if (!this.buildable(x, y) || this.nearStructure(x, y)) return;
        const j = y * N + x;
        this.tree[j] = 1; this.treeT[j] = 0; this.chops[j] = 0; this.growing.add(j); this.treeCount++;
        return;
      }
    }

    nearStructure(x, y) {
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const xx = x + i, yy = y + j;
        if (!this.inb(xx, yy)) continue;
        const k = yy * this.n + xx;
        const t = this.terrain[k];
        if (this.occ[k] >= 0 || t === T.ROAD || t === T.PLAZA || t === T.FIELD || this.block[k]) return true;
      }
      return false;
    }
  }

  TF.World = World;
})();
