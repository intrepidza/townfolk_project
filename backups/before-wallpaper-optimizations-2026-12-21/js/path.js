(function () {
  const TF = (globalThis.TF = globalThis.TF || {});

  let G = null, P = null, S = null, C = null, stamp = 0;
  const hi = [], hf = [];

  function push(i, f) {
    let k = hi.length; hi.push(i); hf.push(f);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (hf[p] <= f) break;
      hi[k] = hi[p]; hf[k] = hf[p]; k = p;
    }
    hi[k] = i; hf[k] = f;
  }
  function pop() {
    const top = hi[0];
    const li = hi.pop(), lf = hf.pop();
    const n = hi.length;
    if (n > 0) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= n) break;
        if (c + 1 < n && hf[c + 1] < hf[c]) c++;
        if (hf[c] >= lf) break;
        hi[k] = hi[c]; hf[k] = hf[c]; k = c;
      }
      hi[k] = li; hf[k] = lf;
    }
    return top;
  }

  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const D8 = D4.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);

  // A* over the tile grid. Returns array of [x,y] (start excluded unless opts.includeStart) or null.
  // opts: diag (default true), cost(x,y), goalFn(x,y) (multi-goal, Dijkstra), hmin, maxNodes, includeStart
  TF.findPath = function (world, sx, sy, gx, gy, opts) {
    opts = opts || {};
    const N = world.n, size = N * N;
    if (!G || G.length !== size) {
      G = new Float32Array(size); P = new Int32Array(size);
      S = new Uint32Array(size); C = new Uint32Array(size); stamp = 0;
    }
    if (sx < 0 || sy < 0 || sx >= N || sy >= N) return null;
    const goalFn = opts.goalFn;
    const costFn = opts.cost || ((x, y) => world.cost(x, y));
    const diag = opts.diag !== false;
    const hmin = opts.hmin || 0.5;
    const maxN = opts.maxNodes || 9000;
    if (!goalFn) {
      if (gx < 0 || gy < 0 || gx >= N || gy >= N) return null;
      if (sx === gx && sy === gy) return opts.includeStart ? [[sx, sy]] : [];
      if (costFn(gx, gy) === Infinity) return null;
    }
    stamp++;
    hi.length = 0; hf.length = 0;
    const start = sy * N + sx, goal = gy * N + gx;
    G[start] = 0; S[start] = stamp; P[start] = -1;
    const heur = (x, y) => {
      if (goalFn) return 0;
      const dx = Math.abs(x - gx), dy = Math.abs(y - gy);
      return (diag ? Math.max(dx, dy) + 0.414 * Math.min(dx, dy) : dx + dy) * hmin;
    };
    push(start, heur(sx, sy));
    const dirs = diag ? D8 : D4;
    let expanded = 0;
    while (hi.length) {
      const cur = pop();
      if (C[cur] === stamp) continue;
      C[cur] = stamp;
      const cx = cur % N, cy = (cur / N) | 0;
      if (goalFn ? goalFn(cx, cy) : cur === goal) {
        const out = [];
        for (let k = cur; k !== -1; k = P[k]) out.push([k % N, (k / N) | 0]);
        out.reverse();
        if (!opts.includeStart) out.shift();
        return out;
      }
      if (++expanded > maxN) break;
      for (let d = 0; d < dirs.length; d++) {
        const dx = dirs[d][0], dy = dirs[d][1];
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const ni = ny * N + nx;
        if (C[ni] === stamp) continue;
        const c = costFn(nx, ny);
        if (c === Infinity) continue;
        let step = c;
        if (dx !== 0 && dy !== 0) {
          if (costFn(cx + dx, cy) === Infinity || costFn(cx, cy + dy) === Infinity) continue;
          step = c * 1.414;
        }
        const ng = G[cur] + step;
        if (S[ni] !== stamp || ng < G[ni]) {
          S[ni] = stamp; G[ni] = ng; P[ni] = cur;
          push(ni, ng + heur(nx, ny));
        }
      }
    }
    return null;
  };
})();
