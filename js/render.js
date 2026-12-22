(function () {
  const TF = (globalThis.TF = globalThis.TF || {});
  const CFG = TF.CFG, T = TF.T;
  const HW = CFG.TW / 2, HH = CFG.TH / 2, E = Math.SQRT2, TAU = Math.PI * 2;
  const LV = 15;   // pixel height of one hill level at zoom 1
  const TS = 1.4;  // tree size multiplier

  // ------------------------------------------------------------------ colour helpers
  const _c = {};
  function rgb(c) {
    if (typeof c !== 'string') return c;
    let v = _c[c];
    if (!v) { const n = parseInt(c.slice(1), 16); v = _c[c] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    return v;
  }
  function sh(c, f, a) {
    c = rgb(c);
    const r = Math.min(255, c[0] * f) | 0, g = Math.min(255, c[1] * f) | 0, b = Math.min(255, c[2] * f) | 0;
    return a === undefined ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  function mixc(a, b, t) { a = rgb(a); b = rgb(b); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const d_h = (b) => b.def.wallH || 20;
  const WALL_STYLE = { quarry: 'stone', police: 'stone', townhall: 'stone', house: 'timber', tavern: 'timber', butchery: 'timber', clinic: 'timber' };   // everything else is plank-built
  const SHUTTER_TYPES = new Set(['clinic', 'butchery', 'windmill', 'hut', 'house', 'tavern', 'woodcutter', 'fishery', 'hunter', 'boatyard', 'workshop', 'carpenter', 'arborist', 'shed']);
  const SHUTTER_COLS = ['#4f7a52', '#46628c', '#8c4a3a', '#6a5a3c', '#7a4a78'];
  // what a building is for, shown on its signboard (homes get no sign)
  const SIGN_ICON = {
    shed: 'crate', woodcutter: 'wood', quarry: 'stone', fishery: 'fish', hunter: 'bow', boatyard: 'anchor',
    carpenter: 'boards', arborist: 'sapling', workshop: 'wrench', police: 'badge', clinic: 'heal', market: 'basket',
    tavern: 'mug', butchery: 'meat', windmill: 'sack', townhall: 'scroll', well: 'drop',
  };

  // Resource icons, drawn centred on (cx, cy) inside a size x size box: logs, stone, wheat.
  function drawIcon(ctx, type, cx, cy, s) {
    ctx.save(); ctx.translate(cx, cy);
    if (type === 'wood') {
      const r = s * 0.23;
      for (const [x, y] of [[-0.23, 0.17], [0.23, 0.17], [0, -0.2]]) {
        ctx.fillStyle = '#9a6a38'; ctx.beginPath(); ctx.arc(x * s, y * s, r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#d9a86c'; ctx.beginPath(); ctx.arc(x * s, y * s, r * 0.78, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#8a5a2c'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.beginPath(); ctx.arc(x * s, y * s, r * 0.45, 0, TAU); ctx.stroke();
        ctx.strokeStyle = '#6a4220'; ctx.lineWidth = Math.max(1, s * 0.06); ctx.beginPath(); ctx.arc(x * s, y * s, r, 0, TAU); ctx.stroke();
      }
    } else if (type === 'stone') {
      const pts = [[-0.45, 0.3], [-0.38, -0.1], [-0.1, -0.38], [0.25, -0.3], [0.45, 0.05], [0.4, 0.3]];
      ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0] * s, p[1] * s) : ctx.moveTo(p[0] * s, p[1] * s))); ctx.closePath();
      ctx.fillStyle = '#9aa0ae'; ctx.fill(); ctx.strokeStyle = '#5d6270'; ctx.lineWidth = Math.max(1, s * 0.07); ctx.stroke();
      ctx.fillStyle = '#c4c9d4'; ctx.beginPath(); ctx.moveTo(-0.3 * s, -0.05 * s); ctx.lineTo(-0.08 * s, -0.3 * s); ctx.lineTo(0.2 * s, -0.22 * s); ctx.lineTo(-0.05 * s, 0.02 * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(60,64,76,0.6)'; ctx.lineWidth = Math.max(1, s * 0.04); ctx.beginPath(); ctx.moveTo(0.05 * s, 0.02 * s); ctx.lineTo(0.2 * s, 0.28 * s); ctx.stroke();
    } else if (type === 'boards') {
      for (const [dy, c] of [[0.22, '#d9b27a'], [0.04, '#e8c690'], [-0.14, '#d9b27a'], [-0.32, '#e8c690']]) {
        ctx.fillStyle = c; ctx.fillRect(-0.42 * s, dy * s - 0.08 * s, 0.84 * s, 0.15 * s);
        ctx.strokeStyle = 'rgba(90,60,30,0.55)'; ctx.lineWidth = Math.max(1, s * 0.04); ctx.strokeRect(-0.42 * s, dy * s - 0.08 * s, 0.84 * s, 0.15 * s);
      }
    } else if (type === 'bow') {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = Math.max(1.4, s * 0.1); ctx.beginPath(); ctx.arc(-0.12 * s, 0, 0.44 * s, -1.15, 1.15); ctx.stroke();
      const ex = -0.12 * s + Math.cos(1.15) * 0.44 * s, ey = Math.sin(1.15) * 0.44 * s;
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = Math.max(1, s * 0.04); ctx.beginPath(); ctx.moveTo(ex, -ey); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = '#d9cfae'; ctx.lineWidth = Math.max(1.2, s * 0.06); ctx.beginPath(); ctx.moveTo(-0.3 * s, 0); ctx.lineTo(0.46 * s, 0); ctx.stroke();
      ctx.fillStyle = '#9aa0ac'; ctx.beginPath(); ctx.moveTo(0.5 * s, 0); ctx.lineTo(0.34 * s, -0.1 * s); ctx.lineTo(0.34 * s, 0.1 * s); ctx.closePath(); ctx.fill(); ctx.lineCap = 'butt';
    } else if (type === 'anchor') {
      ctx.lineCap = 'round'; ctx.strokeStyle = '#2f4a66'; ctx.lineWidth = Math.max(1.4, s * 0.11);
      ctx.beginPath(); ctx.arc(0, -0.34 * s, 0.09 * s, 0, TAU); ctx.moveTo(0, -0.25 * s); ctx.lineTo(0, 0.36 * s); ctx.moveTo(-0.22 * s, -0.12 * s); ctx.lineTo(0.22 * s, -0.12 * s); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0.1 * s, 0.38 * s, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.37 * s, 0.1 * s); ctx.lineTo(-0.3 * s, 0.02 * s); ctx.moveTo(0.37 * s, 0.1 * s); ctx.lineTo(0.3 * s, 0.02 * s); ctx.stroke(); ctx.lineCap = 'butt';
    } else if (type === 'sapling') {
      ctx.fillStyle = '#7a5532'; ctx.beginPath(); ctx.ellipse(0, 0.34 * s, 0.34 * s, 0.13 * s, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#4f8a3a'; ctx.lineWidth = Math.max(1.4, s * 0.09); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0.32 * s); ctx.lineTo(0, -0.12 * s); ctx.stroke(); ctx.lineCap = 'butt';
      ctx.fillStyle = '#6fbf4a'; ctx.beginPath(); ctx.ellipse(-0.2 * s, -0.16 * s, 0.22 * s, 0.11 * s, -0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#58a63c'; ctx.beginPath(); ctx.ellipse(0.2 * s, -0.28 * s, 0.22 * s, 0.11 * s, 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7ad152'; ctx.beginPath(); ctx.ellipse(0, -0.42 * s, 0.1 * s, 0.17 * s, 0, 0, TAU); ctx.fill();
    } else if (type === 'wrench') {
      ctx.save(); ctx.rotate(-0.75);
      ctx.fillStyle = '#8c93a0'; ctx.fillRect(-0.07 * s, -0.12 * s, 0.14 * s, 0.6 * s);
      ctx.strokeStyle = '#8c93a0'; ctx.lineWidth = Math.max(1.6, s * 0.14); ctx.beginPath(); ctx.arc(0, -0.2 * s, 0.17 * s, 0.55, Math.PI * 2 - 0.55); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#c47d2b'; ctx.fillRect(-0.34 * s, 0.22 * s, 0.22 * s, 0.1 * s);
    } else if (type === 'badge') {
      ctx.beginPath(); ctx.moveTo(-0.32 * s, -0.38 * s); ctx.lineTo(0.32 * s, -0.38 * s); ctx.lineTo(0.32 * s, 0.04 * s); ctx.quadraticCurveTo(0.3 * s, 0.3 * s, 0, 0.44 * s); ctx.quadraticCurveTo(-0.3 * s, 0.3 * s, -0.32 * s, 0.04 * s); ctx.closePath();
      ctx.fillStyle = '#2c4a8a'; ctx.fill(); ctx.strokeStyle = '#e8c24a'; ctx.lineWidth = Math.max(1.2, s * 0.07); ctx.stroke();
      ctx.fillStyle = '#e8c24a'; ctx.beginPath();
      for (let k = 0; k < 10; k++) { const r = k % 2 ? 0.07 * s : 0.19 * s, a = -Math.PI / 2 + (k * Math.PI) / 5; const px = Math.cos(a) * r, py = -0.05 * s + Math.sin(a) * r; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fill();
    } else if (type === 'heal') { // a green cross
      const a = 0.42 * s, k = 0.15 * s;
      ctx.beginPath(); ctx.moveTo(-k, -a); ctx.lineTo(k, -a); ctx.lineTo(k, -k); ctx.lineTo(a, -k); ctx.lineTo(a, k); ctx.lineTo(k, k); ctx.lineTo(k, a); ctx.lineTo(-k, a); ctx.lineTo(-k, k); ctx.lineTo(-a, k); ctx.lineTo(-a, -k); ctx.lineTo(-k, -k); ctx.closePath();
      ctx.fillStyle = '#2f9e63'; ctx.fill(); ctx.strokeStyle = '#1d6b42'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-k * 0.6, -a * 0.86, k * 0.5, a * 0.7);
    } else if (type === 'basket') {
      ctx.strokeStyle = '#8a5a2c'; ctx.lineWidth = Math.max(1.2, s * 0.07); ctx.beginPath(); ctx.arc(0, -0.02 * s, 0.3 * s, Math.PI, 0); ctx.stroke();
      for (const [x, c] of [[-0.14, '#d9462e'], [0.04, '#7bb83d'], [0.17, '#f0c43a']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x * s, -0.02 * s, 0.11 * s, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#b8803c'; ctx.beginPath(); ctx.moveTo(-0.4 * s, 0); ctx.lineTo(0.4 * s, 0); ctx.lineTo(0.3 * s, 0.4 * s); ctx.lineTo(-0.3 * s, 0.4 * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a5226'; ctx.lineWidth = Math.max(1, s * 0.04); ctx.beginPath(); ctx.moveTo(-0.34 * s, 0.14 * s); ctx.lineTo(0.34 * s, 0.14 * s); ctx.moveTo(-0.32 * s, 0.27 * s); ctx.lineTo(0.32 * s, 0.27 * s); ctx.stroke();
    } else if (type === 'mug') {
      ctx.fillStyle = '#d9962e'; ctx.fillRect(-0.3 * s, -0.18 * s, 0.5 * s, 0.56 * s);
      ctx.strokeStyle = '#9a6a1c'; ctx.lineWidth = Math.max(1.4, s * 0.1); ctx.beginPath(); ctx.arc(0.24 * s, 0.1 * s, 0.17 * s, -1.4, 1.4); ctx.stroke();
      ctx.fillStyle = '#fbf6e6'; for (const x of [-0.24, -0.08, 0.08]) { ctx.beginPath(); ctx.arc(x * s, -0.2 * s, 0.13 * s, 0, TAU); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-0.24 * s, -0.06 * s, 0.08 * s, 0.38 * s);
    } else if (type === 'sack') {
      ctx.fillStyle = '#d6c08e'; ctx.beginPath(); ctx.ellipse(0, 0.12 * s, 0.34 * s, 0.34 * s, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-0.14 * s, -0.16 * s); ctx.lineTo(-0.2 * s, -0.4 * s); ctx.lineTo(0.2 * s, -0.4 * s); ctx.lineTo(0.14 * s, -0.16 * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = Math.max(1.2, s * 0.07); ctx.beginPath(); ctx.moveTo(-0.15 * s, -0.17 * s); ctx.lineTo(0.15 * s, -0.17 * s); ctx.stroke();
      ctx.fillStyle = '#b8a070'; ctx.beginPath(); ctx.ellipse(0.1 * s, 0.2 * s, 0.14 * s, 0.2 * s, 0, 0, TAU); ctx.fill();
    } else if (type === 'scroll') {
      ctx.fillStyle = '#f2e8c8'; ctx.fillRect(-0.3 * s, -0.3 * s, 0.6 * s, 0.6 * s);
      ctx.fillStyle = '#c9b27a'; for (const y of [-0.3, 0.3]) { ctx.beginPath(); ctx.ellipse(0, y * s, 0.36 * s, 0.1 * s, 0, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = '#6a5a3a'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.beginPath(); for (const y of [-0.14, 0, 0.14]) { ctx.moveTo(-0.2 * s, y * s); ctx.lineTo(0.2 * s, y * s); } ctx.stroke();
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(0.18 * s, 0.2 * s, 0.07 * s, 0, TAU); ctx.fill();
    } else if (type === 'crate') {
      ctx.fillStyle = '#b98a54'; ctx.fillRect(-0.38 * s, -0.3 * s, 0.76 * s, 0.7 * s);
      ctx.strokeStyle = '#6a4a26'; ctx.lineWidth = Math.max(1.2, s * 0.07); ctx.strokeRect(-0.38 * s, -0.3 * s, 0.76 * s, 0.7 * s);
      ctx.beginPath(); ctx.moveTo(-0.38 * s, -0.3 * s); ctx.lineTo(0.38 * s, 0.4 * s); ctx.moveTo(0.38 * s, -0.3 * s); ctx.lineTo(-0.38 * s, 0.4 * s); ctx.moveTo(-0.38 * s, 0.05 * s); ctx.lineTo(0.38 * s, 0.05 * s); ctx.stroke();
    } else if (type === 'drop') {
      ctx.beginPath(); ctx.moveTo(0, -0.42 * s); ctx.quadraticCurveTo(0.4 * s, 0.05 * s, 0.3 * s, 0.22 * s); ctx.arc(0, 0.2 * s, 0.3 * s, 0, Math.PI); ctx.quadraticCurveTo(-0.4 * s, 0.05 * s, 0, -0.42 * s);
      ctx.fillStyle = '#4f9ad6'; ctx.fill(); ctx.strokeStyle = '#2f6aa0'; ctx.lineWidth = Math.max(1, s * 0.06); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(-0.1 * s, 0.14 * s, 0.07 * s, 0.13 * s, 0.3, 0, TAU); ctx.fill();
    } else if (type === 'meat') {
      ctx.fillStyle = '#b5533c'; ctx.beginPath(); ctx.ellipse(-0.1 * s, -0.08 * s, 0.34 * s, 0.26 * s, -0.4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d97a5e'; ctx.beginPath(); ctx.ellipse(-0.18 * s, -0.16 * s, 0.14 * s, 0.1 * s, -0.4, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#f3ecd8'; ctx.lineWidth = Math.max(1.4, s * 0.12); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0.14 * s, 0.1 * s); ctx.lineTo(0.4 * s, 0.34 * s); ctx.stroke();
      ctx.fillStyle = '#f3ecd8'; ctx.beginPath(); ctx.arc(0.46 * s, 0.34 * s, 0.09 * s, 0, TAU); ctx.arc(0.36 * s, 0.42 * s, 0.09 * s, 0, TAU); ctx.fill(); ctx.lineCap = 'butt';
    } else if (type === 'milk') {
      ctx.fillStyle = '#f6fbff'; ctx.strokeStyle = '#8fa8bf'; ctx.lineWidth = Math.max(1, s * 0.06);
      ctx.beginPath(); ctx.moveTo(-0.16 * s, -0.12 * s); ctx.lineTo(-0.16 * s, 0.4 * s); ctx.lineTo(0.16 * s, 0.4 * s); ctx.lineTo(0.16 * s, -0.12 * s); ctx.lineTo(0.08 * s, -0.3 * s); ctx.lineTo(-0.08 * s, -0.3 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#4f86c6'; ctx.fillRect(-0.1 * s, -0.42 * s, 0.2 * s, 0.14 * s);
      ctx.fillStyle = '#e1edf9'; ctx.fillRect(-0.16 * s, 0.1 * s, 0.32 * s, 0.3 * s);
    } else if (type === 'berry') {
      ctx.strokeStyle = '#3f7a3a'; ctx.lineWidth = Math.max(1, s * 0.08);
      ctx.beginPath(); ctx.moveTo(0, -0.1 * s); ctx.lineTo(0, -0.42 * s); ctx.stroke();
      ctx.fillStyle = '#5aa04a'; ctx.beginPath(); ctx.ellipse(0.17 * s, -0.4 * s, 0.17 * s, 0.07 * s, -0.4, 0, TAU); ctx.fill();
      for (const [x, y, c] of [[-0.19, 0.06, '#b02a66'], [0.17, 0.08, '#d4478a'], [0, 0.26, '#8f1f56'], [-0.02, -0.04, '#c23a78']]) {
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x * s, y * s, s * 0.2, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc((x - 0.06) * s, (y - 0.06) * s, s * 0.05, 0, TAU); ctx.fill();
      }
    } else if (type === 'fish') {
      ctx.fillStyle = '#6fa6c8'; ctx.beginPath(); ctx.ellipse(-0.06 * s, 0, 0.34 * s, 0.19 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#cfe4ef'; ctx.beginPath(); ctx.ellipse(-0.06 * s, 0.07 * s, 0.28 * s, 0.09 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4f86a8'; ctx.beginPath(); ctx.moveTo(0.24 * s, 0); ctx.lineTo(0.48 * s, -0.2 * s); ctx.lineTo(0.48 * s, 0.2 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#10243a'; ctx.beginPath(); ctx.arc(-0.24 * s, -0.04 * s, s * 0.04, 0, TAU); ctx.fill();
    } else { // food: a sheaf of wheat
      ctx.strokeStyle = '#a8842c'; ctx.lineWidth = Math.max(1, s * 0.07); ctx.lineCap = 'round';
      for (const a of [-0.38, 0, 0.38]) {
        ctx.beginPath(); ctx.moveTo(0, 0.42 * s); ctx.lineTo(Math.sin(a) * 0.4 * s, 0.42 * s - Math.cos(a) * 0.62 * s); ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const f = 0.45 + k * 0.15, px = Math.sin(a) * 0.4 * s * f * 1.1, py = 0.42 * s - Math.cos(a) * 0.62 * s * f * 1.1;
          ctx.fillStyle = '#f0cf5a';
          ctx.beginPath(); ctx.ellipse(px - 0.07 * s, py, 0.055 * s, 0.1 * s, -0.5, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.ellipse(px + 0.07 * s, py - 0.03 * s, 0.055 * s, 0.1 * s, 0.5, 0, TAU); ctx.fill();
        }
      }
      ctx.strokeStyle = '#c0392b'; ctx.lineWidth = Math.max(1.2, s * 0.09); ctx.beginPath(); ctx.moveTo(-0.1 * s, 0.28 * s); ctx.lineTo(0.1 * s, 0.28 * s); ctx.stroke();
      ctx.lineCap = 'butt';
    }
    ctx.restore();
  }

  // seasons: spring, summer, autumn, winter
  const PAL = [
    { grass: [134, 196, 98], leaf: [98, 172, 74], pine: [56, 126, 78], crop: [140, 200, 90], cropH: 0.45, snow: 0 },
    { grass: [108, 178, 80], leaf: [64, 140, 60], pine: [44, 112, 62], crop: [196, 206, 78], cropH: 0.95, snow: 0 },
    { grass: [176, 166, 86], leaf: [216, 124, 48], pine: [52, 112, 66], crop: [226, 176, 60], cropH: 1, snow: 0 },
    { grass: [226, 236, 243], leaf: [140, 128, 118], pine: [62, 106, 94], crop: [170, 150, 120], cropH: 0.12, snow: 1 },
  ];
  function palette(yf) {
    const p = yf * 4 - 0.5, i0 = Math.floor(p);
    let f = p - i0; f = f * f * (3 - 2 * f);
    const a = PAL[((i0 % 4) + 4) % 4], b = PAL[(((i0 + 1) % 4) + 4) % 4];
    return {
      grass: mixc(a.grass, b.grass, f), leaf: mixc(a.leaf, b.leaf, f), pine: mixc(a.pine, b.pine, f),
      crop: mixc(a.crop, b.crop, f), cropH: lerp(a.cropH, b.cropH, f), snow: lerp(a.snow, b.snow, f),
    };
  }

  const SKY = [[0, [62, 78, 134]], [4.6, [66, 82, 138]], [5.7, [150, 122, 152]], [6.5, [255, 178, 144]], [7.7, [255, 240, 218]],
    [9, [255, 255, 255]], [16, [255, 255, 255]], [17.4, [255, 234, 204]], [18.7, [255, 172, 124]], [19.9, [170, 122, 146]],
    [21, [88, 94, 148]], [22.5, [64, 80, 134]], [24, [62, 78, 134]]];
  function skyTint(h) {
    for (let i = 0; i < SKY.length - 1; i++) {
      if (h <= SKY[i + 1][0]) {
        const t = (h - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]);
        return mixc(SKY[i][1], SKY[i + 1][1], t);
      }
    }
    return SKY[0][1];
  }

  // ------------------------------------------------------------------ renderer
  class Renderer {
    constructor(canvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.town = null;
      this.cam = { x: 0, y: 0, zoom: 2 };
      this.dpr = 1; this.t = 0; this._sprites = new Map();
      this.parts = []; this.drops = [];
      this.ents = []; this.pool = []; this.pn = 0;
      this.wins = []; this.glows = [];
      this.opts = { hud: true, fx: true, speed: 1, paused: false, auto: true, compass: false };   // compass is off until switched on in the debug panel
      this.started = Date.now();
      this.glowSprite = this.makeGlow();
      this.cloudSprite = this.softSprite(18, 28, 48, 128);
      this.fogSprite = this.softSprite(235, 240, 245, 128);
      this.ambient = TF.Ambient ? new TF.Ambient(this) : null;
      this.splashes = []; this.flash = 0; this.second = false; this.bolt = null;
      this.wx = { type: 'clear', rain: 0, snow: 0, fog: 0, storm: 0, cloud: 0.1, wind: 0.25, label: '' };
      this.leaves = [];
      for (let i = 0; i < 70; i++) this.leaves.push({ x: Math.random() * 2000, y: Math.random() * 1200, s: 0.6 + Math.random() * 0.9, r: Math.random() * 6, c: i });
      for (let i = 0; i < 500; i++) this.drops.push({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 0.8 });
    }

    makeGlow() {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,214,140,1)'); gr.addColorStop(0.35, 'rgba(255,170,80,0.45)'); gr.addColorStop(1, 'rgba(255,140,50,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      return c;
    }

    setTown(t) { this.town = t; this.parts.length = 0; this._sprites.clear(); }

    px(gx, gy) { return (gx - gy) * HW * this.zm + this.ox; }
    py(gx, gy, z) { return (gx + gy) * HH * this.zm + this.oy - (z || 0) * this.zm * CFG.ZS; }

    poly(fill, a) {
      const ctx = this.ctx;
      ctx.fillStyle = fill; ctx.beginPath();
      for (let i = 0; i < a.length; i += 3) {
        const X = this.px(a[i], a[i + 1]), Y = this.py(a[i], a[i + 1], a[i + 2]);
        if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
      }
      ctx.closePath(); ctx.fill();
    }
    line(stroke, w, a) {
      const ctx = this.ctx;
      ctx.strokeStyle = stroke; ctx.lineWidth = w * this.zm; ctx.beginPath();
      for (let i = 0; i < a.length; i += 3) {
        const X = this.px(a[i], a[i + 1]), Y = this.py(a[i], a[i + 1], a[i + 2]);
        if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
      }
      ctx.stroke();
    }
    box(x, y, w, d, z0, z1, col, k) {
      k = k || 1;
      this.poly(sh(col, 0.62 * k), [x + w, y, z0, x + w, y + d, z0, x + w, y + d, z1, x + w, y, z1]);
      this.poly(sh(col, 0.84 * k), [x, y + d, z0, x + w, y + d, z0, x + w, y + d, z1, x, y + d, z1]);
      this.poly(sh(col, 1.0 * k), [x, y, z1, x + w, y, z1, x + w, y + d, z1, x, y + d, z1]);
    }
    ellipseAt(gx, gy, z, r, fill) { // flat circle on the ground plane
      const ctx = this.ctx;
      ctx.fillStyle = fill; ctx.beginPath();
      ctx.ellipse(this.px(gx, gy), this.py(gx, gy, z), r * HW * E * this.zm, r * HH * E * this.zm, 0, 0, TAU); ctx.fill();
    }
    shadow() { /* old blob shadows were replaced by the sun-driven cast shadows (see drawShadows) */ }

    // ------------------------------------------------------------------ frame
    draw(dt) {
      const town = this.town; if (!town) return;
      const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height, clock = town.clock;
      this.t += dt; this.W = W; this.H = H; this.dtFrame = dt;
      const zm = (this.zm = this.cam.zoom * this.dpr);
      this.ox = W / 2 - this.cam.x * zm; this.oy = H / 2 - this.cam.y * zm;
      // With the draw caches on, the camera moves in whole pixels: cached images are blitted at whole pixels, so if the camera glided
      // between them the cached buildings would shuffle against everything drawn live. Snapped, the whole scene moves as one.
      if (CFG.SPRITE_CACHE || CFG.GROUND_CACHE) { this.ox = Math.round(this.ox); this.oy = Math.round(this.oy); }
      this._zmStable = Math.abs(zm - (this._zmLast || 0)) < 1e-4 ? (this._zmStable || 0) + 1 : 0; this._zmLast = zm;   // caches only while the zoom is settled
      const hour = (this.hour = clock.hour);
      const pal = (this.pal = palette(clock.yearFrac));
      const tint = skyTint(hour);
      const wx = (this.wx = town.weather);
      // overcast skies darken and desaturate the light
      const dark = 1 - wx.cloud * 0.1 - wx.rain * 0.14 - wx.storm * 0.16 - wx.snow * 0.04;
      const grey = (tint[0] + tint[1] + tint[2]) / 3, gm = wx.cloud * 0.3;
      this.tint = [lerp(tint[0], grey, gm) * dark, lerp(tint[1], grey, gm) * dark, lerp(tint[2], grey, gm) * dark * (1 - wx.rain * 0.05)];
      this.night = clamp(1 - (tint[0] + tint[1] + tint[2]) / 765, 0, 1);
      this.lightAlpha = clamp((this.night - 0.07) / 0.35, 0, 1);
      this.wins.length = 0; this.glows.length = 0;

      this.drawGround();
      this.drawScorch();
      this.collect();
      this.updateSun(hour, Math.min(1, wx.cloud + wx.rain * 0.4));
      this.drawShadows();
      for (let i = 0; i < this.ents.length; i++) {
        const w0 = this.wins.length, g0 = this.glows.length;
        this.drawEnt(this.ents[i]);
        // remember which entity each light belongs to, so anything drawn in front of it can hide it later
        for (let k = w0; k < this.wins.length; k++) this.wins[k].ord = i;
        for (let k = g0; k < this.glows.length; k++) this.glows[k].ord = i;
      }
      this.updateParticles(dt);
      this.drawParticles();
      this.drawFx(dt);
      this.drawArrows(dt);
      if (this.ambient) { this.ambient.update(dt); this.ambient.draw(); }

      this.drawCloudShadows();
      if (this.ambient) this.ambient.drawClouds();
      // lighting: multiply tint, then additive glow, then crisp lit windows
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgb(' + (this.tint[0] | 0) + ',' + (this.tint[1] | 0) + ',' + (this.tint[2] | 0) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      this.drawLights();
      this.drawWeather(dt);
      this.drawHUD();
      this.drawAlerts();
      if (this.opts.compass) this.drawCompass();   // off by default; the debug panel's compass button switches it
    }

    // Debug compass, for giving directions. Map axes: N = toward smaller y, E = toward larger x, S = larger y, W = smaller x.
    // On screen that makes N up-right, E down-right, S down-left, W up-left (so NE is straight right, SE down, SW left, NW up).
    drawCompass() {
      const ctx = this.ctx, W = this.W, H = this.H, s = Math.max(0.8, Math.min(1.5, Math.min(W, H) / 700)), cx = 84 * s, cy = H - 150 * s, L = 46 * s, nrm = Math.hypot(HW, HH);
      ctx.save();
      ctx.fillStyle = 'rgba(12,18,30,0.62)'; ctx.beginPath(); ctx.arc(cx, cy, L + 26 * s, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, L + 26 * s, 0, TAU); ctx.stroke();
      const dirs = [['N', HW, -HH, '#ff6a5a'], ['E', HW, HH, '#f2f2f2'], ['S', -HW, HH, '#f2f2f2'], ['W', -HW, -HH, '#f2f2f2']];
      ctx.font = 'bold ' + 14 * s + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const [lab, dx, dy, col] of dirs) {
        const ux = dx / nrm, uy = dy / nrm, tx = cx + ux * L, ty = cy + uy * L;
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = (lab === 'N' ? 2.6 : 1.6) * s; ctx.beginPath(); ctx.moveTo(cx - ux * L * 0.35, cy - uy * L * 0.35); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(tx + ux * 7 * s, ty + uy * 7 * s); ctx.lineTo(tx - uy * 4 * s, ty + ux * 4 * s); ctx.lineTo(tx + uy * 4 * s, ty - ux * 4 * s); ctx.closePath(); ctx.fill();
        ctx.fillText(lab, cx + ux * (L + 15 * s), cy + uy * (L + 15 * s));
      }
      ctx.fillStyle = '#ffd96a'; ctx.beginPath(); ctx.arc(cx, cy, 3 * s, 0, TAU); ctx.fill();
      // the tile under the mouse, so a spot can be named by coordinates
      if (this.mouse) {
        const gd = (this.mouse[0] - this.ox) / (HW * this.zm), gs = (this.mouse[1] - this.oy) / (HH * this.zm), gx = Math.floor((gd + gs) / 2), gy = Math.floor((gs - gd) / 2);
        ctx.fillStyle = '#fff'; ctx.font = '12px system-ui, sans-serif'; ctx.fillText('tile ' + gx + ', ' + gy, cx, cy + L + 40 * s);
      }
      ctx.restore();
    }

    // ------------------------------------------------------------------ ground
    // The ground (water, land, cliffs, roads) changes only when the map does, apart from slowly shifting water shades. So it is baked into
    // an offscreen layer a bit bigger than the screen and just blitted each frame; the layer is rebaked when the map, season or zoom change,
    // when the camera drifts past its margin, and a few times a second for the water. Swaying fields and meadows are drawn on top each frame.
    drawGround() {
      const w = this.town.world, N = w.n, W = this.W, H = this.H, zm = this.zm, pal = this.pal;
      if (!CFG.GROUND_CACHE || zm > 3 || this._zmStable < 8) { this._bake = false; return this.drawGroundTiles(); }
      // a cheap fingerprint of everything that decides how the ground looks
      let sig = this.town.buildings.length | 0;
      for (let i = 0; i < w.terrain.length; i++) sig = (Math.imul(sig, 31) + w.terrain[i] + (w.rock[i] > 0 ? 7 : 0) + (w.occ[i] >= 0 ? 13 : 0) + (w.block[i] ? 5 : 0)) | 0;
      const g = pal.grass, key = sig + '|' + zm.toFixed(3) + '|' + W + 'x' + H + '|' + ((g[0] / 2) | 0) + ',' + ((g[1] / 2) | 0) + ',' + ((g[2] / 2) | 0) + '|' + Math.round(pal.snow * 20) + '|' + this.town.clock.season;
      const m = Math.round(0.25 * Math.min(W, H));
      let L = this._ground;
      const drift = L ? Math.max(Math.abs(this.ox - L.ox), Math.abs(this.oy - L.oy)) : 1e9;
      if (!L || L.key !== key || drift > m * 0.85 || this.t - L.t > 0.45) {
        if (!L) L = this._ground = { canvas: document.createElement('canvas'), key: '', ox: 0, oy: 0, t: 0, m: 0 };
        const cw = W + 2 * m, ch = H + 2 * m;
        if (L.canvas.width !== cw || L.canvas.height !== ch) { L.canvas.width = cw; L.canvas.height = ch; }
        const keep = [this.ctx, this.ox, this.oy, this.W, this.H];
        this.ctx = L.canvas.getContext('2d'); this.ox += m; this.oy += m; this.W = cw; this.H = ch; this._bake = true;
        try { this.drawGroundTiles(); } finally { this.ctx = keep[0]; this.ox = keep[1]; this.oy = keep[2]; this.W = keep[3]; this.H = keep[4]; this._bake = false; }
        L.key = key; L.ox = this.ox; L.oy = this.oy; L.t = this.t; L.m = m;
      }
      this.ctx.drawImage(L.canvas, Math.round(-L.m + (this.ox - L.ox)), Math.round(-L.m + (this.oy - L.oy)));
      this.drawGroundDynamic();
    }

    // the animated bits of the ground: wheat and pasture, and the meadows of long grass and flowers
    drawGroundDynamic() {
      const ctx = this.ctx, w = this.town.world, N = w.n, W = this.W, H = this.H, zm = this.zm, hw = HW * zm, hh = HH * zm;
      const meadows = this._mlist || (this._mlist = []); let mn = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x, tr = w.terrain[i];
        if (tr !== T.FIELD && !(w.meadow[i] && tr === T.GRASS)) continue;
        const cx = (x - y) * hw + this.ox, cy = (x + y) * hh + this.oy;
        if (cx < -hw - 4 || cx > W + hw + 4 || cy < -2 * hh - 16 * zm || cy > H + 4) continue;
        if (tr === T.FIELD) this.drawFieldTile(x, y, cx, cy, hw, hh);
        else if (w.occ[i] < 0 && !w.block[i]) { meadows[mn++] = x; meadows[mn++] = y; meadows[mn++] = i; meadows[mn++] = cx; meadows[mn++] = cy; }
      }
      if (!mn) return;
      ctx.strokeStyle = this.meadowBladeStyle(); ctx.lineWidth = Math.max(1, zm * 0.9); ctx.beginPath();   // every blade of every visible meadow in one stroke
      for (let k = 0; k < mn; k += 5) this.drawMeadowTile(meadows[k], meadows[k + 1], meadows[k + 2], meadows[k + 3], meadows[k + 4], hw, hh, 1);
      ctx.stroke();
    }

    drawGroundTiles() {
      const ctx = this.ctx, town = this.town, w = town.world, N = w.n, zm = this.zm, pal = this.pal;
      const W = this.W, H = this.H, t = this.t;
      const hw = HW * zm, hh = HH * zm, depth = 9 * zm;
      const sn = pal.snow;
      const g = pal.grass;
      const grass = [], road = [], plaza = [], field = [], stone = [];
      for (let v = 0; v < 5; v++) {
        const f = 0.955 + v * 0.02;
        grass.push(sh(g, f));
        road.push(sh(mixc([186, 160, 118], [214, 214, 220], sn * 0.55), f));
        stone.push(sh(mixc([124, 122, 116], [212, 216, 224], sn * 0.7), f));   // bare rocky ground under boulders
        plaza.push(sh(mixc([204, 184, 148], [222, 222, 228], sn * 0.5), f));
        field.push(sh(mixc([136, 98, 64], [200, 205, 214], sn * 0.6), f));
      }
      const waterC = ['rgb(60,132,186)', 'rgb(66,140,194)', 'rgb(72,148,200)', 'rgb(80,156,206)'];
      const shallowC = ['rgb(96,176,206)', 'rgb(104,184,212)'];
      ctx.fillStyle = 'rgb(66,140,192)'; ctx.fillRect(0, 0, W, H);
      const cliffL = sh(mixc([138, 104, 74], [170, 170, 180], sn * 0.5), 1), cliffR = sh(mixc([138, 104, 74], [170, 170, 180], sn * 0.5), 0.74);
      const sunk = 6 * zm;
      const rows = [];

      // water first
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x;
        if (w.terrain[i] !== T.WATER) continue;
        const cx = (x - y) * hw + this.ox, cy = (x + y) * hh + this.oy + sunk;
        if (cx < -hw - 4 || cx > W + hw + 4 || cy < -2 * hh - 4 || cy > H + 4) continue;
        const land = (x + 1 < N && w.terrain[i + 1] !== T.WATER) || (x > 0 && w.terrain[i - 1] !== T.WATER) ||
          (y + 1 < N && w.terrain[i + N] !== T.WATER) || (y > 0 && w.terrain[i - N] !== T.WATER);
        const wv = Math.floor((Math.sin(t * 1.1 + x * 0.7 + y * 0.5) + 1) * 1.99);
        ctx.fillStyle = land ? shallowC[wv & 1] : waterC[wv];
        ctx.beginPath(); ctx.moveTo(cx, cy - 0.6); ctx.lineTo(cx + hw + 0.6, cy + hh); ctx.lineTo(cx, cy + 2 * hh + 0.6); ctx.lineTo(cx - hw - 0.6, cy + hh); ctx.closePath(); ctx.fill();
      }

      // broad patches of darker grass: a low-frequency noise map, quantised to a few shades, cached per world
      if (this._toneFor !== w) {
        const n2 = w.n, tn = new Uint8Array(n2 * n2), sd = w.seed;
        for (let yy = 0; yy < n2; yy++) for (let xx = 0; xx < n2; xx++) {
          const v = TF.fbm(xx * 0.055 + 31, yy * 0.055 + 77, sd + 55);
          tn[yy * n2 + xx] = v > 0.52 ? Math.min(4, 1 + Math.floor((v - 0.52) / 0.045)) : 0;
        }
        this._tone = tn; this._toneFor = w;
      }
      const tone = this._tone;
      // land + cliffs
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x, tr = w.terrain[i];
        if (tr === T.WATER) continue;
        const cx = (x - y) * hw + this.ox, cy = (x + y) * hh + this.oy;
        if (cx < -hw - 4 || cx > W + hw + 4 || cy < -2 * hh - depth - 4 || cy > H + 4) continue;
        const v = w.vari[i];
        ctx.fillStyle = tr === T.GRASS && w.rock[i] > 0 ? stone[v] : tr === T.GRASS ? grass[v] : tr === T.ROAD ? road[v] : tr === T.PLAZA ? plaza[v] : (tr === T.FIELD && this.isPasture(i)) ? grass[(v + 2) % 5] : field[v];
        ctx.beginPath(); ctx.moveTo(cx, cy - 0.6); ctx.lineTo(cx + hw + 0.6, cy + hh); ctx.lineTo(cx, cy + 2 * hh + 0.6); ctx.lineTo(cx - hw - 0.6, cy + hh); ctx.closePath(); ctx.fill();
        if (tr === T.GRASS && !w.rock[i]) { const dk = tone[i]; if (dk > 0) { ctx.fillStyle = 'rgba(14,50,28,' + (dk * 0.07 * (1 - sn * 0.8)).toFixed(3) + ')'; ctx.beginPath(); ctx.moveTo(cx, cy - 0.6); ctx.lineTo(cx + hw + 0.6, cy + hh); ctx.lineTo(cx, cy + 2 * hh + 0.6); ctx.lineTo(cx - hw - 0.6, cy + hh); ctx.closePath(); ctx.fill(); } }
        if (x + 1 >= N || w.terrain[i + 1] === T.WATER) {
          ctx.fillStyle = cliffR; ctx.beginPath(); ctx.moveTo(cx + hw, cy + hh); ctx.lineTo(cx, cy + 2 * hh); ctx.lineTo(cx, cy + 2 * hh + depth); ctx.lineTo(cx + hw, cy + hh + depth); ctx.closePath(); ctx.fill();
        }
        if (y + 1 >= N || w.terrain[i + N] === T.WATER) {
          ctx.fillStyle = cliffL; ctx.beginPath(); ctx.moveTo(cx - hw, cy + hh); ctx.lineTo(cx, cy + 2 * hh); ctx.lineTo(cx, cy + 2 * hh + depth); ctx.lineTo(cx - hw, cy + hh + depth); ctx.closePath(); ctx.fill();
        }
        if (tr === T.FIELD) { if (!this._bake) this.drawFieldTile(x, y, cx, cy, hw, hh); }   // fields and meadows sway, so a cached ground leaves them to drawGroundDynamic
        else if (w.meadow[i] && tr === T.GRASS && w.occ[i] < 0 && !w.block[i]) this.drawMeadowTile(x, y, i, cx, cy, hw, hh, this._bake ? 0 : 2);
        else if (tr === T.GRASS && (v === 0 || v === 4) && sn < 0.5 && ((x * 7 + y * 13) & 3) === 0) {
          // little grass tufts
          ctx.strokeStyle = sh(g, 0.78); ctx.lineWidth = Math.max(1, zm * 0.7); ctx.beginPath();
          ctx.moveTo(cx - hw * 0.1, cy + hh); ctx.lineTo(cx - hw * 0.14, cy + hh - 3 * zm);
          ctx.moveTo(cx + hw * 0.05, cy + hh); ctx.lineTo(cx + hw * 0.08, cy + hh - 3.5 * zm);
          ctx.stroke();
        }
      }
    }

    // a tile of long grass or wildflowers: a lusher tint, swaying blades, and (in the warm months) little blooms.
    // pass 0 = the still parts (tint and blooms, baked into the cached ground); 1 = just the blades, appended to the caller's path; 2 = everything.
    meadowBladeStyle() {
      const pal = this.pal, g = pal.grass, season = this.town.clock.season;
      return pal.snow > 0.4 ? 'rgba(210,218,226,0.9)' : season === 2 ? 'rgb(150,150,70)' : season === 3 ? 'rgb(150,140,100)' : 'rgb(' + ((g[0] * 0.82) | 0) + ',' + ((g[1] * 0.92) | 0) + ',' + ((g[2] * 0.7) | 0) + ')';
    }

    drawMeadowTile(x, y, i, cx, cy, hw, hh, pass) {
      const ctx = this.ctx, w = this.town.world, zm = this.zm, pal = this.pal, kind = w.meadow[i], sn = pal.snow, wind = this.wx.wind, t = this.t;
      const season = this.town.clock.season, bloom = kind === 2 && sn < 0.4 && season < 2 ? 1 : (kind === 2 && sn < 0.4 && season === 2 ? 0.35 : 0);
      const still = pass !== 1, blades = pass !== 0;
      if (still) {
        ctx.fillStyle = sn > 0.4 ? 'rgba(235,240,245,0.35)' : kind === 2 ? 'rgba(120,190,80,0.22)' : 'rgba(80,150,60,0.28)';
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + hw, cy + hh); ctx.lineTo(cx, cy + 2 * hh); ctx.lineTo(cx - hw, cy + hh); ctx.closePath(); ctx.fill();
      }
      const n = kind === 1 ? 13 : 20, hs0 = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0;
      if (pass === 2) { ctx.strokeStyle = this.meadowBladeStyle(); ctx.lineWidth = Math.max(1, zm * 0.9); ctx.beginPath(); }
      const tops = [], sf = 1.5 + wind * 2.2, sa = (0.6 + wind * 2) * zm;
      for (let k = 0; k < n; k++) {
        const hs = Math.imul(hs0 ^ Math.imul(k + 1, 2654435761), 1597334677) >>> 0, r1 = (hs & 255) / 255, r2 = ((hs >> 8) & 255) / 255, r3 = ((hs >> 16) & 255) / 255;
        const u = r1 * 0.8 + 0.1, v = r2 * 0.8 + 0.1;          // position inside the diamond
        const bx = cx + (u - v) * hw * 0.92, by = cy + (u + v) * hh * 0.98;
        const ht = (kind === 1 ? 6 + r3 * 5 : 4 + r3 * 3) * zm, sw = pass === 0 ? 0 : Math.sin(t * sf + x * 0.8 + y * 0.6 + k) * sa;
        if (blades) { ctx.moveTo(bx, by); ctx.lineTo(bx + sw, by - ht); if (kind === 1 && r3 > 0.55) { ctx.moveTo(bx + 1.2 * zm, by); ctx.lineTo(bx + 2.6 * zm + sw, by - ht * 0.8); } }
        if (still && bloom && k < 17 && r3 + 0.05 < bloom) tops.push(bx + sw, by - ht, r3, hs);
      }
      if (pass === 2) ctx.stroke();
      if (!tops.length) return;
      const warm = ['#f4d23a', '#f6f0e8', '#e9679a', '#9a6ad8', '#e8503a', '#fb9a3c'], main = (Math.floor(TF.noise2(x * 0.09, y * 0.09, w.seed + 5) * 6)) % 6;
      for (let j = 0; j < tops.length; j += 4) {
        const fx = tops[j], fy = tops[j + 1], pick = tops[j + 3] % 7, col = pick < 4 ? warm[main] : warm[(main + 1 + (pick % 5)) % 6];
        ctx.fillStyle = col; const rr = (1.5 + tops[j + 2] * 0.7) * zm;
        for (let p = 0; p < 5; p++) { const a = p * 1.2566; ctx.beginPath(); ctx.arc(fx + Math.cos(a) * rr * 0.8, fy + Math.sin(a) * rr * 0.55, rr * 0.55, 0, TAU); ctx.fill(); }
        ctx.fillStyle = col === '#f4d23a' ? '#c98a1a' : '#f4d23a'; ctx.beginPath(); ctx.arc(fx, fy, rr * 0.38, 0, TAU); ctx.fill();
      }
    }

    // one tile of ploughed field: ridged soil, then rows of wheat that grow, ripen, get cut and sit under snow with the seasons
    drawFieldTile(x, y, cx, cy, hw, hh) {
      const ctx = this.ctx, w = this.town.world, zm = this.zm, pal = this.pal;
      const b = this.town.buildings[w.occ[y * w.n + x]];
      if (b && b.type === 'dairy') return;   // pasture, not ploughed land
      const sn = pal.snow, rows = 4;
      // ridges and furrows run along the y axis: a light crest and a shaded flank for every row
      ctx.lineWidth = Math.max(1, zm * 1.1);
      for (let k = 0; k < rows; k++) {
        const f = (k + 0.5) / rows, ax = cx + f * hw, ay = cy + f * hh;
        ctx.strokeStyle = sn > 0.4 ? 'rgba(255,255,255,0.6)' : 'rgba(184,140,96,0.5)'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax - hw, ay + hh); ctx.stroke();
        ctx.strokeStyle = 'rgba(58,36,22,0.42)'; ctx.beginPath(); ctx.moveTo(ax + hw * 0.13, ay + hh * 0.13); ctx.lineTo(ax - hw * 0.87, ay + hh * 1.13); ctx.stroke();
      }
      if (!b || b.state !== 'done') return;
      const ch = pal.cropH, wind = this.wx.wind, t = this.t;
      const sway0 = (0.5 + wind * 1.8) * zm, grown = ch > 0.55, ripe = ch > 0.85;
      const col = 'rgb(' + (pal.crop[0] | 0) + ',' + (pal.crop[1] | 0) + ',' + (pal.crop[2] | 0) + ')';
      const heads = [];
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, zm * 1.15); ctx.beginPath();
      for (let k = 0; k < rows; k++) {
        const f = (k + 0.5) / rows;
        for (let j = 0; j < 5; j++) {
          const hs = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(k, 83492791) ^ Math.imul(j, 2654435761)) >>> 0;
          const r1 = (hs & 255) / 255, r2 = ((hs >> 8) & 255) / 255;
          const gx = x + f + (r1 - 0.5) * 0.05, gy = y + (j + 0.5) / 5 + (r2 - 0.5) * 0.08;
          const X = this.px(gx, gy), Y = this.py(gx, gy, 0), hgt = (1.6 + 7.8 * ch) * zm * (0.85 + r1 * 0.3);
          const sw = Math.sin(t * (1.6 + wind * 2) + x * 0.7 + y * 1.1 + j * 0.9 + k) * sway0 * (ch > 0.2 ? 1 : 0.3);
          ctx.moveTo(X, Y); ctx.lineTo(X + sw, Y - hgt);
          if (grown) { ctx.moveTo(X, Y - hgt * 0.4); ctx.lineTo(X + ((j + k) % 2 ? 2.4 : -2.4) * zm + sw * 0.4, Y - hgt * 0.68); }   // blade
          if (ripe) heads.push(X + sw, Y - hgt, r2);
        }
      }
      ctx.stroke();
      for (let h2 = 0; h2 < heads.length; h2 += 3) { // golden ears of grain with fine awns
        const hx = heads[h2], hy = heads[h2 + 1];
        ctx.fillStyle = heads[h2 + 2] > 0.5 ? '#ebc44e' : '#d8ae3c';
        ctx.beginPath(); ctx.ellipse(hx, hy - 1.4 * zm, 0.95 * zm, 2.3 * zm, 0.12, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(244,222,140,0.8)'; ctx.lineWidth = 0.5 * zm; ctx.beginPath(); ctx.moveTo(hx, hy - 3.4 * zm); ctx.lineTo(hx + 0.6 * zm, hy - 5.4 * zm); ctx.stroke();
      }
      // at harvest time sheaves stand in stooks across the field
      if (ch > 0.95 && sn < 0.2 && (x * 13 + y * 7) % 5 === 0) {
        const X = cx - hw * 0.2, Y = cy + hh * 1.15;
        for (const a of [-1, 0, 1]) {
          ctx.fillStyle = a === 0 ? '#e0b83e' : '#cda534'; ctx.beginPath();
          ctx.moveTo(X + a * 2.6 * zm - 1.8 * zm, Y); ctx.lineTo(X + a * 0.9 * zm, Y - 10 * zm); ctx.lineTo(X + a * 2.6 * zm + 1.8 * zm, Y); ctx.closePath(); ctx.fill();
        }
        ctx.strokeStyle = '#8a6a2a'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); ctx.moveTo(X - 2.2 * zm, Y - 4 * zm); ctx.lineTo(X + 2.2 * zm, Y - 4 * zm); ctx.stroke();
      }
    }

    // ------------------------------------------------------------------ entities
    add(k, type, a) {
      let e = this.pool[this.pn];
      if (!e) e = this.pool[this.pn] = { k: 0, t: 0, a: null };
      this.pn++; e.k = k; e.t = type; e.a = a; this.ents.push(e);
    }

    collect() {
      const town = this.town, w = town.world, N = w.n, W = this.W, H = this.H, zm = this.zm;
      this.ents.length = 0; this.pn = 0;
      const mx = 90 * zm, mt = 120 * zm;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x;
        if (w.hgt[i] > 0) {
          const hx = (x - y) * HW * zm + this.ox, hy = (x + y + 1) * HH * zm + this.oy;
          if (hx > -mx && hx < W + mx && hy > -mt && hy < H + mt) this.add(x + y + 0.9, 6, i);
        }
        if (!w.tree[i] && !w.rock[i] && !w.bush[i]) continue;
        const sx = (x - y) * HW * zm + this.ox, sy = (x + y + 1) * HH * zm + this.oy;
        if (sx < -mx || sx > W + mx || sy < -20 || sy > H + mt) continue;
        this.add(x + y + 1, w.tree[i] ? 0 : w.rock[i] ? 1 : 7, i);
      }
      for (const b of town.buildings) this.add(b.x + b.w / 2 + b.y + b.h / 2, 2, b);
      for (const n of town.npcs) if (!n.hidden) this.add(n.x + n.y + 0.02, 3, n);
      if (town.dock) this.add(town.dock.x + town.dock.y + 1.2, 9, town.dock);
      for (const bt of town.boats) this.add(bt.x + bt.y + 0.6, 8, bt);
      for (const fb of town.fishBoats) this.add(fb.x + fb.y + 0.6, 8, fb);
      for (const bd of town.buildings) if (bd.type === 'boatyard' && bd.state === 'done' && bd.pier) this.add(bd.pier.x + bd.pier.y + 1.2, 9, bd.pier);
      for (const an of town.animals) this.add(an.x + an.y + 0.02, 10, an);
      for (const cc of town.carcasses) this.add(cc.x + cc.y, 11, cc);
      for (const bd of town.buildings) if (bd.type === 'dairy' && bd.state === 'done') { this.ensureCows(bd); this.stepCows(bd, this.dtFrame || 0.016); for (const cw of bd.cows) this.add(cw.x + cw.y + 0.02, 12, cw); }
      this.add(town.fire.x + town.fire.y + 1, 4, town.fire);
      // each log is cut into short pieces that sort separately, so a villager walking along or across it is drawn in front of the near
      // half and behind the far half, instead of the whole log flipping at once. Keys sit a little low so villagers on the log read as on top.
      for (let k = 0; k < 2; k++) {
        const g = this.fireSeatGeom(town.fire, k);
        for (let sg2 = 0; sg2 < 6; sg2++) { const m = (sg2 + 0.5) / 6; this.add(g[0] + (g[2] - g[0]) * m + g[1] + (g[3] - g[1]) * m - 0.3, 13, { f: town.fire, k, s: sg2 }); }
      }
      for (const l of town.lamps) this.add(l.x + l.y + 1, 5, l);
      this.ents.sort((a, b) => a.k - b.k);
    }

    drawEnt(e) {
      switch (e.t) {
        case 0: this.drawTree(e.a); if (this.town.treeFires.size && this.town.treeFires.has(e.a)) this.treeBlaze(e.a); break;
        case 1: this.drawRock(e.a); break;
        case 2: this.drawBuilding(e.a); break;
        case 3: this.drawNPC(e.a); break;
        case 4: this.drawFire(e.a); break;
        case 13: this.drawFireSeat(e.a.f, e.a.k, e.a.s); break;
        case 5: this.drawLamp(e.a); break;
        case 6: this.drawHill(e.a); break;
        case 7: this.drawBush(e.a); break;
        case 8: this.drawBoat(e.a); break;
        case 9: this.drawPier(e.a); break;
        case 10: this.drawAnimal(e.a); break;
        case 11: this.drawCarcass(e.a); break;
        case 12: this.drawCow(e.a); break;
      }
    }

    drawTree(i) {
      const ctx = this.ctx, w = this.town.world, N = w.n, zm = this.zm, pal = this.pal;
      const x = i % N, y = (i / N) | 0, s = w.tree[i], kind = w.kind[i];
      const sc = [0, 0.4, 0.7, 1][s] * (0.9 + (w.vari[i] % 3) * 0.07) * TS;
      const cx = this.px(x + 0.5, y + 0.5), cy = this.py(x + 0.5, y + 0.5, w.hgt[i] * LV);
      const wind = this.wx.wind;
      const sway = (Math.sin(this.t * (1.3 + wind * 2.2) + x * 0.7 + y * 0.3) * 1.1 + wind * 1.6) * (1 + wind * 2.2) * zm * sc;
      ctx.fillStyle = '#6a4a2e'; ctx.fillRect(cx - 1.5 * zm * sc, cy - 9 * zm * sc, 3 * zm * sc, 9 * zm * sc);
      const sn = pal.snow;
      if (kind === 0 || kind === 2) { // conifer
        const col = pal.pine;
        for (let k = 0; k < 3; k++) {
          const by = cy - (5 + k * 8) * zm * sc, wd = (13 - k * 3.2) * zm * sc, ht = 14 * zm * sc, off = sway * (k + 1) / 3;
          ctx.fillStyle = sh(col, 0.78 + k * 0.14);
          ctx.beginPath(); ctx.moveTo(cx + off, by - ht); ctx.lineTo(cx + wd + off * 0.3, by); ctx.lineTo(cx - wd + off * 0.3, by); ctx.closePath(); ctx.fill();
          if (sn > 0.3) {
            ctx.fillStyle = 'rgba(244,248,252,' + (sn * 0.85) + ')';
            ctx.beginPath(); ctx.moveTo(cx + off, by - ht); ctx.lineTo(cx + wd * 0.55 + off * 0.3, by - ht * 0.45); ctx.lineTo(cx - wd * 0.55 + off * 0.3, by - ht * 0.45); ctx.closePath(); ctx.fill();
          }
        }
      } else { // broadleaf
        const col = pal.leaf;
        const blobs = [[-4.5, -17, 7.5, 0.82], [4.5, -17, 7, 0.9], [0, -23, 8.5, 1.05], [0, -14, 8.5, 0.78]];
        for (const b of blobs) {
          ctx.fillStyle = sh(col, b[3]);
          ctx.beginPath(); ctx.arc(cx + b[0] * zm * sc + sway * (-b[1] / 24), cy + b[1] * zm * sc, b[2] * zm * sc, 0, TAU); ctx.fill();
        }
        if (sn > 0.3) {
          ctx.fillStyle = 'rgba(244,248,252,' + (sn * 0.8) + ')';
          ctx.beginPath(); ctx.ellipse(cx + sway, cy - 28 * zm * sc, 6 * zm * sc, 2.6 * zm * sc, 0, 0, TAU); ctx.fill();
        }
      }
    }

    // a cluster of faceted boulders: lit top, mid left face, dark right face, cracks, moss, and pebbles at the base.
    // The cluster grows with the amount of stone left in the tile and shrinks as it is quarried.
    drawRock(i) {
      const ctx = this.ctx, w = this.town.world, N = w.n, zm = this.zm;
      const x = i % N, y = (i / N) | 0, amt = w.rock[i];
      const cx = this.px(x + 0.5, y + 0.5), cy = this.py(x + 0.5, y + 0.5, w.hgt[i] * LV);
      const snow = this.pal.snow;
      let sd = (Math.imul(i + 1, 2654435761)) >>> 0;
      const rnd = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
      const grow = 0.55 + Math.min(amt, 20) * 0.035;
      // pebbles scattered around the base
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = sh([146, 144, 138], 0.75 + rnd() * 0.35);
        ctx.beginPath(); ctx.ellipse(cx + (rnd() - 0.5) * 26 * zm * grow, cy + (rnd() - 0.3) * 6 * zm, (0.9 + rnd() * 1.3) * zm, (0.6 + rnd() * 0.7) * zm, 0, 0, TAU); ctx.fill();
      }
      const boulders = [[0, 0, 1]];
      if (amt > 5) boulders.push([-10 * grow, 2.2, 0.55 + rnd() * 0.12]);
      if (amt > 11) boulders.push([9 * grow, 3, 0.5 + rnd() * 0.12]);
      boulders.sort((p, q) => p[1] - q[1]);
      for (const [dx, dy, bs] of boulders) {
        const s2 = bs * grow * zm, X = cx + dx * zm, Y = cy + dy * zm, tone = 0.92 + rnd() * 0.16;
        const j = () => (rnd() - 0.5) * 2.2;
        // silhouette vertices, jittered so no two boulders match
        const A = [-10 + j(), 0 + j() * 0.4], B = [-8 + j(), -8 + j()], C = [-2 + j(), -14 + j()], D = [6 + j(), -12 + j()], E = [10 + j(), -4 + j()], F = [8 + j(), 2 + j() * 0.4], G = [-4 + j(), 3.2], M = [1 + j() * 0.5, -5 + j() * 0.5];
        const P = (p) => [X + p[0] * s2, Y + p[1] * s2];
        const poly = (pts, fill) => { ctx.beginPath(); pts.forEach((p, k) => { const q = P(p); k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
        const base = [138, 140, 148];
        poly([A, B, C, D, E, F, G], sh(base, 0.7 * tone));                 // body in shade
        poly([A, B, M, G], sh(base, 0.82 * tone));                          // left face
        poly([M, D, E, F, G], sh(base, 0.58 * tone));                       // dark right face
        poly([B, C, D, M], sh(base, 1.18 * tone));                          // lit top
        // lit edge and a soft highlight on the top facet
        ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); const c0 = P(B), c1 = P(C), c2 = P(D); ctx.moveTo(c0[0], c0[1]); ctx.lineTo(c1[0], c1[1]); ctx.lineTo(c2[0], c2[1]); ctx.stroke();
        // cracks
        ctx.strokeStyle = 'rgba(34,34,42,0.55)'; ctx.lineWidth = 0.8 * zm; ctx.beginPath();
        const k0 = P([M[0] + 1, M[1] + 1]), k1 = P([M[0] + 3.5, M[1] + 5]), k2 = P([M[0] + 2.5, M[1] + 8.5]); ctx.moveTo(k0[0], k0[1]); ctx.lineTo(k1[0], k1[1]); ctx.lineTo(k2[0], k2[1]);
        const l0 = P([-5, -3]), l1 = P([-2.5, -0.5]); ctx.moveTo(l0[0], l0[1]); ctx.lineTo(l1[0], l1[1]);
        ctx.stroke();
        // mineral flecks on the dark face
        ctx.fillStyle = 'rgba(190,200,215,0.5)';
        for (let k = 0; k < 3; k++) { const f = P([3 + rnd() * 5, -2 + rnd() * 4]); ctx.fillRect(f[0], f[1], 0.9 * zm, 0.9 * zm); }
        // moss clinging to the top in mild weather, snow in winter
        if (snow < 0.3 && rnd() < 0.7) { ctx.fillStyle = 'rgba(86,126,62,0.55)'; const m = P([-3.5, -10]); ctx.beginPath(); ctx.ellipse(m[0], m[1], 3.2 * s2 / zm * zm * 0.5, 1.6 * s2 / zm * zm * 0.5, -0.3, 0, TAU); ctx.fill(); }
        if (snow > 0.3) { ctx.fillStyle = 'rgba(244,248,252,' + snow * 0.88 + ')'; poly([B, C, D, [M[0] + 1, M[1] - 2]], 'rgba(244,248,252,' + snow * 0.88 + ')'); }
        // ground contact shadow
        ctx.fillStyle = 'rgba(20,20,28,0.18)'; ctx.beginPath(); ctx.ellipse(X + 2 * s2, Y + 3 * s2, 9 * s2, 2.4 * s2, 0, 0, TAU); ctx.fill();
      }
    }

    // ------------------------------------------------------------------ sun & cast shadows
    // The sun climbs from 06:00 to 19:00. Shadows point away from it: long and to the left in the
    // morning, short at noon, long and to the right at dusk. Overcast days make them faint and soft.
    updateSun(hour, cloud) {
      const ss = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
      const t = (hour - 6) / 13, up = t > 0 && t < 1;
      const elev = up ? Math.sin(Math.PI * t) : 0;
      const dw = ss(0, 0.12, elev);
      const Ls = Math.min(3.4, 1 / Math.tan(0.1 + elev * 0.95));
      const sdx = up ? 2 * t - 1 : 0, sdy = up ? 0.3 - 0.75 * elev : 0;
      const alpha = 0.36 * ss(0, 0.38, elev) * (1 - 0.82 * cloud) + 0.1 * (1 - dw) * (1 - cloud * 0.6); // sun + faint moonlight
      this.sun = {
        alpha, L: lerp(1.7, Ls, dw), dx: lerp(0.55, sdx, dw), dy: lerp(-0.1, sdy, dw) * 0.55,
        soft: clamp((1 - elev) * 1.2 + cloud * 0.8, 0.15, 1.6), elev,
      };
    }

    hull(pts) {
      pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], hi = [];
      for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
      hi.pop(); lo.pop();
      return lo.concat(hi);
    }

    fillShape(pts) {
      const c = this.sctx; c.beginPath();
      for (let i = 0; i < pts.length; i++) i ? c.lineTo(pts[i][0], pts[i][1]) : c.moveTo(pts[i][0], pts[i][1]);
      c.closePath(); c.fill(); c.stroke();
    }

    // shadow of a roofed box: footprint swept along the shadow vector up to the wall height, plus the ridge/apex
    cast(x, y, w, d, hWall, hPeak, ridge) {
      const s = this.sun, zm = this.zm;
      const P = (gx, gy) => [this.px(gx, gy), this.py(gx, gy, 0)];
      const base = [P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)];
      const pts = base.slice();
      const o1 = [s.dx * s.L * hWall * zm, s.dy * s.L * hWall * zm];
      for (const p of base) pts.push([p[0] + o1[0], p[1] + o1[1]]);
      if (hPeak > hWall) {
        const o2 = [s.dx * s.L * hPeak * zm, s.dy * s.L * hPeak * zm];
        const rp = ridge === 'x' ? [P(x, y + d / 2), P(x + w, y + d / 2)] : ridge === 'y' ? [P(x + w / 2, y), P(x + w / 2, y + d)] : [P(x + w / 2, y + d / 2)];
        for (const p of rp) pts.push([p[0] + o2[0], p[1] + o2[1]]);
      }
      this.fillShape(this.hull(pts));
    }

    // shadow of a thin/small thing (villager, lamp post, boulder): stretched ellipse along the shadow vector
    blob(gx, gy, h, r, ez) {
      const c = this.sctx, s = this.sun, zm = this.zm;
      const X = this.px(gx, gy), Y = this.py(gx, gy, ez || 0);
      const ox = s.dx * s.L * h * zm, oy = s.dy * s.L * h * zm, len = Math.hypot(ox, oy);
      c.beginPath(); c.ellipse(X + ox / 2, Y + oy / 2, len / 2 + r * zm, r * zm * 0.5, Math.atan2(oy, ox), 0, TAU); c.fill(); c.stroke();
    }

    // conifers throw a long pointed shadow made of three stacked cone tiers, not a round crown
    pineShadow(gx, gy, sc, ez) {
      const c = this.sctx, s = this.sun, zm = this.zm;
      const X = this.px(gx, gy), Y = this.py(gx, gy, ez);
      const ux = s.dx * s.L * zm * sc, uy = s.dy * s.L * zm * sc, len = Math.hypot(ux, uy) || 1, nx = -uy / len, ny = ux / len;
      c.beginPath(); c.moveTo(X, Y); c.lineTo(X + ux * 6, Y + uy * 6); c.lineWidth = Math.max(1, 2 * zm * sc); c.stroke();
      for (let k = 0; k < 3; k++) {
        const hb = 5 + k * 8, hw = (13 - k * 3.2) * sc * zm * 0.85, ht = hb + 14;
        const bx = X + ux * hb, by = Y + uy * hb;
        c.beginPath(); c.moveTo(X + ux * ht, Y + uy * ht); c.lineTo(bx + nx * hw, by + ny * hw); c.lineTo(bx - nx * hw, by - ny * hw); c.closePath(); c.fill();
      }
    }

    treeShadow(gx, gy, sc, ht, ez) {
      const c = this.sctx, s = this.sun, zm = this.zm;
      const X = this.px(gx, gy), Y = this.py(gx, gy, ez);
      const h = ht * sc, ox = s.dx * s.L * h * zm, oy = s.dy * s.L * h * zm, cr = 9.5 * sc * zm;
      const len = Math.hypot(ox, oy) || 1, nx = -oy / len, ny = ox / len, tw = cr * 0.4;
      c.beginPath();
      c.moveTo(X + nx * tw * 0.3, Y + ny * tw * 0.3); c.lineTo(X + ox + nx * tw, Y + oy + ny * tw);
      c.lineTo(X + ox - nx * tw, Y + oy - ny * tw); c.lineTo(X - nx * tw * 0.3, Y - ny * tw * 0.3); c.closePath(); c.fill();
      // the crown is four overlapping blobs, so its shadow is a lumpy cluster too (same layout as drawTree)
      for (const k of [[-4.5, 17, 7.5], [4.5, 17, 7], [0, 23, 8.5], [0, 14, 8.5]]) {
        const f = k[1] / 28, bx = X + ox * f + k[0] * sc * zm, by = Y + oy * f + k[0] * 0.25 * sc * zm, r = k[2] * 0.95 * sc * zm;
        c.beginPath(); c.ellipse(bx, by, r, r * 0.58, 0, 0, TAU); c.fill(); c.stroke();
      }
      c.beginPath(); c.ellipse(X, Y, 4.5 * sc * zm, 2 * sc * zm, 0, 0, TAU); c.fill();
    }

    buildingShadow(b) {
      const d = b.def;
      if (b.state === 'gone' || b.state === 'ruin') return;
      if (b.state === 'site') { const f = Math.min(1, b.progress / d.work); this.cast(b.x, b.y, b.w, b.h, Math.max(3, (d.wallH || 14) * f), Math.max(3, (d.wallH || 14) * f), null); return; }
      switch (b.type) {
        case 'farm': return;
        case 'well': return this.cast(b.x + 0.2, b.y + 0.2, 0.6, 0.6, 30, 33, null);
        case 'market': return this.cast(b.x + 0.1, b.y + 0.1, b.w - 0.2, 0.9, 24, 24, null);
        case 'windmill': return this.cast(b.x + 0.3, b.y + 0.3, b.w - 0.6, b.h - 0.6, d.wallH, d.wallH + d.roofH, 'apex');
        case 'townhall': this.cast(b.x, b.y, b.w, b.h, d.wallH, d.wallH + d.roofH, 'x'); return this.cast(b.x + 1, b.y + 1, 1, 1, d.wallH + 30, d.wallH + 46, 'apex');
        default: return this.cast(b.x, b.y, b.w, b.h, d.wallH, d.wallH + d.roofH, d.ridge);
      }
    }

    // all shadows go onto an offscreen layer first so overlaps don't stack darker, then are blended once
    drawShadows() {
      const s = this.sun;
      if (s.alpha < 0.015) return;
      const ctx = this.ctx, W = this.W, H = this.H, zm = this.zm, w = this.town.world, N = w.n;
      if (!this.shLayer || this.shLayer.width !== W || this.shLayer.height !== H) {
        this.shLayer = document.createElement('canvas'); this.shLayer.width = W; this.shLayer.height = H;
        this.sctx = this.shLayer.getContext('2d');
      }
      const c = this.sctx;
      c.clearRect(0, 0, W, H);
      c.fillStyle = c.strokeStyle = '#10142c'; c.lineWidth = Math.max(0.5, s.soft * 1.4 * zm); c.lineJoin = 'round';
      for (const e of this.ents) {
        switch (e.t) {
          case 0: { const i = e.a, st = w.tree[i], sc = [0, 0.4, 0.7, 1][st] * (0.9 + (w.vari[i] % 3) * 0.07) * TS; if (w.kind[i] === 1) this.treeShadow((i % N) + 0.5, ((i / N) | 0) + 0.5, sc, 25, w.hgt[i] * LV); else this.pineShadow((i % N) + 0.5, ((i / N) | 0) + 0.5, sc, w.hgt[i] * LV); break; }
          case 1: { const i = e.a, sc = 0.55 + Math.min(w.rock[i], 20) * 0.035; this.blob((i % N) + 0.5, ((i / N) | 0) + 0.5, 10 * sc, 8 * sc, w.hgt[i] * LV); break; }
          case 2: this.buildingShadow(e.a); break;
          case 7: this.blob((e.a % N) + 0.5, ((e.a / N) | 0) + 0.5, 6, 5, 0); break;
          case 3: this.blob(e.a.x, e.a.y, 15, 1.9, 0); break;
          case 10: this.blob(e.a.x, e.a.y, e.a.kind === 'deer' ? 13 : 9, 4.5, 0); break;
          case 12: this.blob(e.a.x, e.a.y, 11, 5, 0); break;
          case 5: this.blob(e.a.x + 0.5, e.a.y + 0.5, 30, 1.5, 0); break;
        }
      }
      ctx.globalAlpha = s.alpha;
      const blur = 'filter' in ctx && s.soft > 0.35;
      if (blur) ctx.filter = 'blur(' + (s.soft * 1.1 * this.dpr).toFixed(1) + 'px)';
      ctx.drawImage(this.shLayer, 0, 0);
      if (blur) ctx.filter = 'none';
      ctx.globalAlpha = 1;
    }

    // ------------------------------------------------------------------ bushes, jetty, boat
    drawBush(i) {
      const ctx = this.ctx, w = this.town.world, N = w.n, zm = this.zm, x = i % N, y = (i / N) | 0, ripe = w.bush[i] === 2;
      const cx = this.px(x + 0.5 + (w.vari[i] - 2) * 0.05, y + 0.5), cy = this.py(x + 0.5, y + 0.5, 0);
      const base = mixc(this.pal.leaf, this.pal.pine, 0.4), k = ripe ? 1 : 0.8;
      const sway = Math.sin(this.t * (1.6 + this.wx.wind * 2) + x + y) * 0.6 * zm * (1 + this.wx.wind * 2);
      for (const [dx, dy, r, lum] of [[-4.5, -4, 5.6, 0.78], [4.5, -4, 5.2, 0.86], [0, -7.5, 5.8, 1.0], [0, -3, 6.2, 0.9]]) {
        ctx.fillStyle = sh(base, lum * k); ctx.beginPath(); ctx.arc(cx + dx * zm + sway * (-dy / 8), cy + dy * zm, r * zm, 0, TAU); ctx.fill();
      }
      if (ripe) {
        ctx.fillStyle = '#b8286a';
        for (let b = 0; b < 6; b++) {
          const a = (b * 2.1 + w.vari[i]) % 6.28, rr = 3 + (b % 3) * 1.6;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr * zm * 1.1 + sway * 0.4, cy - (4.5 + Math.sin(a) * 2.2 + (b % 2) * 2) * zm, 1.15 * zm, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(cx - 2.5 * zm, cy - 8 * zm, 0.5 * zm, 0, TAU); ctx.fill();
      }
      if (this.pal.snow > 0.3) { ctx.fillStyle = 'rgba(244,248,252,' + this.pal.snow * 0.85 + ')'; ctx.beginPath(); ctx.ellipse(cx + sway, cy - 11 * zm, 4.5 * zm, 1.8 * zm, 0, 0, TAU); ctx.fill(); }
    }

    drawPier(d) {
      const ctx = this.ctx, zm = this.zm;
      const px = -d.dy * 0.28, py = d.dx * 0.28; // half-width perpendicular to the pier
      const ax = d.x + 0.5 + d.dx * 0.15, ay = d.y + 0.5 + d.dy * 0.15, ex = d.x + 0.5 + d.dx * 1.55, ey = d.y + 0.5 + d.dy * 1.55;
      const z = -1;
      // wooden skirt down to the water, then the deck
      this.poly('#6b4a2c', [ax + px, ay + py, z, ex + px, ey + py, z, ex + px, ey + py, -9, ax + px, ay + py, -9]);
      this.poly('#7b5733', [ax - px, ay - py, z, ex - px, ey - py, z, ex - px, ey - py, -9, ax - px, ay - py, -9]);
      this.poly('#b58a55', [ax + px, ay + py, z, ex + px, ey + py, z, ex - px, ey - py, z, ax - px, ay - py, z]);
      for (let k = 1; k < 6; k++) { const f = k / 6, qx = ax + (ex - ax) * f, qy = ay + (ey - ay) * f; this.line('rgba(70,44,22,0.45)', 0.8, [qx + px, qy + py, z, qx - px, qy - py, z]); }
      for (const s of [-1, 1]) this.box(ex + px * s - 0.04, ey + py * s - 0.04, 0.08, 0.08, -9, 4, '#5a3d22');
    }

    // ------------------------------------------------------------------ wildlife
    drawAnimal(a) {
      const ctx = this.ctx, zm = this.zm * 1.35, X = this.px(a.x, a.y), Y0 = this.py(a.x, a.y, 0), f = a.face;
      const run = a.state === 'flee' || a.state === 'chase';
      const ph = a.bob * (run ? 1.6 : 0.9), mv = a.moving;
      const Y = Y0 - (mv ? Math.abs(Math.sin(ph)) * 0.6 * zm : 0), sw = mv ? Math.sin(ph) * 2.4 * zm : 0;
      const leg = (x, y0, y1, s, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w * zm; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + s, y1); ctx.stroke(); ctx.lineCap = 'butt'; };
      const ell = (x, y, rx, ry, col, rot) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx * zm, ry * zm, rot || 0, 0, TAU); ctx.fill(); };
      if (a.kind === 'deer') {
        const dark = '#6e4a2a';
        leg(X + f * 3.4 * zm, Y - 5.5 * zm, Y, sw, dark, 1.1); leg(X + f * 2.2 * zm, Y - 5.5 * zm, Y, -sw, dark, 1.1);
        leg(X - f * 3.2 * zm, Y - 5.5 * zm, Y, -sw, dark, 1.1); leg(X - f * 4.2 * zm, Y - 5.5 * zm, Y, sw, dark, 1.1);
        ell(X, Y - 7.4 * zm, 6, 3, '#a0703f'); ell(X, Y - 6 * zm, 4.6, 1.6, '#dcbd92');
        ctx.strokeStyle = '#a0703f'; ctx.lineWidth = 2.4 * zm; ctx.beginPath(); ctx.moveTo(X + f * 4 * zm, Y - 8 * zm); ctx.lineTo(X + f * 6.6 * zm, Y - 12.4 * zm); ctx.stroke();
        ell(X + f * 7.7 * zm, Y - 12.8 * zm, 2.4, 1.5, '#a0703f', f * 0.4);
        ell(X + f * 6.4 * zm, Y - 14.2 * zm, 0.7, 1.4, '#7a5230', f * -0.3);
        ctx.fillStyle = '#20140c'; ctx.beginPath(); ctx.arc(X + f * 8.2 * zm, Y - 13.2 * zm, 0.45 * zm, 0, TAU); ctx.fill();
        if (a.buck) {
          ctx.strokeStyle = '#d8c9a4'; ctx.lineWidth = 0.8 * zm; ctx.beginPath();
          ctx.moveTo(X + f * 7 * zm, Y - 14.2 * zm); ctx.lineTo(X + f * 6.4 * zm, Y - 18 * zm); ctx.moveTo(X + f * 6.7 * zm, Y - 16.4 * zm); ctx.lineTo(X + f * 8.4 * zm, Y - 17.6 * zm); ctx.moveTo(X + f * 6.5 * zm, Y - 17.3 * zm); ctx.lineTo(X + f * 5 * zm, Y - 18.2 * zm); ctx.stroke();
        }
        ell(X - f * 6.1 * zm, Y - 8.4 * zm, 1.2, 1.8, '#f6f0e4');
      } else if (a.kind === 'boar') {
        const dark = '#2a1e16';
        leg(X + f * 3 * zm, Y - 3.4 * zm, Y, sw * 0.7, dark, 1.3); leg(X + f * 1.8 * zm, Y - 3.4 * zm, Y, -sw * 0.7, dark, 1.3);
        leg(X - f * 3 * zm, Y - 3.4 * zm, Y, -sw * 0.7, dark, 1.3); leg(X - f * 4.2 * zm, Y - 3.4 * zm, Y, sw * 0.7, dark, 1.3);
        ell(X, Y - 5.6 * zm, 6.5, 3.8, '#4a392d');
        ctx.strokeStyle = '#2a1e16'; ctx.lineWidth = 0.9 * zm; ctx.beginPath();
        for (let k = -2; k <= 2; k++) { ctx.moveTo(X + k * 2.2 * zm, Y - 9.1 * zm); ctx.lineTo(X + k * 2.2 * zm - f * 0.8 * zm, Y - 10.8 * zm); }
        ctx.stroke();
        ell(X + f * 6.9 * zm, Y - 5 * zm, 3.1, 2.7, '#3f3026');
        ell(X + f * 9.6 * zm, Y - 4.2 * zm, 1.6, 1.3, '#8a6a58');
        ctx.strokeStyle = '#f2ecd8'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); ctx.moveTo(X + f * 8.6 * zm, Y - 3.6 * zm); ctx.lineTo(X + f * 9.4 * zm, Y - 2 * zm); ctx.moveTo(X + f * 9.6 * zm, Y - 3.4 * zm); ctx.lineTo(X + f * 10.6 * zm, Y - 2 * zm); ctx.stroke();
        ctx.fillStyle = '#2f231b'; ctx.beginPath(); ctx.moveTo(X + f * 5.6 * zm, Y - 7 * zm); ctx.lineTo(X + f * 6.4 * zm, Y - 9.4 * zm); ctx.lineTo(X + f * 7.4 * zm, Y - 7.2 * zm); ctx.closePath(); ctx.fill();
        ctx.fillStyle = a.state === 'chase' ? '#e0392b' : '#1a120c'; ctx.beginPath(); ctx.arc(X + f * 7.7 * zm, Y - 5.8 * zm, 0.55 * zm, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#4a392d'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); ctx.arc(X - f * 7.2 * zm, Y - 7.2 * zm, 1.2 * zm, 0, Math.PI * 1.5); ctx.stroke();
      } else {
        const crouch = a.state === 'chase' ? 1.6 * zm : 0, dark = '#8a6a34';
        leg(X + f * 4.4 * zm, Y - 6 * zm + crouch, Y, sw * 1.2, dark, 1.4); leg(X + f * 3 * zm, Y - 6 * zm + crouch, Y, -sw * 1.2, dark, 1.4);
        leg(X - f * 4 * zm, Y - 6 * zm + crouch, Y, -sw * 1.2, dark, 1.4); leg(X - f * 5.4 * zm, Y - 6 * zm + crouch, Y, sw * 1.2, dark, 1.4);
        ctx.strokeStyle = '#b8924f'; ctx.lineWidth = 1.5 * zm; ctx.beginPath(); ctx.moveTo(X - f * 7 * zm, Y - 7.6 * zm + crouch);
        ctx.quadraticCurveTo(X - f * 12 * zm, Y - 6 * zm + crouch, X - f * 12.5 * zm, Y - 10.6 * zm + Math.sin(this.t * 3 + a.id) * zm); ctx.stroke();
        ell(X - f * 12.5 * zm, Y - 10.8 * zm, 1.1, 1.1, '#3a2c18');
        ell(X, Y - 7 * zm + crouch, 7.4, 2.8, '#c9a05a'); ell(X, Y - 5.8 * zm + crouch, 6, 1.3, '#e8d3a2');
        ell(X + f * 8.6 * zm, Y - 8.4 * zm + crouch, 2.5, 2.2, '#c9a05a'); ell(X + f * 10.2 * zm, Y - 7.6 * zm + crouch, 1.3, 1, '#e8d3a2');
        ctx.fillStyle = '#7a5a2c'; ctx.beginPath(); ctx.moveTo(X + f * 7.2 * zm, Y - 10 * zm + crouch); ctx.lineTo(X + f * 7.8 * zm, Y - 11.8 * zm + crouch); ctx.lineTo(X + f * 8.6 * zm, Y - 10 * zm + crouch); ctx.closePath(); ctx.fill();
        ctx.fillStyle = a.state === 'chase' ? '#e0392b' : '#e0c030'; ctx.beginPath(); ctx.arc(X + f * 9.4 * zm, Y - 8.8 * zm + crouch, 0.55 * zm, 0, TAU); ctx.fill();
      }
      if (a.hp < a.maxHp) { // health bar once it has been hurt
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 5 * zm, Y - 22 * zm, 10 * zm, 1.8 * zm);
        ctx.fillStyle = '#d8453a'; ctx.fillRect(X - 5 * zm, Y - 22 * zm, 10 * zm * Math.max(0, a.hp / a.maxHp), 1.8 * zm);
      }
      if (a.state === 'chase') { ctx.fillStyle = '#e0392b'; ctx.font = 'bold ' + (9 * zm | 0) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', X, Y - 24 * zm); ctx.textAlign = 'left'; }
    }

    drawCarcass(c) {
      const ctx = this.ctx, zm = this.zm * 1.35, X = this.px(c.x, c.y), Y = this.py(c.x, c.y, 0), f = c.face || 1;
      const col = c.kind === 'deer' ? '#8a5e36' : c.kind === 'boar' ? '#43342a' : '#b8924f';
      ctx.globalAlpha = Math.min(1, (c.meat > 0 ? 220 - c.age : 30 - c.age) / 20);
      ctx.fillStyle = 'rgba(70,20,16,0.35)'; ctx.beginPath(); ctx.ellipse(X, Y - zm, 7 * zm, 2.4 * zm, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.1 * zm; ctx.lineCap = 'round'; ctx.beginPath();
      for (const o of [-3.5, -1.5, 2, 4]) { ctx.moveTo(X + o * zm, Y - 2.6 * zm); ctx.lineTo(X + (o + 1.4) * zm, Y - 5.2 * zm); }
      ctx.stroke(); ctx.lineCap = 'butt';
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(X, Y - 2.4 * zm, 6 * zm, 2.4 * zm, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(X + f * 7 * zm, Y - 1.8 * zm, 2.2 * zm, 1.4 * zm, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }

    drawArrows(dt) {
      const ctx = this.ctx, zm = this.zm;
      for (const a of this.town.arrows) {
        const u = Math.min(1, a.age / 0.28), v = Math.max(0, u - 0.3);
        const hx = a.x0 + (a.x1 - a.x0) * u, hy = a.y0 + (a.y1 - a.y0) * u, tx = a.x0 + (a.x1 - a.x0) * v, ty = a.y0 + (a.y1 - a.y0) * v;
        const X1 = this.px(hx, hy), Y1 = this.py(hx, hy, 9 - 4 * u + Math.sin(Math.PI * u) * 4), X0 = this.px(tx, ty), Y0 = this.py(tx, ty, 9 - 4 * v + Math.sin(Math.PI * v) * 4);
        ctx.strokeStyle = '#efe4c4'; ctx.lineWidth = 1.1 * zm; ctx.beginPath(); ctx.moveTo(X0, Y0); ctx.lineTo(X1, Y1); ctx.stroke();
        ctx.fillStyle = '#9aa0ac'; ctx.beginPath(); ctx.arc(X1, Y1, 0.9 * zm, 0, TAU); ctx.fill();
      }
    }

    // a fishing boat or the settlers' ship; small ones carry a single fisher
    drawBoat(b) {
      const ctx = this.ctx, zm = this.zm, hx = Math.cos(b.ha), hy = Math.sin(b.ha), qx = -hy, qy = hx, sm = b.small ? 0.62 : 1;
      const bob = Math.sin(this.t * 2 + b.id * 1.7) * 0.9, zb = -6.5 + bob, zt = zb + (b.small ? 6 : 7);
      const Wd = 0.27 * sm, c = [b.x, b.y];
      const at = (f, s) => [c[0] + hx * f * sm + qx * s, c[1] + hy * f * sm + qy * s];
      const outline = [at(0.78, 0), at(0.38, Wd), at(-0.5, Wd), at(-0.78, Wd * 0.7), at(-0.78, -Wd * 0.7), at(-0.5, -Wd), at(0.38, -Wd)];
      if (b.state === 'sail' || b.state === 'leave' || b.state === 'out' || b.state === 'back') {
        for (let k = 0; k < 3; k++) { const p = at(-0.93 - k * 0.28, 0); ctx.strokeStyle = 'rgba(255,255,255,' + (0.4 - k * 0.12) + ')'; ctx.lineWidth = zm; ctx.beginPath(); ctx.ellipse(this.px(p[0], p[1]), this.py(p[0], p[1], -6), (6 + k * 3) * sm * zm, (2.6 + k) * sm * zm, 0, 0, TAU); ctx.stroke(); }
      }
      const edges = [];
      for (let i = 0; i < outline.length; i++) { const p = outline[i], e = outline[(i + 1) % outline.length]; edges.push([p, e, this.py((p[0] + e[0]) / 2, (p[1] + e[1]) / 2, 0)]); }
      edges.sort((p, q) => p[2] - q[2]);
      for (const [p, e] of edges) {
        const nx = e[1] - p[1], ny = -(e[0] - p[0]), len = Math.hypot(nx, ny) || 1;
        this.poly(sh(b.small ? '#6d6a5e' : '#7a4a2a', 0.62 + 0.45 * Math.max(0, (ny / len) * 0.8 + (nx / len) * -0.3)), [p[0], p[1], zb, e[0], e[1], zb, e[0], e[1], zt, p[0], p[1], zt]);
      }
      const flat = (pts, z) => { const r = []; for (const p of pts) r.push(p[0], p[1], z); return r; };
      this.poly(b.small ? '#a99870' : '#b8894f', flat(outline, zt));
      this.poly(b.small ? '#8a7a56' : '#8f6a3c', flat([at(0.5, 0.15 * sm), at(-0.45, 0.17 * sm), at(-0.6, 0), at(-0.45, -0.17 * sm), at(0.5, -0.15 * sm), at(0.7, 0)], zt));
      this.line('#d8b07a', 1.2, flat(outline.concat([outline[0]]), zt));
      for (let k = 0; k < (b.pass || 0) - (b.unloaded || 0); k++) {
        const p = at(-0.3 + k * 0.28, 0), X = this.px(p[0], p[1]), Y = this.py(p[0], p[1], zt), s = zm * 1.3;
        ctx.fillStyle = ['#c2553d', '#4a7fb5', '#9b59b6'][k % 3]; ctx.fillRect(X - 2 * s, Y - 7 * s, 4 * s, 5 * s);
        ctx.fillStyle = '#f1c9a0'; ctx.beginPath(); ctx.arc(X, Y - 9 * s, 2 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = '#6b4426'; ctx.beginPath(); ctx.arc(X, Y - 9.6 * s, 2.05 * s, Math.PI, TAU); ctx.fill();
      }
      // the fisher aboard a small boat
      if (b.crew !== null && b.crew !== undefined) {
        const p = at(-0.2, 0), X = this.px(p[0], p[1]), Y = this.py(p[0], p[1], zt), s = zm * 1.3;
        ctx.fillStyle = '#3a7ca5'; ctx.fillRect(X - 2 * s, Y - 7 * s, 4 * s, 5 * s);
        ctx.fillStyle = '#f1c9a0'; ctx.beginPath(); ctx.arc(X, Y - 9 * s, 2 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = '#2f6a8f'; ctx.beginPath(); ctx.ellipse(X, Y - 10.6 * s, 2.7 * s, 1.5 * s, 0, Math.PI, TAU); ctx.fill();
        const tip = at(1.0, 0.1), tx = this.px(tip[0], tip[1]), ty = this.py(tip[0], tip[1], zt + 14), bob2 = at(1.7, 0.35), bx = this.px(bob2[0], bob2[1]), by = this.py(bob2[0], bob2[1], -6) + Math.sin(this.t * 3) * zm * 0.6;
        ctx.strokeStyle = '#6a4a2e'; ctx.lineWidth = 1.1 * zm; ctx.beginPath(); ctx.moveTo(X + (tx > X ? 1 : -1) * 1.5 * s, Y - 6 * s); ctx.lineTo(tx, ty); ctx.stroke();
        if (b.state === 'fishing') {
          ctx.strokeStyle = 'rgba(235,240,245,0.85)'; ctx.lineWidth = Math.max(1, 0.5 * zm); ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo((tx + bx) / 2, Math.min(ty, by) - 3 * zm, bx, by); ctx.stroke();
          ctx.fillStyle = '#d83a2f'; ctx.beginPath(); ctx.arc(bx, by, 1.3 * zm, 0, TAU); ctx.fill();
        }
      }
      // mast and sails
      const mh = b.small ? 0.55 : 1, m = at(0.1, 0), mx = this.px(m[0], m[1]), my0 = this.py(m[0], m[1], zt), my1 = this.py(m[0], m[1], zt + 40 * mh);
      const billow = 0.06 + Math.sin(this.t * 1.7 + b.id) * 0.02;
      const s1 = [m[0], m[1], zt + 38 * mh, m[0] - hx * 0.6 * sm + qx * billow, m[1] - hy * 0.6 * sm + qy * billow, zt + 8 * mh, m[0] + hx * 0.08 * sm, m[1] + hy * 0.08 * sm, zt + 8 * mh];
      const s2 = [m[0], m[1], zt + 36 * mh, m[0] + hx * 0.66 * sm - qx * billow, m[1] + hy * 0.66 * sm - qy * billow, zt + 8 * mh, m[0] + hx * 0.1 * sm, m[1] + hy * 0.1 * sm, zt + 8 * mh];
      this.poly('#f3ecda', s1); this.poly('#e0d4b8', s2);
      ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 1.5 * zm; ctx.beginPath(); ctx.moveTo(mx, my0); ctx.lineTo(mx, my1); ctx.stroke();
      const flag = Math.sin(this.t * 6 + b.id) * 1.2 * zm;
      ctx.fillStyle = b.small ? '#2f6a8f' : '#c0392b'; ctx.beginPath(); ctx.moveTo(mx, my1); ctx.lineTo(mx + 4 * zm, my1 + 2 * zm + flag); ctx.lineTo(mx, my1 + 4 * zm); ctx.closePath(); ctx.fill();
    }

    // ------------------------------------------------------------------ hills
    drawHill(i) {
      const ctx = this.ctx, w = this.town.world, N = w.n, zm = this.zm, x = i % N, y = (i / N) | 0, h = w.hgt[i];
      const hw = HW * zm, hh = HH * zm, cx = (x - y) * hw + this.ox, cy = (x + y) * hh + this.oy - h * LV * zm;
      const sn = this.pal.snow, rock = mixc([146, 120, 92], [192, 194, 202], sn * 0.5);
      const rs = h - (x + 1 < N ? w.hgt[i + 1] : 0), ls = h - (y + 1 < N ? w.hgt[i + N] : 0);
      const face = (sx, ex, drop, col) => { // sx: x offset of the outer edge point; ex: 0 (bottom corner)
        const d = drop * LV * zm;
        ctx.fillStyle = col; ctx.beginPath();
        ctx.moveTo(cx + sx, cy + hh); ctx.lineTo(cx, cy + 2 * hh); ctx.lineTo(cx, cy + 2 * hh + d); ctx.lineTo(cx + sx, cy + hh + d); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(30,22,16,0.22)'; ctx.lineWidth = Math.max(1, zm * 0.8); ctx.beginPath();
        for (let k = 1; k < drop; k++) { const dd = k * LV * zm; ctx.moveTo(cx + sx, cy + hh + dd); ctx.lineTo(cx, cy + 2 * hh + dd); }
        const nk = (x * 5 + y * 11) % 3 + 1;
        for (let k = 0; k < nk; k++) { const f = (k + 1) / (nk + 1), top = f * 0.9; ctx.moveTo(cx + sx * (1 - f), cy + hh + hh * f); ctx.lineTo(cx + sx * (1 - f), cy + hh + hh * f + d * (0.25 + 0.4 * ((x + y + k) % 3) / 3)); }
        ctx.stroke();
      };
      if (rs > 0) face(hw, 0, rs, sh(rock, 0.7));
      if (ls > 0) face(-hw, 0, ls, sh(rock, 0.95));
      // a tier with higher ground beside it (not the summit) is shaded a little lighter
      let mid = false; { const N2 = w.n, hx = i % N2, hy = (i / N2) | 0; for (let dy = -1; dy <= 1 && !mid; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = hx + dx, ny = hy + dy; if (nx >= 0 && ny >= 0 && nx < N2 && ny < N2 && w.hgt[ny * N2 + nx] > h) { mid = true; break; } } }
      const g = mixc(this.pal.grass, [54, 138, 52], 0.4 * (1 - sn)), v = Math.max(0.62, 1.0 - h * 0.075) + (w.vari[i] - 2) * 0.012 + (mid ? 0.075 : 0);   // hill grass: richer green, and darker the higher the level
      ctx.fillStyle = w.rock[i] > 0 ? sh(mixc([124, 122, 116], [212, 216, 224], sn * 0.7), v) : sh(g, v); ctx.beginPath();   // bare stone under boulders on hilltops too
      ctx.moveTo(cx, cy - 0.6); ctx.lineTo(cx + hw + 0.6, cy + hh); ctx.lineTo(cx, cy + 2 * hh + 0.6); ctx.lineTo(cx - hw - 0.6, cy + hh); ctx.closePath(); ctx.fill();
    }

    // ------------------------------------------------------------------ fire
    drawScorch() {
      const w = this.town.world;
      if (!w.scorched.size) return;
      const ctx = this.ctx, N = w.n, zm = this.zm, hw = HW * zm, hh = HH * zm;
      for (const i of w.scorched) {
        const x = i % N, y = (i / N) | 0, cx = (x - y) * hw + this.ox, cy = (x + y) * hh + this.oy;
        if (cx < -hw || cx > this.W + hw || cy < -2 * hh || cy > this.H) continue;
        ctx.fillStyle = 'rgba(28,20,16,' + (w.scorch[i] / 255) * 0.5 + ')';
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + hw, cy + hh); ctx.lineTo(cx, cy + 2 * hh); ctx.lineTo(cx - hw, cy + hh); ctx.closePath(); ctx.fill();
      }
    }

    flameAt(cx, cy, s, ph) {
      const ctx = this.ctx, zm = this.zm * s;
      const fl = 0.8 + Math.sin(this.t * 14 + ph) * 0.12 + Math.sin(this.t * 23 + ph * 2) * 0.08, o = Math.sin(this.t * 9 + ph) * zm * 0.8;
      const f = (col, wd, ht, off) => {
        ctx.fillStyle = col; ctx.beginPath();
        ctx.moveTo(cx - wd * zm, cy - zm); ctx.quadraticCurveTo(cx - wd * 0.4 * zm + off, cy - ht * 0.6 * zm, cx + off * 1.4, cy - ht * zm * fl);
        ctx.quadraticCurveTo(cx + wd * 0.5 * zm + off, cy - ht * 0.5 * zm, cx + wd * zm, cy - zm); ctx.closePath(); ctx.fill();
      };
      f('#e8641c', 5, 15, o); f('#f5a623', 3.5, 11, -o * 0.6); f('#ffe27a', 2, 6.5, o * 0.3);
    }

    blaze(b) {
      const d = b.def, zm = this.zm, ctx = this.ctx, wh = d.wallH || 16, top = wh + (d.roofH || 8) * 0.55;
      ctx.globalAlpha = Math.min(0.6, b.burn * 0.75); this.box(b.x, b.y, b.w, b.h, 0, wh, '#2a2420'); ctx.globalAlpha = 1;
      const n = Math.max(2, Math.round(b.w * b.h * 0.8) + 1), sc = 1 + b.burn * 1.1;
      for (let k = 0; k < n; k++) {
        const u = (k * 0.618 + b.seed * 7) % 1, v = (k * 0.382 + b.seed * 3) % 1;
        const gx = b.x + 0.15 + u * (b.w - 0.3), gy = b.y + 0.15 + v * (b.h - 0.3);
        this.flameAt(this.px(gx, gy), this.py(gx, gy, top), sc * (0.8 + 0.4 * ((k * 37) % 5) / 5), k * 1.7);
      }
      this.glows.push({ x: this.px(b.x + b.w / 2, b.y + b.h / 2), y: this.py(b.x + b.w / 2, b.y + b.h / 2, top), r: (60 + 30 * b.w) * zm * (0.8 + 0.4 * b.burn), a: 1, always: 0.7 });
    }

    treeBlaze(i) {
      const w = this.town.world, N = w.n, x = i % N, y = (i / N) | 0, zm = this.zm;
      const cx = this.px(x + 0.5, y + 0.5), cy = this.py(x + 0.5, y + 0.5, w.hgt[i] * LV);
      this.flameAt(cx - 4 * zm, cy - 18 * zm, 0.85, i); this.flameAt(cx + 4 * zm, cy - 24 * zm, 0.95, i + 3); this.flameAt(cx, cy - 32 * zm, 0.85, i + 5);
      this.glows.push({ x: cx, y: cy - 22 * zm, r: 56 * zm, a: 1, always: 0.6 });
    }

    drawRuin(b) {
      const zm = this.zm, k = Math.min(1, b.ruinT / 260);
      this.poly('rgba(24,20,18,' + (0.85 - 0.35 * k) + ')', [b.x, b.y, 0, b.x + b.w, b.y, 0, b.x + b.w, b.y + b.h, 0, b.x, b.y + b.h, 0]);
      let s = Math.floor(b.seed * 1e6);
      const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const n = 3 + b.w * b.h;
      for (let i = 0; i < n; i++) {
        const gx = b.x + rnd() * b.w, gy = b.y + rnd() * b.h, len = 0.25 + rnd() * 0.4, ht = 2 + rnd() * 6;
        if (i % 2) this.box(gx - 0.05, gy - 0.05, 0.1, len, 0, ht, '#2d2622'); else this.box(gx - 0.05, gy - 0.05, len, 0.1, 0, ht, '#2d2622');
      }
      if (b.ruinT < 90) {
        const a = 1 - b.ruinT / 90;
        this.glows.push({ x: this.px(b.x + b.w / 2, b.y + b.h / 2), y: this.py(b.x + b.w / 2, b.y + b.h / 2, 4), r: 36 * zm, a: 0.6 * a, always: 0.5 * a });
      }
    }

    // the town campfire: a ring of stones, an ash bed, stacked logs, layered flames, glowing embers and log seats around it
    drawFire(f) {
      const ctx = this.ctx, zm = this.zm, gx = f.x + 0.5, gy = f.y + 0.5, cx = this.px(gx, gy), cy = this.py(gx, gy, 0), t = this.t;
      const sn = this.pal.snow;
      this.ellipseAt(gx, gy, 0, 0.62, 'rgba(40,34,30,0.28)');                       // scorched ground
      // (the log seats are separate depth-sorted entities, see drawFireSeat)
      // back half of the stone ring
      const ring = [];
      for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU + 0.2; ring.push([cx + Math.cos(a) * 10.5 * zm, cy + Math.sin(a) * 5.4 * zm, 2.1 + ((k * 7) % 3) * 0.35, k]); }
      const stone = (st) => {
        ctx.fillStyle = '#4e4a48'; ctx.beginPath(); ctx.ellipse(st[0], st[1] + 0.8 * zm, st[2] * zm * 1.15, st[2] * zm * 0.8, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = st[3] % 2 ? '#8d8984' : '#a29d96'; ctx.beginPath(); ctx.ellipse(st[0], st[1], st[2] * zm * 1.15, st[2] * zm * 0.8, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(st[0] - 0.4 * zm, st[1] - 0.5 * zm, st[2] * zm * 0.6, st[2] * zm * 0.35, 0, 0, TAU); ctx.fill();
      };
      ctx.fillStyle = '#2b2522'; ctx.beginPath(); ctx.ellipse(cx, cy, 9.4 * zm, 4.7 * zm, 0, 0, TAU); ctx.fill();             // ash bed
      ctx.fillStyle = '#6e645c'; ctx.beginPath(); ctx.ellipse(cx + 1.5 * zm, cy + 0.6 * zm, 4.6 * zm, 2.2 * zm, 0, 0, TAU); ctx.fill();
      for (const st of ring) if (st[1] < cy) stone(st);
      // embers glowing under the logs
      const pulse = 0.65 + Math.sin(t * 5.3) * 0.2 + Math.sin(t * 9.1) * 0.1;
      ctx.fillStyle = 'rgba(255,' + (110 + pulse * 50 | 0) + ',30,' + (0.75 * pulse) + ')'; ctx.beginPath(); ctx.ellipse(cx, cy + 0.4 * zm, 6.2 * zm, 3 * zm, 0, 0, TAU); ctx.fill();
      // stacked logs with end grain
      const log = (x0, y0, x1, y1, col) => {
        ctx.lineCap = 'round'; ctx.strokeStyle = '#2e2018'; ctx.lineWidth = 3.4 * zm; ctx.beginPath(); ctx.moveTo(x0, y0 + 0.8 * zm); ctx.lineTo(x1, y1 + 0.8 * zm); ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = 2.8 * zm; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.lineCap = 'butt';
        ctx.fillStyle = '#c9a56e'; ctx.beginPath(); ctx.ellipse(x1, y1, 1.2 * zm, 1.5 * zm, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(30,18,10,0.6)'; ctx.beginPath(); ctx.arc(x0, y0, 1.2 * zm, 0, TAU); ctx.fill();
      };
      log(cx - 7 * zm, cy - 0.5 * zm, cx + 5.5 * zm, cy - 2.6 * zm, '#6b4a2a');
      log(cx + 7 * zm, cy + 0.6 * zm, cx - 5 * zm, cy - 2.2 * zm, '#7b5532');
      log(cx - 3 * zm, cy + 2.6 * zm, cx + 4.4 * zm, cy - 3.6 * zm, '#5a3d22');
      // charred ends and a glow on the logs
      ctx.fillStyle = 'rgba(255,140,40,' + (0.35 * pulse) + ')'; ctx.beginPath(); ctx.ellipse(cx, cy - 1.8 * zm, 4.6 * zm, 1.5 * zm, 0, 0, TAU); ctx.fill();
      // flames: broad, flickering tongues in three colours
      const fl = 0.82 + Math.sin(t * 14) * 0.1 + Math.sin(t * 23 + 1) * 0.07;
      const flame = (col, wd, ht, off, ph) => {
        const lean = Math.sin(t * 7 + ph) * 1.1 * zm + off, h = ht * zm * (fl + Math.sin(t * 17 + ph * 3) * 0.08);
        ctx.fillStyle = col; ctx.beginPath();
        ctx.moveTo(cx - wd * zm, cy - 1 * zm);
        ctx.quadraticCurveTo(cx - wd * 0.55 * zm + lean * 0.3, cy - h * 0.55, cx + lean, cy - h);
        ctx.quadraticCurveTo(cx + wd * 0.6 * zm + lean * 0.3, cy - h * 0.45, cx + wd * zm, cy - 1 * zm); ctx.closePath(); ctx.fill();
      };
      const o = Math.sin(t * 9) * zm * 0.8;
      flame('#c2410c', 6.4, 13, o * 0.7, 0.3);
      flame('#e8641c', 5.2, 16.5, o, 0);
      flame('#f5a623', 3.6, 12, -o * 0.6, 1.7);
      flame('#ffe27a', 2.1, 7, o * 0.3, 3.1);
      flame('#e8641c', 2.6, 11, -o * 1.2 + 2 * zm, 5.2);            // a side tongue
      // front half of the stone ring
      for (const st of ring) if (st[1] >= cy) stone(st);
      this.glows.push({ x: cx, y: cy - 6 * zm, r: 78 * zm * (0.95 + Math.sin(t * 11) * 0.05), a: 0.9, always: 0.25 });
    }

    // one of the two logs to sit on beside the campfire; sorted on its own so villagers standing at it are drawn correctly
    fireSeatGeom(f, k) { const gx = f.x + 0.5, gy = f.y + 0.5; return k === 0 ? [gx - 1.05, gy - 0.5, gx - 1.05, gy + 0.3] : [gx + 0.5, gy - 1.05, gx - 0.3, gy - 1.05]; }

    drawFireSeat(f, k, sg) {
      const ctx = this.ctx, zm = this.zm, g = this.fireSeatGeom(f, k), s0 = sg / 6, s1 = (sg + 1) / 6;
      const ax = g[0] + (g[2] - g[0]) * s0, ay = g[1] + (g[3] - g[1]) * s0, bx = g[0] + (g[2] - g[0]) * s1, by = g[1] + (g[3] - g[1]) * s1;
      const x0 = this.px(ax, ay), y0 = this.py(ax, ay, 3), x1 = this.px(bx, by), y1 = this.py(bx, by, 3);
      ctx.lineCap = 'round'; ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 6.4 * zm; ctx.beginPath(); ctx.moveTo(x0, y0 + 1.2 * zm); ctx.lineTo(x1, y1 + 1.2 * zm); ctx.stroke();
      ctx.strokeStyle = k ? '#7a5634' : '#86603a'; ctx.lineWidth = 5.6 * zm; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,230,180,0.28)'; ctx.lineWidth = 1.2 * zm; ctx.beginPath(); ctx.moveTo(x0, y0 - 1.6 * zm); ctx.lineTo(x1, y1 - 1.6 * zm); ctx.stroke();
      ctx.lineCap = 'butt';
      if (sg === 5) {   // end grain on the last piece
        ctx.fillStyle = '#d8b883'; ctx.beginPath(); ctx.ellipse(x1, y1, 2.2 * zm, 2.8 * zm, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(110,70,34,0.7)'; ctx.lineWidth = 0.6 * zm; ctx.beginPath(); ctx.ellipse(x1, y1, 1.2 * zm, 1.6 * zm, 0, 0, TAU); ctx.stroke();
      }
    }

    drawLamp(l) {
      const ctx = this.ctx, zm = this.zm, cx = this.px(l.x + 0.5, l.y + 0.5), cy = this.py(l.x + 0.5, l.y + 0.5, 0);
      this.shadow(l.x + 0.5, l.y + 0.5, 0.12, 0.2);
      ctx.fillStyle = '#3c3c44'; ctx.fillRect(cx - 1 * zm, cy - 20 * zm, 2 * zm, 20 * zm);
      ctx.fillRect(cx - 2.2 * zm, cy - 2 * zm, 4.4 * zm, 2 * zm);
      const on = this.lightAlpha > 0.05;
      ctx.fillStyle = on ? '#ffe9a8' : '#c9c6b0';
      ctx.fillRect(cx - 2.6 * zm, cy - 26 * zm, 5.2 * zm, 6.5 * zm);
      ctx.fillStyle = '#3c3c44'; ctx.beginPath(); ctx.moveTo(cx - 3.6 * zm, cy - 26 * zm); ctx.lineTo(cx + 3.6 * zm, cy - 26 * zm); ctx.lineTo(cx, cy - 30 * zm); ctx.closePath(); ctx.fill();
      this.glows.push({ x: cx, y: cy - 23 * zm, r: 46 * zm, a: 0.85 });
      if (on) this.wins.push({ s: [cx - 2.2 * zm, cy - 25.5 * zm, 4.4 * zm, 5.5 * zm] });
    }

    // ------------------------------------------------------------------ buildings
    isLit(b) {
      const h = this.hour;
      if (b.state !== 'done') return false;
      const late = 23.2 + (b.id % 4) * 0.45 + (b.type === 'tavern' ? 2 : 0);
      return (h >= 17.3 && h < late) || (h < (b.type === 'tavern' ? 1.6 : 0) ) || (h >= 4.8 && h < 7);
    }

    // Buildings are the most expensive thing on screen (hundreds of strokes each), but they hardly ever change, so the ordinary
    // ones are drawn once into a small offscreen sprite and then just blitted. The sprite is redrawn when anything visible about
    // the building changes (state, wear, snow cover, lights on/off, zoom). Its window lights are recorded and replayed.
    spriteable(b) {
      if (!CFG.SPRITE_CACHE || this.zm > 2.6 || this._zmStable < 8 || b.state !== 'done') return false;
      return !(b.type === 'farm' || b.type === 'dairy' || b.type === 'well' || b.type === 'market' || b.type === 'windmill' || b.type === 'townhall');
    }

    drawBuildingSprite(b) {
      const d = b.def, zm = this.zm, ZSc = CFG.ZS, lit = this.isLit(b) ? 1 : 0, snow = Math.round(this.pal.snow * 8);
      const fixing = b.fixer !== null && b.fixer !== undefined && this.town.npcs.some((q) => q.id === b.fixer && q.state === 'work' && q.kind === 'repair') ? 1 : 0;
      const key = b.type + '|' + b.state + '|' + lit + '|' + (b.cond < 78 ? Math.floor(b.cond / 4) : 99) + '|' + snow + '|' + fixing + '|' + (b.milk >= 0.5 && d.beds ? 1 : 0) + '|' + zm.toFixed(3);
      const x = b.x, y = b.y, w = b.w, h = b.h, zTop = (d.wallH || 20) + (d.roofH || 0) + 22;
      const padX = 70 * zm, padT = 12 * zm;
      const x0 = (x - (y + h)) * HW * zm - padX, x1 = (x + w - y) * HW * zm + padX;
      const y0 = (x + y) * HH * zm - zTop * ZSc * zm - padT, y1 = (x + w + y + h) * HH * zm + 40 * zm;
      let c = this._sprites.get(b.id);
      if (!c || c.key !== key) {
        const cw = Math.ceil(x1 - x0), ch = Math.ceil(y1 - y0);
        if (!c) { c = { canvas: document.createElement('canvas'), key: '', wins: [], glows: [] }; this._sprites.set(b.id, c); }
        if (c.canvas.width !== cw || c.canvas.height !== ch) { c.canvas.width = cw; c.canvas.height = ch; } else c.canvas.getContext('2d').clearRect(0, 0, cw, ch);
        const sctx = c.canvas.getContext('2d'), keep = [this.ctx, this.ox, this.oy], w0 = this.wins.length, g0 = this.glows.length;
        this.ctx = sctx; this.ox = -x0; this.oy = -y0;
        try { this.drawBuildingBase(b); } finally { this.ctx = keep[0]; this.ox = keep[1]; this.oy = keep[2]; }
        c.wins = this.wins.splice(w0); c.glows = this.glows.splice(g0); c.key = key;
      }
      const ox = Math.round(this.ox + x0), oy = Math.round(this.oy + y0);
      this.ctx.drawImage(c.canvas, ox, oy);
      const ex = ox, ey = oy;
      for (const l of c.wins) this.wins.push(l.q ? { q: l.q.map((v, i) => v + (i % 2 ? ey : ex)) } : { s: [l.s[0] + ex, l.s[1] + ey, l.s[2], l.s[3]] });
      for (const g of c.glows) this.glows.push(Object.assign({}, g, { x: g.x + ex, y: g.y + ey }));
    }

    drawBuilding(b) {
      if (b.state === 'gone') return;
      if (b.state === 'ruin') return this.drawRuin(b);
      if (this.spriteable(b)) this.drawBuildingSprite(b); else this.drawBuildingBase(b);
      if (b.state === 'done' && !b.fire) this.drawSign(b);
      if (b.fire) this.blaze(b);
    }

    drawBuildingBase(b) {
      const d = b.def, x = b.x, y = b.y, w = b.w, h = b.h;
      this._wb = b;   // the building whose windows are being drawn (shutter colours, flower boxes)
      if (b.state === 'site') return this.drawSite(b);
      switch (b.type) {
        case 'farm': return this.drawFarm(b);
        case 'dairy': return this.drawDairy(b);
        case 'well': return this.drawWell(b);
        case 'market': return this.drawMarket(b);
        case 'windmill': return this.drawWindmill(b);
        case 'townhall': return this.drawTownHall(b);
      }
      this.shadow(x + w / 2 + 0.5, y + h / 2 + 0.5, Math.max(w, h) * 0.62, 0.22);
      this.box(x, y, w, h, 0, d.wallH, d.wall);
      this.wallDetail(b);
      this.doorAndWindows(b);
      if (b.cond < 78) this.wearWalls(b);
      this.gable(x, y, w, h, d.wallH, d.roofH, d.ridge, d.roof, d.wall, this.pal.snow);
      if (b.cond < 78) this.wearRoof(b);
      this.dormers(b);
      if (b.fixer !== null && b.fixer !== undefined) { const fx = this.town.npcs.find((q) => q.id === b.fixer); if (fx && fx.state === 'work' && fx.kind === 'repair') this.repairLadder(b); }
      if (d.chimney) this.chimney(b);
      this.extras(b);
      if (b.milk >= 0.5 && d.beds) this.doorMilk(b);
    }

    doorAndWindows(b) {
      const d = b.def, x = b.x, y = b.y, w = b.w, h = b.h, wh = d.wallH;
      const lit = this.isLit(b);
      const sp = this.signSpec(b);   // the signboard takes the place of a window
      const doorH = Math.min(wh * 0.62, 16);
      this.drawDoor(b, doorH);
      const levels = d.storeys === 3 ? [wh * 0.2, wh * 0.5, wh * 0.8] : d.storeys === 2 ? [wh * 0.3, wh * 0.72] : [wh * 0.58];
      const nL = Math.max(1, Math.round(w * 0.95)), nR = Math.max(1, Math.round(h * 0.95));
      for (const zc of levels) {
        for (let k = 0; k < nL; k++) {
          const u = x + (k + 0.5) * (w / nL);
          if (b.side === 'y' && zc < doorH + 3 && Math.abs(u - (b.doorX + 0.5)) < 0.42) continue;
          if (sp && sp.face === 'L' && Math.abs(u - sp.u) < 0.4 && Math.abs(zc - sp.z) < 10) continue;
          this.window([u - 0.11, y + h, zc - 3.2, u + 0.11, y + h, zc - 3.2, u + 0.11, y + h, zc + 3.2, u - 0.11, y + h, zc + 3.2], lit);
        }
        for (let k = 0; k < nR; k++) {
          const u = y + (k + 0.5) * (h / nR);
          if (b.side === 'x' && zc < doorH + 3 && Math.abs(u - (b.doorY + 0.5)) < 0.42) continue;
          if (sp && sp.face === 'R' && Math.abs(u - sp.u) < 0.4 && Math.abs(zc - sp.z) < 10) continue;
          this.window([x + w, u - 0.11, zc - 3.2, x + w, u + 0.11, zc - 3.2, x + w, u + 0.11, zc + 3.2, x + w, u - 0.11, zc + 3.2], lit);
        }
      }
    }

    // a window with shutters, a frame, glazing bars, a sill and (on some homes) a flower box
    window(pts, lit) {
      const b = this._wb, ctx = this.ctx, zm = this.zm;
      const p0 = [pts[0], pts[1], pts[2]], p1 = [pts[3], pts[4], pts[5]], p2 = [pts[6], pts[7], pts[8]], p3 = [pts[9], pts[10], pts[11]];
      const mix3 = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
      if (b && SHUTTER_TYPES.has(b.type)) {
        const col = SHUTTER_COLS[(b.id + 1) % SHUTTER_COLS.length];
        const l0 = mix3(p0, p1, -0.45), l3 = mix3(p3, p2, -0.45), r1 = mix3(p0, p1, 1.45), r2 = mix3(p3, p2, 1.45);
        this.poly(col, [].concat(l0, p0, p3, l3));
        this.poly(sh(col, 0.78), [].concat(p1, r1, r2, p2));
        this.line('rgba(0,0,0,0.28)', 0.6, [].concat(mix3(l0, l3, 0.33), mix3(p0, p3, 0.33), mix3(l0, l3, 0.66), mix3(p0, p3, 0.66)));   // louvre slats
      }
      this.poly(lit ? '#ffd27a' : '#48596e', pts);
      if (lit) {
        const q = [];
        for (let i = 0; i < 12; i += 3) q.push(this.px(pts[i], pts[i + 1]), this.py(pts[i], pts[i + 1], pts[i + 2]));
        this.wins.push({ q });
        this.glows.push({ x: (q[0] + q[4]) / 2, y: (q[1] + q[5]) / 2, r: 22 * zm, a: 0.55 });
      } else {
        this.poly('rgba(255,255,255,0.18)', [pts[0], pts[1], pts[2] + 3.4, pts[3], pts[4], pts[5] + 3.4, pts[6], pts[7], pts[8], pts[9], pts[10], pts[11]]);
      }
      // frame and glazing bars
      this.line('rgba(238,228,204,0.92)', 0.9, [].concat(p0, p1, p2, p3, p0));
      this.line('rgba(54,40,26,0.7)', 0.7, [].concat(mix3(p0, p1, 0.5), mix3(p3, p2, 0.5)));
      this.line('rgba(54,40,26,0.7)', 0.7, [].concat(mix3(p0, p3, 0.5), mix3(p1, p2, 0.5)));
      // sill
      const s0 = mix3(p0, p1, -0.18), s1 = mix3(p0, p1, 1.18);
      this.poly('#cfc6b0', [s0[0], s0[1], s0[2] - 0.2, s1[0], s1[1], s1[2] - 0.2, s1[0], s1[1], s1[2] - 1.7, s0[0], s0[1], s0[2] - 1.7]);
      // a flower box under some of the ground-floor windows of homes
      if (b && (b.type === 'house' || b.type === 'hut') && (b.id + Math.round(p0[0] + p0[1])) % 3 === 0 && p0[2] < 22) {
        this.poly('#6b4a2c', [s0[0], s0[1], s0[2] - 1.7, s1[0], s1[1], s1[2] - 1.7, s1[0], s1[1], s1[2] - 4.2, s0[0], s0[1], s0[2] - 4.2]);
        const cols = ['#e0587a', '#f2c230', '#f0f0f0', '#d94a2e'];
        for (let k = 0; k < 4; k++) { const fp = mix3(p0, p1, 0.1 + k * 0.27); ctx.fillStyle = cols[(b.id + k) % 4]; ctx.beginPath(); ctx.arc(this.px(fp[0], fp[1]), this.py(fp[0], fp[1], fp[2] - 1.4), 0.95 * zm, 0, TAU); ctx.fill(); }
        this.line('rgba(70,120,50,0.9)', 0.9, [].concat(mix3(p0, p1, 0.05), mix3(p1, p0, 0.05)).map((v, i) => (i % 3 === 2 ? v - 1.6 : v)));
      }
    }

    // door with frame, planks, iron straps, a handle and a stone step
    drawDoor(b, doorH) {
      const ctx = this.ctx, zm = this.zm, x = b.x, y = b.y, w = b.w, h = b.h;
      const L = b.side === 'y', c = L ? b.doorX + 0.5 : b.doorY + 0.5;
      const P = (u, z) => (L ? [u, y + h, z] : [x + w, u, z]);
      const fw = 0.17, dw = 0.12;
      this.poly(sh(b.def.wall, 0.5), [].concat(P(c - fw, 0), P(c + fw, 0), P(c + fw, doorH + 2.4), P(c - fw, doorH + 2.4)));          // frame and lintel
      this.poly(L ? '#4a3020' : '#3a2618', [].concat(P(c - dw, 0), P(c + dw, 0), P(c + dw, doorH), P(c - dw, doorH)));                    // the door
      this.line('rgba(20,12,6,0.55)', 0.7, [].concat(P(c - 0.04, 0), P(c - 0.04, doorH), P(c + 0.04, 0), P(c + 0.04, doorH)));            // plank joints
      this.line('#2a2a30', 1.2, [].concat(P(c - dw, doorH * 0.28), P(c + dw, doorH * 0.28)));                                              // iron straps
      this.line('#2a2a30', 1.2, [].concat(P(c - dw, doorH * 0.74), P(c + dw, doorH * 0.74)));
      const hp = P(c + dw * 0.55, doorH * 0.45);
      ctx.fillStyle = '#e0b84a'; ctx.beginPath(); ctx.arc(this.px(hp[0], hp[1]), this.py(hp[0], hp[1], hp[2]), 0.8 * zm, 0, TAU); ctx.fill();   // handle
      if (L) this.box(c - 0.21, y + h, 0.42, 0.1, 0, 1.6, '#a8a29a'); else this.box(x + w, c - 0.21, 0.1, 0.42, 0, 1.6, '#a8a29a');       // step
    }

    // plank joints, stone courses or a timber frame on the two visible walls, plus a stone plinth and eave shadow
    wallDetail(b) {
      const d = b.def, x = b.x, y = b.y, w = b.w, h = b.h, wh = d.wallH, style = WALL_STYLE[b.type] || 'planks', ctx = this.ctx;
      const fine = [], bold = [];
      const Lv = (u, z0, z1) => fine.push([u, y + h, z0], [u, y + h, z1]), Rv = (u, z0, z1) => fine.push([x + w, u, z0], [x + w, u, z1]);
      if (style === 'planks') {
        for (let u = x + 0.2; u < x + w - 0.05; u += 0.2) Lv(u, 3, wh - 1);
        for (let u = y + 0.2; u < y + h - 0.05; u += 0.2) Rv(u, 3, wh - 1);
      } else if (style === 'stone') {
        let row = 0;
        for (let z = 4.5; z < wh - 1; z += 4.5, row++) {
          fine.push([x, y + h, z], [x + w, y + h, z], [x + w, y, z], [x + w, y + h, z]);
          for (let u = x + 0.15 + (row % 2) * 0.14; u < x + w; u += 0.28) Lv(u, z - 4.5, z);
          for (let u = y + 0.15 + (row % 2) * 0.14; u < y + h; u += 0.28) Rv(u, z - 4.5, z);
        }
      } else { // timber frame: dark posts and beams in the plaster, one band per storey
        const st = d.storeys || 1;
        for (let i = 0; i <= st; i++) { const z = (wh * i) / st; bold.push([x, y + h, Math.max(z, 0.4)], [x + w, y + h, Math.max(z, 0.4)], [x + w, y, Math.max(z, 0.4)], [x + w, y + h, Math.max(z, 0.4)]); }
        for (let i = 0; i <= Math.round(w); i++) bold.push([x + (w * i) / Math.max(1, Math.round(w)), y + h, 0], [x + (w * i) / Math.max(1, Math.round(w)), y + h, wh]);
        for (let i = 0; i <= Math.round(h); i++) bold.push([x + w, y + (h * i) / Math.max(1, Math.round(h)), 0], [x + w, y + (h * i) / Math.max(1, Math.round(h)), wh]);
        for (let i = 0; i < Math.round(w); i++) { const u0 = x + (w * i) / Math.round(w), u1 = x + (w * (i + 1)) / Math.round(w); bold.push([u0, y + h, wh * 0.66], [u1, y + h, wh * 0.9]); }   // braces
      }
      const draw = (style2, wd, arr) => {
        if (!arr.length) return;
        ctx.strokeStyle = style2; ctx.lineWidth = wd * this.zm; ctx.beginPath();
        for (let i = 0; i < arr.length; i += 2) { const p = arr[i], q = arr[i + 1]; ctx.moveTo(this.px(p[0], p[1]), this.py(p[0], p[1], p[2])); ctx.lineTo(this.px(q[0], q[1]), this.py(q[0], q[1], q[2])); }
        ctx.stroke();
      };
      draw(style === 'stone' ? 'rgba(30,28,26,0.22)' : 'rgba(40,28,16,0.14)', 0.7, fine);
      draw('rgba(66,42,22,0.8)', 1.5, bold);
      // stone plinth at the foot of both walls and a shadow under the eaves
      this.poly('rgba(92,88,82,0.6)', [x, y + h, 0, x + w, y + h, 0, x + w, y + h, 3.2, x, y + h, 3.2]);
      this.poly('rgba(70,66,62,0.6)', [x + w, y, 0, x + w, y + h, 0, x + w, y + h, 3.2, x + w, y, 3.2]);
      this.poly('rgba(0,0,0,0.2)', [x, y + h, wh - 3.2, x + w, y + h, wh - 3.2, x + w, y + h, wh, x, y + h, wh]);
      this.poly('rgba(0,0,0,0.26)', [x + w, y, wh - 3.2, x + w, y + h, wh - 3.2, x + w, y + h, wh, x + w, y, wh]);
    }

    // A gable roof with real-looking thickness: fascia boards along the eaves, edge bands where the slopes
    // meet the gable wall, a ridge cap, staggered shingle courses and a soft sheen near the ridge.
    gable(x, y, w, d, z0, rh, ridge, roof, wall, snow, thick) {
      const o = 0.11, T = thick || 3.1, ctx = this.ctx, zm = this.zm;
      let P, backPts, ends, gableWall, ridgePts, len;
      if (ridge === 'y') {
        const m = x + w / 2, xe = x + w + o, xw = x - o, y0 = y - o, y1 = y + d + o;
        gableWall = [sh(wall, 0.84), [x, y + d, z0, x + w, y + d, z0, m, y + d, z0 + rh]];
        backPts = [xw, y0, z0, xw, y1, z0, m, y1, z0 + rh, m, y0, z0 + rh];
        P = (u, v) => [xe + (m - xe) * v, y0 + (y1 - y0) * u, z0 + rh * v];
        ends = [[xe, y1, z0, m, y1, z0 + rh], [xw, y1, z0, m, y1, z0 + rh]];
        ridgePts = [[m, y0, z0 + rh], [m, y1, z0 + rh]]; len = y1 - y0;
      } else {
        const m = y + d / 2, xe = x + w + o, xw = x - o, y0 = y - o, y1 = y + d + o;
        gableWall = [sh(wall, 0.62), [x + w, y, z0, x + w, y + d, z0, x + w, m, z0 + rh]];
        backPts = [xw, y0, z0, xe, y0, z0, xe, m, z0 + rh, xw, m, z0 + rh];
        P = (u, v) => [xw + (xe - xw) * u, y1 + (m - y1) * v, z0 + rh * v];
        ends = [[xe, y1, z0, xe, m, z0 + rh], [xe, y0, z0, xe, m, z0 + rh]];
        ridgePts = [[xw, m, z0 + rh], [xe, m, z0 + rh]]; len = xe - xw;
      }
      const front = sh(roof, ridge === 'y' ? 0.82 : 1.0), backC = sh(roof, ridge === 'y' ? 0.7 : 0.66);
      const flat = (pts) => { const r = []; for (const p of pts) r.push(p[0], p[1], p[2]); return r; };
      const slope = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
      const down = (p, t) => [p[0], p[1], p[2] - t];
      const seg = (style, wd, arr) => {
        ctx.strokeStyle = style; ctx.lineWidth = wd * zm; ctx.beginPath();
        for (let i = 0; i < arr.length; i += 2) { const p = arr[i], q = arr[i + 1]; ctx.moveTo(this.px(p[0], p[1]), this.py(p[0], p[1], p[2])); ctx.lineTo(this.px(q[0], q[1]), this.py(q[0], q[1], q[2])); }
        ctx.stroke();
      };
      this.poly(gableWall[0], gableWall[1]);
      this.poly(backC, backPts);
      this.poly(front, flat(slope));
      // thickness: the cut edge of each slope where it meets the gable wall...
      for (const e of ends) this.poly(sh(roof, 0.5), [e[0], e[1], e[2], e[3], e[4], e[5], e[3], e[4], e[5] - T, e[0], e[1], e[2] - T]);
      // ...and the fascia board along the front eave
      const e0 = P(0, 0), e1 = P(1, 0);
      this.poly(sh(roof, 0.4), flat([e0, e1, down(e1, T), down(e0, T)]));
      // shingle / tile courses on the visible slope, laid in staggered rows
      const rows = Math.max(4, Math.round(rh / 3)), jn = Math.max(4, Math.round(len / 0.32)), lines = [], joints = [];
      for (let k = 1; k < rows; k++) lines.push(P(0, k / rows), P(1, k / rows));
      for (let k = 0; k < rows; k++) {
        const off = (k % 2) * 0.5;
        for (let j = 0; j < jn; j++) { const u = (j + off) / jn; if (u > 0.02 && u < 0.98) joints.push(P(u, k / rows), P(u, (k + 0.9) / rows)); }
      }
      seg('rgba(0,0,0,0.2)', 0.85, lines);
      seg('rgba(0,0,0,0.12)', 0.6, joints);
      seg('rgba(255,255,255,0.2)', 0.9, [P(0, 0.04), P(1, 0.04)]);                       // lit lip of the bottom course
      this.poly('rgba(255,255,255,0.07)', flat([P(0, 0.68), P(1, 0.68), P(1, 1), P(0, 1)]));   // sheen where the sun catches the ridge
      // ridge cap: a solid capping board with a lit top, a side face and a closed end, so the peak reads as finished
      {
        const a = ridgePts[0], b = ridgePts[1], sd = 0.085, zt = 1.7, zb = -1.1;
        const R = (u, side, dz) => (ridge === 'y' ? [a[0] + side, a[1] + (b[1] - a[1]) * u, a[2] + dz] : [a[0] + (b[0] - a[0]) * u, a[1] + side, a[2] + dz]);
        const q = (col, pts) => this.poly(col, flat(pts));
        q(sh(roof, ridge === 'y' ? 0.62 : 0.74), [R(0, sd, zb), R(1, sd, zb), R(1, sd, zt), R(0, sd, zt)]);          // side face
        q(sh(roof, 1.18), [R(0, -sd, zt), R(1, -sd, zt), R(1, sd, zt), R(0, sd, zt)]);                                  // lit top
        q(sh(roof, 0.45), [R(1, -sd, zb), R(1, sd, zb), R(1, sd, zt), R(1, -sd, zt)]);                                  // end cap
        q(sh(roof, 0.45), [R(0, -sd, zb), R(0, sd, zb), R(0, sd, zt), R(0, -sd, zt)]);
        seg('rgba(255,255,255,0.28)', 0.7, [R(0, -sd, zt), R(1, -sd, zt)]);
      }
      if (snow > 0.3) this.poly('rgba(244,248,252,' + snow * 0.9 + ')', flat(slope));
    }

    // dormer windows poking out of the front slope of the tall buildings
    dormers(b) {
      const d = b.def;
      if (!(d.storeys >= 2) || !d.roofH || d.roofH < 18 || (d.ridge === 'y' ? b.h : b.w) < 2) return;
      const o = 0.11, z0 = d.wallH, rh = d.roofH, x = b.x, y = b.y, w = b.w, h = b.h, v = 0.4, lit = this.isLit(b);
      const n = Math.max(1, Math.round((d.ridge === 'y' ? h : w) / 1.6));
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n, zs = z0 + rh * v;
        if (d.ridge === 'y') {
          const m = x + w / 2, xe = x + w + o, y0 = y - o, y1 = y + h + o;
          const fx = xe + (m - xe) * v, fy = y0 + (y1 - y0) * u;
          this.box(fx - 0.26, fy - 0.16, 0.26, 0.32, zs - 1.5, zs + 8, d.wall);
          this.window([fx, fy - 0.09, zs + 1.5, fx, fy + 0.09, zs + 1.5, fx, fy + 0.09, zs + 6.2, fx, fy - 0.09, zs + 6.2], lit);
          this.gable(fx - 0.28, fy - 0.19, 0.32, 0.38, zs + 8, 4, 'x', d.roof, d.wall, 0, 1.4);
        } else {
          const m = y + h / 2, xw = x - o, xe = x + w + o, y1 = y + h + o;
          const fx = xw + (xe - xw) * u, fy = y1 + (m - y1) * v;
          this.box(fx - 0.16, fy - 0.26, 0.32, 0.26, zs - 1.5, zs + 8, d.wall);
          this.window([fx - 0.09, fy, zs + 1.5, fx + 0.09, fy, zs + 1.5, fx + 0.09, fy, zs + 6.2, fx - 0.09, fy, zs + 6.2], lit);
          this.gable(fx - 0.19, fy - 0.28, 0.38, 0.32, zs + 8, 4, 'y', d.roof, d.wall, 0, 1.4);
        }
      }
    }

    chimneyPos(b) {
      const d = b.def;
      // buildings with roof dormers keep the chimney up on the ridge near the back, well clear of the dormer window
      if (d.storeys >= 2 && d.roofH >= 18) return d.ridge === 'y' ? [b.x + b.w * 0.5, b.y + b.h * 0.2, d.wallH + d.roofH * 0.9] : [b.x + b.w * 0.2, b.y + b.h * 0.5, d.wallH + d.roofH * 0.9];
      return [b.x + b.w * 0.72, b.y + b.h * 0.3, d.wallH + d.roofH * 0.45];
    }
    chimney(b) {
      const p = this.chimneyPos(b);
      this.box(p[0] - 0.1, p[1] - 0.1, 0.2, 0.2, p[2], p[2] + 11, '#8a7566');
    }

    // butchery yard: a hanging rail with the carcasses waiting to be cut up, sausages, a chopping block with a cleaver, and a tub
    butcheryProps(b) {
      const ctx = this.ctx, zm = this.zm, x = b.x, y = b.y, w = b.w, h = b.h, onSouth = b.side !== 'y';   // the rail goes on whichever visible wall has no door
      const P = (u) => (onSouth ? [x + u, y + h + 0.32] : [x + w + 0.32, y + u]);
      const u0 = 0.25, u1 = (onSouth ? w : h) - 0.25, bz = 21;
      for (const u of [u0, u1]) { const p = P(u); this.shadow(p[0], p[1], 0.1, 0.12); this.box(p[0] - 0.04, p[1] - 0.04, 0.08, 0.08, 0, bz + 1.5, '#6a4a2e'); }
      const a = P(u0), c = P(u1);
      this.line('#5a3d22', 2.2, [a[0], a[1], bz, c[0], c[1], bz]);
      const hung = b.hung || 0, carcasses = Math.min(3, Math.ceil(hung / 4)), n = 3;
      for (let k = 0; k < n; k++) {
        const u = u0 + ((u1 - u0) * (k + 0.5)) / n, p = P(u), X = this.px(p[0], p[1]), Y0 = this.py(p[0], p[1], bz), sway = Math.sin(this.t * 1.1 + k * 2.1 + b.id) * 0.5 * zm;
        ctx.strokeStyle = '#2a2a30'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); ctx.moveTo(X, Y0); ctx.lineTo(X + sway * 0.4, Y0 + 3 * zm); ctx.stroke();
        if (k < carcasses) {            // a carcass: body, fat stripe, legs
          const cx2 = X + sway, cy2 = Y0 + 3 * zm;
          ctx.fillStyle = '#b8574f'; ctx.beginPath(); ctx.ellipse(cx2, cy2 + 6.5 * zm, 3.3 * zm, 7 * zm, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#e8d2b8'; ctx.beginPath(); ctx.ellipse(cx2 - 0.9 * zm, cy2 + 6 * zm, 0.9 * zm, 5 * zm, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#8c3a34'; ctx.lineWidth = 0.7 * zm; ctx.beginPath(); ctx.moveTo(cx2 + 0.8 * zm, cy2 + 1 * zm); ctx.lineTo(cx2 + 0.8 * zm, cy2 + 12 * zm); ctx.stroke();
        } else {                        // otherwise a string of sausages
          ctx.fillStyle = '#9a4638';
          for (let q = 0; q < 4; q++) { ctx.beginPath(); ctx.ellipse(X + sway * 0.4 + (q % 2 ? 1 : -1) * 0.8 * zm, Y0 + (4 + q * 2.8) * zm, 1.7 * zm, 1.5 * zm, 0, 0, TAU); ctx.fill(); }
        }
      }
      // chopping block with a cleaver stuck in it, and a tub of water
      const bp = onSouth ? [x + w - 0.15, y + h + 0.5] : [x + w + 0.5, y + h - 0.15], BX = this.px(bp[0], bp[1]), BY = this.py(bp[0], bp[1], 0);
      this.shadow(bp[0], bp[1], 0.2, 0.14);
      ctx.fillStyle = '#6e4e2e'; ctx.fillRect(BX - 3.6 * zm, BY - 6 * zm, 7.2 * zm, 6 * zm);
      ctx.fillStyle = '#a07a48'; ctx.beginPath(); ctx.ellipse(BX, BY - 6 * zm, 3.6 * zm, 1.7 * zm, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(80,50,22,0.6)'; ctx.lineWidth = 0.5 * zm; ctx.beginPath(); ctx.ellipse(BX, BY - 6 * zm, 2 * zm, 0.9 * zm, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 1.2 * zm; ctx.beginPath(); ctx.moveTo(BX + 1 * zm, BY - 6.6 * zm); ctx.lineTo(BX + 3.2 * zm, BY - 11 * zm); ctx.stroke();
      ctx.fillStyle = '#c8ccd4'; ctx.beginPath(); ctx.moveTo(BX - 1.8 * zm, BY - 7 * zm); ctx.lineTo(BX + 1.6 * zm, BY - 6.8 * zm); ctx.lineTo(BX + 1.6 * zm, BY - 4.2 * zm); ctx.lineTo(BX - 1.8 * zm, BY - 4.6 * zm); ctx.closePath(); ctx.fill();
      const tp = onSouth ? [x + 0.3, y + h + 0.35] : [x + w + 0.35, y + 0.3], TX = this.px(tp[0], tp[1]), TY = this.py(tp[0], tp[1], 0);
      this.shadow(tp[0], tp[1], 0.22, 0.14);
      ctx.fillStyle = '#6e4a2a'; ctx.fillRect(TX - 4 * zm, TY - 6.5 * zm, 8 * zm, 6.5 * zm);
      ctx.fillStyle = '#4c80a8'; ctx.beginPath(); ctx.ellipse(TX, TY - 6.5 * zm, 4 * zm, 1.8 * zm, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#2f2f36'; ctx.lineWidth = 0.7 * zm; ctx.beginPath(); ctx.moveTo(TX - 4 * zm, TY - 4 * zm); ctx.lineTo(TX + 4 * zm, TY - 4 * zm); ctx.stroke();
    }

    extras(b) {
      const x = b.x, y = b.y, w = b.w, h = b.h, zm = this.zm;
      if (b.type === 'woodcutter') {
        const ctx = this.ctx;
        for (let k = 0; k < 3; k++) {
          const gx = x + w + 0.18, gy = y + 0.18 + k * 0.22;
          const X = this.px(gx, gy), Y = this.py(gx, gy, 0);
          ctx.fillStyle = '#7b5532'; ctx.fillRect(X - 5 * zm, Y - 3.5 * zm, 10 * zm, 3.5 * zm);
          ctx.fillStyle = '#c99a62'; ctx.beginPath(); ctx.ellipse(X + 5 * zm, Y - 1.8 * zm, 1.6 * zm, 1.8 * zm, 0, 0, TAU); ctx.fill();
        }
        const gx = x + w + 0.2, gy = y + 0.3, X = this.px(gx, gy), Y = this.py(gx, gy, 0);
        ctx.fillStyle = '#8b5e34'; ctx.fillRect(X - 4 * zm, Y - 10 * zm, 8 * zm, 3.5 * zm); ctx.fillStyle = '#c99a62'; ctx.fillRect(X - 2 * zm, Y - 14 * zm, 5 * zm, 3.5 * zm);
      } else if (b.type === 'butchery') {
        this.butcheryProps(b);
      } else if (b.type === 'quarry') {
        this.box(x + w + 0.1, y + 0.12, 0.42, 0.42, 0, 7, '#a8a8b0');
        this.box(x + w + 0.12, y + 0.62, 0.38, 0.38, 0, 5, '#8e8e98');
        this.box(x + w + 0.2, y + 0.3, 0.3, 0.3, 7, 11, '#b9b9c2');
      } else if (b.type === 'tavern') {
        const ctx = this.ctx, X = this.px(x - 0.05, y + h + 0.05), Y = this.py(x - 0.05, y + h + 0.05, 0);
        ctx.fillStyle = '#4a3828'; ctx.fillRect(X - zm, Y - 26 * zm, 2 * zm, 26 * zm); ctx.fillRect(X, Y - 26 * zm, 9 * zm, 1.8 * zm);
        ctx.fillStyle = '#d8a845'; ctx.beginPath(); ctx.arc(X + 6 * zm, Y - 20 * zm, 3.8 * zm, 0, TAU); ctx.fill();
        ctx.fillStyle = '#7a3f2e'; ctx.fillRect(X + 4.4 * zm, Y - 22 * zm, 3 * zm, 4 * zm);
      } else if (b.type === 'carpenter') {
        // planks stacked beside the workshop, taller the more boards the town has
        const stack = clamp(Math.ceil(this.town.stock.boards / 10), 0, 5);
        for (let k = 0; k < stack; k++) this.box(x + w + 0.12, y + 0.12, 0.5, 0.7, k * 2.4, k * 2.4 + 2.4, k % 2 ? '#e0bd86' : '#d3ac74');
        this.box(x + 0.1, y + h + 0.14, 0.38, 0.14, 0, 5, '#8b5a2b');   // sawhorse out the front
      } else if (b.type === 'arborist') {
        // seedlings waiting to be planted
        const ctx = this.ctx;
        for (let k = 0; k < 4; k++) {
          const X = this.px(x + w + 0.25, y + 0.2 + k * 0.4), Y = this.py(x + w + 0.25, y + 0.2 + k * 0.4, 0);
          ctx.fillStyle = '#7b5a3a'; ctx.fillRect(X - 2 * zm, Y - 3 * zm, 4 * zm, 3 * zm);
          ctx.fillStyle = '#4f9a46'; ctx.beginPath(); ctx.moveTo(X, Y - 10 * zm); ctx.lineTo(X + 3 * zm, Y - 3 * zm); ctx.lineTo(X - 3 * zm, Y - 3 * zm); ctx.closePath(); ctx.fill();
        }
      } else if (b.type === 'hunter') {
        // antlers over the door and a hide stretched on a frame
        const ctx = this.ctx, X = this.px(x + w / 2, y + h), Y = this.py(x + w / 2, y + h, d_h(b) + 3);
        ctx.strokeStyle = '#e4d8b4'; ctx.lineWidth = 1.2 * zm; ctx.beginPath();
        for (const sd of [-1, 1]) { ctx.moveTo(X, Y); ctx.lineTo(X + sd * 5 * zm, Y - 5 * zm); ctx.moveTo(X + sd * 3 * zm, Y - 3 * zm); ctx.lineTo(X + sd * 3.4 * zm, Y - 7 * zm); ctx.moveTo(X + sd * 4.4 * zm, Y - 4.4 * zm); ctx.lineTo(X + sd * 7.6 * zm, Y - 4.8 * zm); }
        ctx.stroke();
        const hx = this.px(x + w + 0.2, y + 0.6), hy = this.py(x + w + 0.2, y + 0.6, 0);
        ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 1.2 * zm; ctx.beginPath(); ctx.moveTo(hx - 5 * zm, hy); ctx.lineTo(hx - 5 * zm, hy - 12 * zm); ctx.moveTo(hx + 5 * zm, hy); ctx.lineTo(hx + 5 * zm, hy - 12 * zm); ctx.stroke();
        ctx.fillStyle = '#b98a58'; ctx.fillRect(hx - 4.4 * zm, hy - 11.4 * zm, 8.8 * zm, 8 * zm);
      } else if (b.type === 'boatyard') {
        // a stack of planks and an upturned hull on trestles
        this.box(x + w + 0.12, y + 0.1, 0.4, 0.9, 0, 4, '#c9a066');
        const hgx = b.side === 'y' ? x + w + 0.8 : x + w * 0.5, hgy = b.side === 'y' ? y + h * 0.5 + 0.5 : y + h + 0.7;   // beside the door side, never behind the building
        const ctx = this.ctx, hx = this.px(hgx, hgy), hy = this.py(hgx, hgy, 5);
        ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.ellipse(hx, hy, 11 * zm, 3.8 * zm, -0.45, 0, TAU); ctx.fill();
        ctx.fillStyle = '#9a6a3c'; ctx.beginPath(); ctx.ellipse(hx, hy - 1.4 * zm, 9.4 * zm, 2.6 * zm, -0.45, 0, TAU); ctx.fill();
      } else if (b.type === 'workshop') {
        // a ladder leaning on the east wall and a barrel of nails
        this.leanLadder('R', x + w, y + 0.45, 24);
        const ctx = this.ctx;
        const bx = this.px(x + w + 0.2, y + h - 0.2), by = this.py(x + w + 0.2, y + h - 0.2, 0);
        ctx.fillStyle = '#7a5a36'; ctx.fillRect(bx - 3 * zm, by - 6 * zm, 6 * zm, 6 * zm); ctx.fillStyle = '#4a3a28'; ctx.fillRect(bx - 3 * zm, by - 4.4 * zm, 6 * zm, 0.8 * zm);
      } else if (b.type === 'police') {
        // blue lamp over the door
        const ctx = this.ctx, lx = b.side === 'y' ? b.doorX + 0.5 : x + w, ly = b.side === 'y' ? y + h : b.doorY + 0.5, X = this.px(lx, ly), Y = this.py(lx, ly, 22);
        ctx.fillStyle = '#4f86d6'; ctx.beginPath(); ctx.arc(X, Y, 2.6 * zm, 0, TAU); ctx.fill();
        ctx.fillStyle = '#2b3a5a'; ctx.fillRect(X - 1 * zm, Y + 2 * zm, 2 * zm, 3 * zm);
        this.glows.push({ x: X, y: Y, r: 28 * zm, a: 0.7, always: 0.12 });
      } else if (b.type === 'clinic') {
        // a raised bed of healing herbs along the east wall and a bench for those waiting, both kept clear of the door
        const east = b.side !== 'y', py0 = y + (east && b.doorY === y ? 1.05 : 0.1);
        this.box(x + w + 0.12, py0, 0.34, 0.8, 0, 4, '#7a5836');
        this.box(x + w + 0.16, py0 + 0.04, 0.26, 0.72, 4, 4.4, '#4a3524');
        const ctx = this.ctx, herbs = ['#5fa04a', '#7fb86a', '#4f8a5a', '#8a6fb8', '#e8e2c8'];
        for (let k = 0; k < 10; k++) {
          const gx = x + w + 0.22 + (k % 2) * 0.14, gy = py0 + 0.1 + Math.floor(k / 2) * 0.145, X = this.px(gx, gy), Y = this.py(gx, gy, 4.4);
          ctx.fillStyle = herbs[k % 3]; ctx.beginPath(); ctx.ellipse(X, Y - 1.8 * zm, 2.3 * zm, 2 * zm, 0, 0, TAU); ctx.fill();
          if (k % 3 === 0) { ctx.fillStyle = herbs[3 + (k % 2)]; ctx.beginPath(); ctx.arc(X + 0.5 * zm, Y - 3.4 * zm, 0.9 * zm, 0, TAU); ctx.fill(); }
        }
        if (east) { // door on the east wall: the bench goes along the south one
          this.box(x + 0.66, y + h + 0.14, 0.05, 0.05, 0, 4, '#5a3d22'); this.box(x + 1.22, y + h + 0.14, 0.05, 0.05, 0, 4, '#5a3d22');
          this.box(x + 0.6, y + h + 0.1, 0.72, 0.22, 4, 5.2, '#a07444');
        } else {
          this.box(x + w + 0.16, y + 1.22, 0.05, 0.05, 0, 4, '#5a3d22'); this.box(x + w + 0.16, y + 1.78, 0.05, 0.05, 0, 4, '#5a3d22');
          this.box(x + w + 0.12, y + 1.16, 0.22, 0.72, 4, 5.2, '#a07444');
        }
      } else if (b.type === 'fishery') {
        // drying rack with a few fish
        const ctx = this.ctx, X = this.px(x + w + 0.2, y + 0.35), Y = this.py(x + w + 0.2, y + 0.35, 0);
        ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 1.3 * zm; ctx.beginPath();
        ctx.moveTo(X - 7 * zm, Y); ctx.lineTo(X - 7 * zm, Y - 13 * zm); ctx.moveTo(X + 7 * zm, Y); ctx.lineTo(X + 7 * zm, Y - 13 * zm);
        ctx.moveTo(X - 8 * zm, Y - 12 * zm); ctx.lineTo(X + 8 * zm, Y - 12 * zm); ctx.stroke();
        for (let k = 0; k < 3; k++) { ctx.save(); ctx.translate(X + (k - 1) * 4.6 * zm, Y - 8 * zm); ctx.rotate(Math.PI / 2); drawIcon(ctx, 'fish', 0, 0, 7 * zm); ctx.restore(); }
      } else if (b.type === 'shed') {
        this.drawStock(b);
      } else if (b.type === 'hut' || b.type === 'house') {
        // little flower bed / barrel
        const X = this.px(x + w + 0.18, y + h - 0.2), Y = this.py(x + w + 0.18, y + h - 0.2, 0), ctx = this.ctx;
        ctx.fillStyle = '#7b5a3a'; ctx.fillRect(X - 2 * zm, Y - 4 * zm, 4 * zm, 4 * zm);
      }
    }

    // Where the signboard goes: flat on the wall beside the door (taking a window's place), above the
    // door on the town hall, over the door of the windmill. Markets and wells are handled separately.
    signSpec(b) {
      if (!SIGN_ICON[b.type] || b.type === 'market' || b.type === 'well' || b.state !== 'done') return null;
      const d = b.def;
      if (b.type === 'windmill') return { face: 'R', plane: b.x + b.w - 0.09, u: b.y + 1.02, z: 15, size: 10 };   // on the east wall, clear of the sails
      if (b.type === 'townhall') return { face: 'L', plane: b.y + b.h + 0.01, u: b.x + b.w / 2, z: 24, size: 10 };
      const doorU = b.side === 'y' ? b.doorX + 0.5 : b.doorY + 0.5;
      const lo = b.side === 'y' ? b.x : b.y, len = b.side === 'y' ? b.w : b.h;
      const u = doorU + 0.62 > lo + len - 0.2 ? doorU - 0.62 : doorU + 0.62, z = Math.min(d.wallH * 0.5, 17);
      return b.side === 'y' ? { face: 'L', plane: b.y + b.h + 0.01, u, z, size: 11.5 } : { face: 'R', plane: b.x + b.w + 0.01, u, z, size: 11.5 };
    }

    drawSign(b) {
      const key = SIGN_ICON[b.type];
      if (!key) return;
      if (b.type === 'well') return this.wellSign(b, key);
      if (b.type === 'market') return this.wallPlaque('L', b.y + 0.1 + 0.85, b.x + 1.46, 4.6, 8, key);   // on the front of the middle stall
      const sp = this.signSpec(b);
      if (sp) this.wallPlaque(sp.face, sp.plane, sp.u, sp.z, sp.size, key);
    }

    // a board nailed flat to a wall, skewed to the wall's plane so it sits properly in the isometric view
    wallPlaque(face, plane, u, z, S, key) {
      const ctx = this.ctx, zm = this.zm;
      const gx = face === 'L' ? u : plane, gy = face === 'L' ? plane : u;
      const e = this.px(gx, gy), f = this.py(gx, gy, z);
      ctx.save();
      const slope = HH / HW;   // how steeply a wall's horizontal edge runs on screen
      ctx.transform(zm, face === 'L' ? slope * zm : -slope * zm, 0, zm, e, f);
      ctx.fillStyle = 'rgba(15,10,6,0.3)'; ctx.fillRect(-S / 2 + 1, -S / 2 + 1, S + 2.6, S + 2.6);
      ctx.fillStyle = '#4a3320'; ctx.fillRect(-S / 2 - 1.3, -S / 2 - 1.3, S + 2.6, S + 2.6);
      ctx.fillStyle = '#eadfbf'; ctx.fillRect(-S / 2, -S / 2, S, S);
      drawIcon(ctx, key, 0, 0.2, S * 0.78);
      ctx.fillStyle = '#2a1c10';
      for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.arc(nx * (S / 2 + 0.2), ny * (S / 2 + 0.2), 0.55, 0, TAU); ctx.fill(); }
      ctx.restore();
      this.glows.push({ x: e, y: f, r: 14 * zm, a: 0.28 });
    }

    // the well's sign hangs from the underside of its little roof, between the two posts
    wellSign(b, key) {
      const ctx = this.ctx, zm = this.zm, cx = b.x + 0.5, cy = b.y + 0.5;
      const X = this.px(cx, cy), Y = this.py(cx, cy, 0), S = 7.6 * zm, sy = Y - 19.5 * zm;
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 0.8 * zm; ctx.beginPath();
      ctx.moveTo(X - S / 2.6, Y - 25 * zm); ctx.lineTo(X - S / 2.6, sy - S / 2); ctx.moveTo(X + S / 2.6, Y - 25 * zm); ctx.lineTo(X + S / 2.6, sy - S / 2); ctx.stroke();
      ctx.fillStyle = '#4a3320'; ctx.fillRect(X - S / 2 - 1.1 * zm, sy - S / 2 - 1.1 * zm, S + 2.2 * zm, S + 2.2 * zm);
      ctx.fillStyle = '#eadfbf'; ctx.fillRect(X - S / 2, sy - S / 2, S, S);
      drawIcon(ctx, key, X, sy + 0.2 * zm, S * 0.8);
    }

    // a ladder leaning against a wall: face 'L' is the +y wall (u along x), face 'R' the +x wall (u along y)
    leanLadder(face, plane, u, height) {
      const col = '#8a6a44', lo = 0.34, hi = 0.03, half = 0.15;
      const P = (out, along, z) => (face === 'L' ? [along, plane + out, z] : [plane + out, along, z]);
      for (const s of [-half, half]) this.line(col, 1.3, [].concat(P(lo, u + s, 0), P(hi, u + s, height)));
      for (let k = 1; k < 7; k++) { const t = k / 7, out = lo + (hi - lo) * t; this.line(col, 1, [].concat(P(out, u - half, height * t), P(out, u + half, height * t))); }
    }

    // the ladder a handyman leans on the building he is mending, beside the door
    repairLadder(b) {
      const h = Math.min(b.def.wallH * 0.85, 40);
      if (b.side === 'y') { const u = b.doorX + 0.5 + 0.75 > b.x + b.w - 0.2 ? b.doorX + 0.5 - 0.75 : b.doorX + 0.5 + 0.75; this.leanLadder('L', b.y + b.h, u, h); }
      else { const u = b.doorY + 0.5 + 0.75 > b.y + b.h - 0.2 ? b.doorY + 0.5 - 0.75 : b.doorY + 0.5 + 0.75; this.leanLadder('R', b.x + b.w, u, h); }
    }

    // grime on the walls, cracks and moss once a building has been left to wear out
    wearWalls(b) {
      const wear = 1 - b.cond / 100, d = b.def, ctx = this.ctx;
      ctx.globalAlpha = Math.min(0.55, wear * 0.7); this.box(b.x + 0.01, b.y + 0.01, b.w - 0.02, b.h - 0.02, 0, d.wallH, '#2d2820'); ctx.globalAlpha = 1;
      let s = Math.floor(b.seed * 1e6); const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const n = Math.floor(wear * 9);
      for (let k = 0; k < n; k++) {
        const z = 2 + rnd() * d.wallH * 0.55;
        if (k % 2) { const u = b.x + 0.15 + rnd() * (b.w - 0.3); this.line('rgba(30,22,16,0.65)', 0.8, [u, b.y + b.h, z, u + 0.08, b.y + b.h, z + 4, u - 0.04, b.y + b.h, z + 8]); }
        else { const u = b.y + 0.15 + rnd() * (b.h - 0.3); this.line('rgba(30,22,16,0.65)', 0.8, [b.x + b.w, u, z, b.x + b.w, u + 0.08, z + 4, b.x + b.w, u - 0.04, z + 8]); }
      }
      if (wear > 0.3) {
        for (let k = 0; k < 3; k++) {
          const u = b.x + 0.1 + rnd() * (b.w - 0.4);
          this.poly('rgba(72,112,52,0.55)', [u, b.y + b.h, 0, u + 0.3, b.y + b.h, 0, u + 0.26, b.y + b.h, 4 + rnd() * 4, u + 0.04, b.y + b.h, 3 + rnd() * 3]);
        }
      }
    }

    // missing shingles on the front roof slope
    wearRoof(b) {
      const d = b.def, wear = 1 - b.cond / 100;
      if (wear < 0.3 || !d.ridge) return;
      let s = Math.floor(b.seed * 3e6); const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const z0 = d.wallH, rh = d.roofH, o = 0.11, n = Math.floor((wear - 0.2) * 10);
      const P = d.ridge === 'y'
        ? (u, v) => [b.x + b.w + o - v * (b.w / 2 + o), b.y - o + u * (b.h + 2 * o), z0 + v * rh]
        : (u, v) => [b.x - o + u * (b.w + 2 * o), b.y + b.h + o - v * (b.h / 2 + o), z0 + v * rh];
      for (let k = 0; k < n; k++) {
        const u = rnd() * 0.78, v = 0.15 + rnd() * 0.6, su = 0.17, sv = 0.15;
        this.poly('rgba(24,18,14,0.78)', [].concat(P(u, v), P(u + su, v), P(u + su, v + sv), P(u, v + sv)));
      }
    }

    // milk bottles left on the doorstep
    doorMilk(b) {
      const ctx = this.ctx, zm = this.zm, n = Math.min(3, Math.round(b.milk));
      const gx = b.side === 'y' ? b.doorX + 0.78 : b.x + b.w + 0.2, gy = b.side === 'y' ? b.y + b.h + 0.2 : b.doorY + 0.78;
      for (let k = 0; k < n; k++) {
        const X = this.px(gx + (b.side === 'y' ? k * 0.1 : 0), gy + (b.side === 'y' ? 0 : k * 0.1)), Y = this.py(gx, gy, 0);
        ctx.fillStyle = '#f6fbff'; ctx.fillRect(X - 1.1 * zm, Y - 4.6 * zm, 2.2 * zm, 4.6 * zm);
        ctx.fillStyle = '#4f86c6'; ctx.fillRect(X - 0.9 * zm, Y - 5.6 * zm, 1.8 * zm, 1.2 * zm);
      }
    }

    // ------------------------------------------------------------------ dairy farm
    isPasture(i) { const o = this.town.buildings[this.town.world.occ[i]]; return !!o && o.type === 'dairy'; }

    drawDairy(b) {
      const ctx = this.ctx, zm = this.zm, x = b.x, y = b.y, w = b.w, h = b.h;
      // post-and-rail fence round the pasture, with a gap by the gate
      const gate = (gx, gy) => (b.side === 'y' ? (gy >= y + h - 0.01 && gx >= b.doorX && gx < b.doorX + 1) : (gx >= x + w - 0.01 && gy >= b.doorY && gy < b.doorY + 1));
      const rail = (x0, y0, x1, y1) => {
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        if (gate(mx, my)) return;
        this.line('#9a7a52', 0.9, [x0, y0, 4, x1, y1, 4]); this.line('#9a7a52', 0.9, [x0, y0, 7.5, x1, y1, 7.5]);
      };
      const post = (px, py) => { if (!gate(px, py)) this.box(px - 0.04, py - 0.04, 0.08, 0.08, 0, 9, '#8b6b49'); };
      for (let i = 0; i <= w; i++) { post(x + i, y); post(x + i, y + h); if (i < w) { rail(x + i, y, x + i + 1, y); rail(x + i, y + h, x + i + 1, y + h); } }
      for (let j = 0; j <= h; j++) { post(x, y + j); post(x + w, y + j); if (j < h) { rail(x, y + j, x, y + j + 1); rail(x + w, y + j, x + w, y + j + 1); } }
      // a little red barn in the back corner, a water trough and hay
      const bx = x + 0.15, by = y + 0.1;
      this.box(bx, by, 1.8, 1.0, 0, 20, '#a8442e');
      this.poly('#5a2f22', [bx + 1.8, by + 0.35, 0, bx + 1.8, by + 0.65, 0, bx + 1.8, by + 0.65, 13, bx + 1.8, by + 0.35, 13]);
      this.gable(bx, by, 1.8, 1.0, 20, 11, 'x', '#6e3a2a', '#a8442e', this.pal.snow);
      this.box(x + w - 1.2, y + h - 0.7, 0.8, 0.3, 0, 3.2, '#8b6b49');
      this.poly('#5a93c4', [x + w - 1.15, y + h - 0.65, 3.2, x + w - 0.45, y + h - 0.65, 3.2, x + w - 0.45, y + h - 0.45, 3.2, x + w - 1.15, y + h - 0.45, 3.2]);
      const hay = this.px(x + w - 0.5, y + 0.45), hayY = this.py(x + w - 0.5, y + 0.45, 0);
      ctx.fillStyle = '#d9b84a'; ctx.beginPath(); ctx.ellipse(hay, hayY - 3.5 * zm, 4.5 * zm, 3.6 * zm, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#b89a34'; ctx.fillRect(hay - 4.5 * zm, hayY - 3.6 * zm, 9 * zm, 0.9 * zm);
    }

    ensureCows(b) {
      if (b.cows) return;
      b.cows = [];
      for (let k = 0; k < 4; k++) {
        const cx = b.x + 0.6 + Math.random() * (b.w - 1.2), cy = b.y + 1.3 + Math.random() * (b.h - 1.8);
        b.cows.push({ x: cx, y: cy, tx: cx, ty: cy, wait: Math.random() * 4, face: Math.random() < 0.5 ? 1 : -1, phase: Math.random() * 6, spots: k, graze: 0 });
      }
    }

    stepCows(b, dt) {
      for (const c of b.cows) {
        c.phase += dt;
        c.wait -= dt;
        if (c.wait > 0) { c.graze = Math.min(1, c.graze + dt * 2); continue; }
        c.graze = Math.max(0, c.graze - dt * 3);
        const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
        if (d < 0.12) {
          c.tx = b.x + 0.6 + Math.random() * (b.w - 1.2); c.ty = b.y + 1.3 + Math.random() * (b.h - 1.8); c.wait = 2 + Math.random() * 6;
        } else {
          const v = Math.min(d, 0.28 * dt); c.x += dx / d * v; c.y += dy / d * v;
          const sdx = dx - dy; if (Math.abs(sdx) > 0.01) c.face = sdx > 0 ? 1 : -1;
        }
      }
    }

    drawCow(c) {
      const ctx = this.ctx, zm = this.zm * 1.3, X = this.px(c.x, c.y), Y = this.py(c.x, c.y, 0), f = c.face;
      const walking = c.wait <= 0, sw = walking ? Math.sin(c.phase * 5) * 1.6 * zm : 0, dip = c.graze * 3 * zm;
      ctx.strokeStyle = '#4a3a30'; ctx.lineWidth = 1.2 * zm; ctx.lineCap = 'round'; ctx.beginPath();
      for (const [o, s] of [[3.4, sw], [2.2, -sw], [-3, -sw], [-4.2, sw]]) { ctx.moveTo(X + f * o * zm, Y - 5 * zm); ctx.lineTo(X + f * o * zm + s, Y); }
      ctx.stroke(); ctx.lineCap = 'butt';
      ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.ellipse(X, Y - 7 * zm, 6.2 * zm, 3.4 * zm, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2a2622';
      const patches = [[[-2, -8.2, 2.2, 1.5], [2.2, -6.6, 1.7, 1.3]], [[-3, -6.6, 2, 1.6]], [[0.4, -8.4, 2.4, 1.4], [-3.4, -7, 1.4, 1.2]], [[3, -8, 1.8, 1.4], [-1, -6.2, 2.2, 1]]][c.spots % 4];
      for (const p of patches) { ctx.beginPath(); ctx.ellipse(X + f * p[0] * zm, Y + p[1] * zm, p[2] * zm, p[3] * zm, 0, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#f0a8a8'; ctx.beginPath(); ctx.ellipse(X - f * 2 * zm, Y - 4 * zm, 1.8 * zm, 1.1 * zm, 0, 0, TAU); ctx.fill();
      const hx = X + f * 7.6 * zm, hy = Y - 8 * zm + dip;
      ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.ellipse(hx, hy, 2.5 * zm, 2 * zm, f * 0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f0b8b0'; ctx.beginPath(); ctx.ellipse(hx + f * 1.8 * zm, hy + 0.8 * zm, 1.2 * zm, 0.9 * zm, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); ctx.moveTo(hx - f * 0.6 * zm, hy - 1.8 * zm); ctx.lineTo(hx - f * 1.4 * zm, hy - 3.4 * zm); ctx.moveTo(hx + f * 0.4 * zm, hy - 1.8 * zm); ctx.lineTo(hx + f * 0.9 * zm, hy - 3.4 * zm); ctx.stroke();
      ctx.fillStyle = '#16120e'; ctx.beginPath(); ctx.arc(hx + f * 0.4 * zm, hy - 0.5 * zm, 0.45 * zm, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#d8cfc0'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); ctx.moveTo(X - f * 6 * zm, Y - 8.4 * zm); ctx.quadraticCurveTo(X - f * 8 * zm, Y - 5 * zm, X - f * 7.2 * zm, Y - 3 * zm + Math.sin(c.phase * 3) * zm); ctx.stroke();
    }

    // the shed's stockpiles grow with what the town has stored: log pile, stone blocks, grain sacks
    drawStock(b) {
      const st = this.town.stock, ctx = this.ctx, zm = this.zm;
      const x0 = b.x + b.w + 0.12, y0 = b.y + 0.08;
      const logs = clamp(Math.ceil(st.wood / 45), st.wood > 0 ? 1 : 0, 10);
      const rows = [4, 3, 2, 1];
      let n = 0;
      for (let r = 0; r < rows.length && n < logs; r++) {
        for (let k = 0; k < rows[r] && n < logs; k++, n++) {
          // a round log lying along the x axis: thick rounded stroke + lighter cut end
          const gy = y0 + 0.1 + k * 0.16 + r * 0.08, z = 2 + r * 3.6;
          const ax = this.px(x0, gy), ay = this.py(x0, gy, z), bx = this.px(x0 + 0.5, gy), by = this.py(x0 + 0.5, gy, z);
          ctx.lineCap = 'round'; ctx.strokeStyle = n % 2 ? '#7d4f26' : '#8b5a2b'; ctx.lineWidth = 3.8 * zm;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.lineCap = 'butt';
          ctx.fillStyle = '#d9a86c'; ctx.beginPath(); ctx.arc(bx, by, 1.9 * zm, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#8a5a2c'; ctx.lineWidth = 0.6 * zm; ctx.beginPath(); ctx.arc(bx, by, 1 * zm, 0, TAU); ctx.stroke();
        }
      }
      const stones = clamp(Math.ceil(st.stone / 35), st.stone > 0 ? 1 : 0, 9);
      n = 0;
      for (let r = 0; r < 3 && n < stones; r++) {
        for (let k = 0; k < 3 - r && n < stones; k++, n++) {
          const gy = 0.85 + y0 + k * 0.2 + r * 0.1, z = r * 4.5;
          this.box(x0 + 0.08 + r * 0.04, gy, 0.22, 0.19, z, z + 4.5, n % 2 ? '#9a9aa4' : '#aeaeb8');
        }
      }
      const sacks = clamp(Math.ceil(st.food / 55), st.food > 0 ? 1 : 0, 8);
      n = 0;
      for (let r = 0; r < 3 && n < sacks; r++) {
        for (let k = 0; k < 3 - (r ? 1 : 0) && n < sacks; k++, n++) {
          const gx = x0 + 0.18 + (r ? 0.1 : 0) + (k % 2) * 0.05, gy = y0 + 1.5 + k * 0.2 - (r ? 0.1 : 0);
          const X = this.px(gx, gy), Y = this.py(gx, gy, r * 5);
          ctx.fillStyle = '#d6c08e'; ctx.beginPath(); ctx.ellipse(X, Y - 3 * zm, 3.4 * zm, 3.2 * zm, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#b8a070'; ctx.beginPath(); ctx.ellipse(X + zm, Y - 2.2 * zm, 1.8 * zm, 2.4 * zm, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#d6c08e'; ctx.fillRect(X - 1 * zm, Y - 7 * zm, 2 * zm, 2 * zm);
        }
      }
    }

    drawSite(b) {
      const d = b.def, x = b.x, y = b.y, w = b.w, h = b.h, ctx = this.ctx, zm = this.zm;
      const p = Math.min(1, b.progress / d.work);
      this.poly('rgba(94,70,48,0.9)', [x, y, 0, x + w, y, 0, x + w, y + h, 0, x, y + h, 0]);
      if (d.field) {
        for (const [cx, cy] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) this.box(cx - 0.05, cy - 0.05, 0.1, 0.1, 0, 7, '#8b6b49');
        return;
      }
      const wh = d.wallH || 22;
      const frac = p < 0.1 ? 0 : Math.min(1, (p - 0.1) / 0.62);
      if (frac > 0) this.box(x + 0.04, y + 0.04, w - 0.08, h - 0.08, 0, Math.max(3, wh * frac), d.wall || '#a07c55', 0.95);
      const ph = wh * (0.35 + 0.65 * Math.max(frac, 0.3));
      for (const [cx, cy] of [[x - 0.05, y - 0.05], [x + w - 0.05, y - 0.05], [x + w - 0.05, y + h - 0.05], [x - 0.05, y + h - 0.05]]) this.box(cx, cy, 0.1, 0.1, 0, ph, '#9a7a52');
      this.line('#9a7a52', 1.2, [x, y + h, ph * 0.9, x + w, y + h, ph * 0.9]);
      this.line('#9a7a52', 1.2, [x + w, y, ph * 0.9, x + w, y + h, ph * 0.9]);
      if (p > 0.72 && d.roofH && d.ridge) {
        const t = (p - 0.72) / 0.28, o = 0.1, z0 = wh, rh = d.roofH * t;
        if (d.ridge === 'y') { this.line('#8b6240', 1.3, [x + w / 2, y - o, z0 + rh, x + w / 2, y + h + o, z0 + rh]); this.line('#8b6240', 1, [x, y + h, z0, x + w / 2, y + h, z0 + rh, x + w, y + h, z0]); }
        else { this.line('#8b6240', 1.3, [x - o, y + h / 2, z0 + rh, x + w + o, y + h / 2, z0 + rh]); this.line('#8b6240', 1, [x + w, y, z0, x + w, y + h / 2, z0 + rh, x + w, y + h, z0]); }
      }
      // plank pile + progress bar
      this.box(x + w + 0.15, y + h - 0.45, 0.4, 0.3, 0, 3, '#c9a066');
      const X = this.px(x + w / 2, y + h / 2), Y = this.py(x + w / 2, y + h / 2, wh + (d.roofH || 10) + 8);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(X - 14 * zm, Y, 28 * zm, 3 * zm);
      ctx.fillStyle = '#ffd24a'; ctx.fillRect(X - 14 * zm, Y, 28 * zm * p, 3 * zm);
    }

    // the farm: post-and-rail fence with a gate, a scarecrow with a crow on it, hay bales, a wheelbarrow, crows pecking
    drawFarm(b) {
      const ctx = this.ctx, zm = this.zm, x = b.x, y = b.y, w = b.w, h = b.h, pal = this.pal;
      const gate = (gx, gy) => (b.side === 'y' ? (gy >= y + h - 0.01 && gx >= b.doorX && gx < b.doorX + 1) : (gx >= x + w - 0.01 && gy >= b.doorY && gy < b.doorY + 1));
      const rail = (x0, y0, x1, y1) => { if (gate((x0 + x1) / 2, (y0 + y1) / 2)) return; this.line('#9a7a52', 0.9, [x0, y0, 3.4, x1, y1, 3.4]); this.line('#9a7a52', 0.9, [x0, y0, 7, x1, y1, 7]); };
      const post = (px, py) => { if (!gate(px, py)) this.box(px - 0.04, py - 0.04, 0.08, 0.08, 0, 8.5, '#8b6b49'); };
      for (let i = 0; i <= w; i++) { post(x + i, y); post(x + i, y + h); if (i < w) { rail(x + i, y, x + i + 1, y); rail(x + i, y + h, x + i + 1, y + h); } }
      for (let j = 0; j <= h; j++) { post(x, y + j); post(x + w, y + j); if (j < h) { rail(x, y + j, x, y + j + 1); rail(x + w, y + j, x + w, y + j + 1); } }
      if (b.state !== 'done') return;
      // scarecrow: post, crossbar, ragged shirt, sack head, straw hat
      const sx = x + 0.45, sy = y + h - 0.5, X = this.px(sx, sy), Y = this.py(sx, sy, 0);
      ctx.strokeStyle = '#6a4a2e'; ctx.lineWidth = 1.6 * zm;
      ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - 17 * zm); ctx.moveTo(X - 7 * zm, Y - 12.5 * zm); ctx.lineTo(X + 7 * zm, Y - 12.5 * zm); ctx.stroke();
      ctx.fillStyle = '#5f7fb0'; ctx.beginPath(); ctx.moveTo(X - 3.4 * zm, Y - 13.5 * zm); ctx.lineTo(X + 3.4 * zm, Y - 13.5 * zm); ctx.lineTo(X + 3 * zm, Y - 6 * zm); ctx.lineTo(X + 1.5 * zm, Y - 7.4 * zm); ctx.lineTo(X, Y - 5.6 * zm); ctx.lineTo(X - 1.5 * zm, Y - 7.4 * zm); ctx.lineTo(X - 3 * zm, Y - 6 * zm); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b86a4a'; ctx.fillRect(X - 1.2 * zm, Y - 11.4 * zm, 2.2 * zm, 2.2 * zm);
      ctx.strokeStyle = '#e0c060'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); for (const sd of [-1, 1]) { ctx.moveTo(X + sd * 7 * zm, Y - 12.5 * zm); ctx.lineTo(X + sd * 8.6 * zm, Y - 14 * zm); ctx.moveTo(X + sd * 7 * zm, Y - 12.5 * zm); ctx.lineTo(X + sd * 8.8 * zm, Y - 11.4 * zm); } ctx.stroke();
      ctx.fillStyle = '#d8c58a'; ctx.beginPath(); ctx.arc(X, Y - 17.8 * zm, 2.6 * zm, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.arc(X - 0.9 * zm, Y - 18 * zm, 0.4 * zm, 0, TAU); ctx.arc(X + 0.9 * zm, Y - 18 * zm, 0.4 * zm, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c8a24a'; ctx.beginPath(); ctx.ellipse(X, Y - 19.8 * zm, 4.8 * zm, 1.3 * zm, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(X, Y - 21 * zm, 2.4 * zm, 1.8 * zm, 0, Math.PI, TAU); ctx.fill();
      const crow = (cx2, cy2, f, peck, sc) => {
        ctx.fillStyle = '#1c1c22'; ctx.beginPath(); ctx.ellipse(cx2, cy2 - 2.2 * sc, 2.6 * sc, 1.6 * sc, f * -0.2, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(cx2 + f * 2.4 * sc, cy2 - 3.3 * sc + peck * 2 * sc, 1.2 * sc, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx2 - f * 2.4 * sc, cy2 - 2.6 * sc); ctx.lineTo(cx2 - f * 5 * sc, cy2 - 1.4 * sc); ctx.lineTo(cx2 - f * 2.4 * sc, cy2 - 1.6 * sc); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#7a6a38'; ctx.beginPath(); ctx.moveTo(cx2 + f * 3.4 * sc, cy2 - 3.2 * sc + peck * 2 * sc); ctx.lineTo(cx2 + f * 5 * sc, cy2 - 2.8 * sc + peck * 2.4 * sc); ctx.lineTo(cx2 + f * 3.4 * sc, cy2 - 2.6 * sc + peck * 2 * sc); ctx.closePath(); ctx.fill();
      };
      const day = this.night < 0.5 && this.wx.storm < 0.3;
      if (day && pal.cropH > 0.3) {
        crow(X + 6 * zm, Y - 12.5 * zm, 1, 0, zm);   // one perched on the crossbar
        for (let k = 0; k < 2; k++) { // two more pecking in the rows
          const seed = (b.id * 7 + k * 13) % 17, gx = x + 0.6 + ((seed * 0.37) % 1) * (w - 1.2), gy = y + 0.6 + ((seed * 0.61) % 1) * (h - 1.6);
          crow(this.px(gx, gy), this.py(gx, gy, 0), k ? -1 : 1, Math.max(0, Math.sin(this.t * 2.6 + k * 2.1 + b.id)), zm * 1.1);
        }
      }
      // round hay bales outside the fence on the sunny side
      for (const [bx, by] of [[x + w + 0.42, y + 0.35], [x + w + 0.45, y + 0.85]]) {
        const BX = this.px(bx, by), BY = this.py(bx, by, 0);
        ctx.fillStyle = '#c9a23e'; ctx.beginPath(); ctx.ellipse(BX, BY - 3.6 * zm, 4.3 * zm, 3.9 * zm, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e2bf55'; ctx.beginPath(); ctx.ellipse(BX - 0.5 * zm, BY - 4.1 * zm, 3.4 * zm, 3.1 * zm, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(120,88,24,0.6)'; ctx.lineWidth = 0.7 * zm; for (const r of [2.2, 1.1]) { ctx.beginPath(); ctx.ellipse(BX - 0.5 * zm, BY - 4.1 * zm, r * zm, r * 0.92 * zm, 0, 0, TAU); ctx.stroke(); }
      }
      // wheelbarrow by the gate
      const wx0 = this.px(x + 0.38, y + h + 0.42), wy0 = this.py(x + 0.38, y + h + 0.42, 0);
      ctx.fillStyle = '#8b5a2b'; ctx.beginPath(); ctx.moveTo(wx0 - 5 * zm, wy0 - 6.5 * zm); ctx.lineTo(wx0 + 3.5 * zm, wy0 - 6.5 * zm); ctx.lineTo(wx0 + 1.5 * zm, wy0 - 2.6 * zm); ctx.lineTo(wx0 - 4 * zm, wy0 - 2.6 * zm); ctx.closePath(); ctx.fill();
      if (pal.cropH > 0.85) { ctx.fillStyle = '#e0b83e'; ctx.beginPath(); ctx.ellipse(wx0 - 0.6 * zm, wy0 - 7 * zm, 3.8 * zm, 1.6 * zm, 0, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = '#2a2a30'; ctx.lineWidth = 1.1 * zm; ctx.beginPath(); ctx.arc(wx0 + 4.8 * zm, wy0 - 2.4 * zm, 2 * zm, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#6a4a2e'; ctx.lineWidth = 1 * zm; ctx.beginPath(); ctx.moveTo(wx0 - 4.4 * zm, wy0 - 3.6 * zm); ctx.lineTo(wx0 - 9 * zm, wy0 - 2.6 * zm); ctx.moveTo(wx0 - 3 * zm, wy0 - 2.6 * zm); ctx.lineTo(wx0 - 3.6 * zm, wy0); ctx.stroke();
    }

    // the well: paved apron, coursed stone ring with moss, a shingled roof on posts, a winch with rope, crank and a hanging bucket
    drawWell(b) {
      const ctx = this.ctx, zm = this.zm, cx = b.x + 0.5, cy = b.y + 0.5, t = this.t;
      this.shadow(cx + 0.1, cy + 0.1, 0.5, 0.22);
      const X = this.px(cx, cy), Y = this.py(cx, cy, 0), rx = 0.36 * HW * E * zm, ry = 0.36 * HH * E * zm, H = 9 * zm;
      // flagstone apron
      ctx.fillStyle = '#a79f93'; ctx.beginPath(); ctx.ellipse(X, Y + 1 * zm, rx * 1.42, ry * 1.42, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(70,62,54,0.5)'; ctx.lineWidth = 0.7 * zm; ctx.beginPath();
      for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.2; ctx.moveTo(X + Math.cos(a) * rx * 1.12, Y + 1 * zm + Math.sin(a) * ry * 1.12); ctx.lineTo(X + Math.cos(a) * rx * 1.42, Y + 1 * zm + Math.sin(a) * ry * 1.42); }
      ctx.stroke(); ctx.beginPath(); ctx.ellipse(X, Y + 1 * zm, rx * 1.2, ry * 1.2, 0, 0, TAU); ctx.stroke();
      // the stone wall: a cylinder, drawn as its back rim, the front face, then the lit rim
      ctx.fillStyle = '#7d7d86'; ctx.beginPath(); ctx.ellipse(X, Y, rx, ry, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#9a9aa4'; ctx.fillRect(X - rx, Y - H, rx * 2, H);
      ctx.fillStyle = '#8a8a94'; ctx.beginPath(); ctx.ellipse(X, Y, rx, ry, 0, 0, Math.PI); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(X, Y - H, rx, H);               // shaded right side
      // courses and staggered block joints
      ctx.strokeStyle = 'rgba(50,50,60,0.45)'; ctx.lineWidth = 0.8 * zm;
      for (const cz of [H / 3, (2 * H) / 3]) { ctx.beginPath(); ctx.ellipse(X, Y - cz, rx, ry, 0, 0, Math.PI); ctx.stroke(); }
      ctx.beginPath();
      for (let c = 0; c < 3; c++) for (let k = 1; k < 7; k++) {
        const a = Math.PI * (k / 7 + (c % 2 ? 0.07 : -0.01)), ex = X + Math.cos(a) * rx, ey = Y + Math.sin(a) * ry;
        ctx.moveTo(ex, ey - c * H / 3); ctx.lineTo(ex, ey - (c + 1) * H / 3);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(86,140,70,0.55)';                                       // moss at the foot and in the cracks
      for (const [mx, mw] of [[-0.55, 2.6], [-0.1, 1.8], [0.5, 2.2]]) { ctx.beginPath(); ctx.ellipse(X + mx * rx, Y + ry * Math.sqrt(1 - mx * mx) - 1 * zm, mw * zm, 1.1 * zm, 0, 0, TAU); ctx.fill(); }
      // rim and water
      ctx.fillStyle = '#b8b8c2'; ctx.beginPath(); ctx.ellipse(X, Y - H, rx, ry, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#cfcfd8'; ctx.beginPath(); ctx.ellipse(X, Y - H, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.7); ctx.lineTo(X, Y - H); ctx.fill();
      ctx.fillStyle = '#1f4f73'; ctx.beginPath(); ctx.ellipse(X, Y - H + 0.5 * zm, rx * 0.74, ry * 0.74, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2f6f9a'; ctx.beginPath(); ctx.ellipse(X, Y - H + 1 * zm, rx * 0.66, ry * 0.62, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(190,225,245,' + (0.4 + Math.sin(t * 2.2) * 0.2) + ')'; ctx.lineWidth = 0.7 * zm;
      ctx.beginPath(); ctx.ellipse(X - 0.8 * zm, Y - H + 0.8 * zm, rx * (0.28 + (Math.sin(t * 1.4) + 1) * 0.07), ry * 0.26, 0, 0, TAU); ctx.stroke();
      // posts with braces
      const pt = 26 * zm;
      ctx.fillStyle = '#6a4a2e'; ctx.fillRect(X - rx - 1.2 * zm, Y - pt, 2.4 * zm, pt - 7 * zm); ctx.fillRect(X + rx - 1.2 * zm, Y - pt, 2.4 * zm, pt - 7 * zm);
      ctx.fillStyle = '#4e351f'; ctx.fillRect(X + rx + 0.4 * zm, Y - pt, 0.8 * zm, pt - 7 * zm);
      ctx.strokeStyle = '#6a4a2e'; ctx.lineWidth = 1.2 * zm; ctx.beginPath();
      ctx.moveTo(X - rx, Y - 17 * zm); ctx.lineTo(X - rx + 4 * zm, Y - 24 * zm); ctx.moveTo(X + rx, Y - 17 * zm); ctx.lineTo(X + rx - 4 * zm, Y - 24 * zm); ctx.stroke();
      // winch beam, rope coil, crank
      ctx.fillStyle = '#7a5634'; ctx.fillRect(X - rx - 3 * zm, Y - 21 * zm, rx * 2 + 6 * zm, 2.4 * zm);
      ctx.fillStyle = '#c9b27a'; ctx.fillRect(X - 3.4 * zm, Y - 21.6 * zm, 6.8 * zm, 3.6 * zm);
      ctx.strokeStyle = 'rgba(120,96,50,0.8)'; ctx.lineWidth = 0.6 * zm; ctx.beginPath(); for (let k = -2; k <= 2; k++) { ctx.moveTo(X + k * 1.3 * zm, Y - 21.6 * zm); ctx.lineTo(X + k * 1.3 * zm, Y - 18 * zm); } ctx.stroke();
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.2 * zm; ctx.beginPath(); ctx.moveTo(X + rx + 3 * zm, Y - 19.8 * zm); ctx.lineTo(X + rx + 6.4 * zm, Y - 19.8 * zm); ctx.lineTo(X + rx + 6.4 * zm, Y - 15.4 * zm); ctx.stroke();
      ctx.fillStyle = '#8a6a44'; ctx.fillRect(X + rx + 5.4 * zm, Y - 16.4 * zm, 2 * zm, 2.2 * zm);
      // rope and the bucket, swinging a little
      const sw = Math.sin(t * 1.3 + b.id) * 0.5 * zm;
      ctx.strokeStyle = '#b89a56'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); ctx.moveTo(X, Y - 18 * zm); ctx.lineTo(X + sw, Y - 13 * zm); ctx.stroke();
      ctx.fillStyle = '#7a5634'; ctx.beginPath(); ctx.moveTo(X + sw - 2.8 * zm, Y - 13 * zm); ctx.lineTo(X + sw + 2.8 * zm, Y - 13 * zm); ctx.lineTo(X + sw + 2.2 * zm, Y - 8.6 * zm); ctx.lineTo(X + sw - 2.2 * zm, Y - 8.6 * zm); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#2f2f36'; ctx.lineWidth = 0.8 * zm; ctx.beginPath(); ctx.moveTo(X + sw - 2.6 * zm, Y - 11.6 * zm); ctx.lineTo(X + sw + 2.6 * zm, Y - 11.6 * zm); ctx.moveTo(X + sw - 2.3 * zm, Y - 9.6 * zm); ctx.lineTo(X + sw + 2.3 * zm, Y - 9.6 * zm); ctx.stroke();
      // roof: two shingled planes, ridge and a finial
      const rl = X - rx - 4.2 * zm, rr = X + rx + 4.2 * zm, eave = Y - 25 * zm, peak = Y - 34 * zm;
      ctx.fillStyle = '#a0522d'; ctx.beginPath(); ctx.moveTo(rl, eave); ctx.lineTo(X, peak); ctx.lineTo(X, eave + 1.6 * zm); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a3c1e'; ctx.beginPath(); ctx.moveTo(X, peak); ctx.lineTo(rr, eave); ctx.lineTo(X, eave + 1.6 * zm); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(40,16,8,0.4)'; ctx.lineWidth = 0.7 * zm; ctx.beginPath();
      for (let k = 1; k <= 3; k++) { const f = k / 4, yy = peak + (eave - peak) * f; ctx.moveTo(X - (X - rl) * f, yy); ctx.lineTo(X + 0, yy + 1.6 * zm * f); ctx.moveTo(X, yy + 1.6 * zm * f); ctx.lineTo(X + (rr - X) * f, yy); }
      ctx.stroke();
      ctx.strokeStyle = '#d8b090'; ctx.lineWidth = 1 * zm; ctx.beginPath(); ctx.moveTo(rl, eave); ctx.lineTo(X, peak); ctx.lineTo(rr, eave); ctx.stroke();
      ctx.fillStyle = '#4e351f'; ctx.fillRect(X - 0.7 * zm, peak - 2.4 * zm, 1.4 * zm, 2.6 * zm);
      // a few flowers by the base
      ctx.fillStyle = '#e9679a'; ctx.beginPath(); ctx.arc(X - rx * 1.25, Y + ry * 0.7, 1 * zm, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f4d23a'; ctx.beginPath(); ctx.arc(X + rx * 1.18, Y + ry * 0.9, 1 * zm, 0, TAU); ctx.fill();
    }

    // the market: cobbled floor, three stalls (orchard, bakery, greengrocer) with scalloped awnings, goods, shelves and lanterns,
    // plus bunting, barrels, crates and sacks on the square in front
    drawMarket(b) {
      const x = b.x, y = b.y, ctx = this.ctx, zm = this.zm, t = this.t;
      this.poly('#c8b08a', [x, y, 0, x + b.w, y, 0, x + b.w, y + b.h, 0, x, y + b.h, 0]);
      // cobbles: faint staggered joints and a few worn patches
      const cb = [];
      for (let r = 0; r * 0.25 <= b.h + 0.001; r++) cb.push([x, y + r * 0.25, 0], [x + b.w, y + r * 0.25, 0]);
      for (let r = 0; r * 0.25 < b.h; r++) for (let c = 0; c * 0.25 < b.w; c++) { const u = x + c * 0.25 + (r % 2) * 0.125; if (u < x + b.w) cb.push([u, y + r * 0.25, 0], [u, y + r * 0.25 + 0.25, 0]); }
      ctx.strokeStyle = 'rgba(90,70,44,0.16)'; ctx.lineWidth = 0.7 * zm; ctx.beginPath();
      for (let i = 0; i < cb.length; i += 2) { const p = cb[i], q = cb[i + 1]; ctx.moveTo(this.px(p[0], p[1]), this.py(p[0], p[1], 0)); ctx.lineTo(this.px(q[0], q[1]), this.py(q[0], q[1], 0)); }
      ctx.stroke();
      this.ellipseAt(x + 0.8, y + 1.55, 0, 0.3, 'rgba(120,96,60,0.18)'); this.ellipseAt(x + 2.2, y + 1.7, 0, 0.35, 'rgba(120,96,60,0.16)');
      const cols = ['#c0392b', '#2e86c1', '#d4a017'];
      const goods = [
        (sx, by) => {   // orchard: crates of apples and pears
          for (const [cx2, col, n2] of [[sx + 0.08, '#d9462e', 5], [sx + 0.4, '#e6c84a', 4]]) {
            this.box(cx2, by + 0.54, 0.3, 0.24, 9, 12, '#a87b46');
            for (let k = 0; k < n2; k++) { const gx = cx2 + 0.05 + (k % 3) * 0.1, gy = by + 0.6 + Math.floor(k / 3) * 0.1; ctx.fillStyle = k % 4 === 3 ? '#8cc04a' : col; ctx.beginPath(); ctx.arc(this.px(gx, gy), this.py(gx, gy, 13), 1.7 * zm, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(this.px(gx, gy) - 0.7 * zm, this.py(gx, gy, 13) - 1.2 * zm, 0.7 * zm, 0.7 * zm); }
          }
        },
        (sx, by) => {   // bakery: loaves, baguettes and a pie
          for (let k = 0; k < 4; k++) { const gx = sx + 0.15 + k * 0.13, gy = by + 0.62; ctx.fillStyle = '#c8873a'; ctx.beginPath(); ctx.ellipse(this.px(gx, gy), this.py(gx, gy, 10.2), 2.5 * zm, 1.8 * zm, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#8e5a22'; ctx.lineWidth = 0.6 * zm; ctx.beginPath(); ctx.moveTo(this.px(gx, gy) - 1 * zm, this.py(gx, gy, 10.2) - 0.8 * zm); ctx.lineTo(this.px(gx, gy) + 1 * zm, this.py(gx, gy, 10.2) - 0.2 * zm); ctx.stroke(); }
          ctx.strokeStyle = '#d19a4c'; ctx.lineWidth = 1.7 * zm; ctx.lineCap = 'round'; ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(this.px(sx + 0.12, by + 0.72 - k * 0.04), this.py(sx + 0.12, by + 0.72 - k * 0.04, 9.8 + k * 0.5)); ctx.lineTo(this.px(sx + 0.34, by + 0.72 - k * 0.04), this.py(sx + 0.34, by + 0.72 - k * 0.04, 9.8 + k * 0.5) - 0.5 * zm); } ctx.stroke(); ctx.lineCap = 'butt';
          const px2 = sx + 0.6, py2 = by + 0.68; ctx.fillStyle = '#e1b66a'; ctx.beginPath(); ctx.ellipse(this.px(px2, py2), this.py(px2, py2, 10), 4.2 * zm, 2.4 * zm, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#9a6a2c'; ctx.lineWidth = 0.7 * zm; ctx.beginPath(); ctx.ellipse(this.px(px2, py2), this.py(px2, py2, 10), 2.6 * zm, 1.4 * zm, 0, 0, TAU); ctx.stroke();
        },
        (sx, by) => {   // greengrocer: cabbages, carrots, a pumpkin
          for (let k = 0; k < 3; k++) { const gx = sx + 0.16 + k * 0.14, gy = by + 0.6; ctx.fillStyle = '#6fae3c'; ctx.beginPath(); ctx.arc(this.px(gx, gy), this.py(gx, gy, 11), 2.6 * zm, 0, TAU); ctx.fill(); ctx.strokeStyle = '#9bd060'; ctx.lineWidth = 0.6 * zm; ctx.beginPath(); ctx.arc(this.px(gx, gy), this.py(gx, gy, 11), 1.5 * zm, 0.3, 3); ctx.stroke(); }
          ctx.fillStyle = '#e8801e'; for (let k = 0; k < 4; k++) { const gx = sx + 0.12 + k * 0.05, gy = by + 0.74; const X = this.px(gx, gy), Y = this.py(gx, gy, 9.4); ctx.beginPath(); ctx.moveTo(X - 0.9 * zm, Y - 2.4 * zm); ctx.lineTo(X + 0.9 * zm, Y - 2.4 * zm); ctx.lineTo(X, Y); ctx.fill(); ctx.fillStyle = '#4e9a2a'; ctx.fillRect(X - 0.5 * zm, Y - 3.4 * zm, 1 * zm, 1 * zm); ctx.fillStyle = '#e8801e'; }
          const pg = [sx + 0.6, by + 0.72]; ctx.fillStyle = '#e0731a'; ctx.beginPath(); ctx.ellipse(this.px(pg[0], pg[1]), this.py(pg[0], pg[1], 11), 3.6 * zm, 3 * zm, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#a84a0c'; ctx.lineWidth = 0.6 * zm; ctx.beginPath(); ctx.moveTo(this.px(pg[0], pg[1]), this.py(pg[0], pg[1], 11) - 3 * zm); ctx.lineTo(this.px(pg[0], pg[1]), this.py(pg[0], pg[1], 11) + 3 * zm); ctx.stroke(); ctx.fillStyle = '#4e7a22'; ctx.fillRect(this.px(pg[0], pg[1]) - 0.5 * zm, this.py(pg[0], pg[1], 11) - 4.4 * zm, 1.2 * zm, 1.6 * zm);
        },
      ];
      for (let i = 0; i < 3; i++) {
        const sx = x + 0.1 + i * 0.96, by = y + 0.1, fyy = by + 0.95;
        this.shadow(sx + 0.4, by + 0.6, 0.55, 0.15);
        // back board with planks, and a shelf of jars
        this.poly('#7a5028', [sx + 0.02, by + 0.02, 0, sx + 0.78, by + 0.02, 0, sx + 0.78, by + 0.02, 16, sx + 0.02, by + 0.02, 16]);
        this.line('rgba(30,18,8,0.4)', 0.7, [sx + 0.2, by + 0.02, 0, sx + 0.2, by + 0.02, 16]); this.line('rgba(30,18,8,0.4)', 0.7, [sx + 0.4, by + 0.02, 0, sx + 0.4, by + 0.02, 16]); this.line('rgba(30,18,8,0.4)', 0.7, [sx + 0.6, by + 0.02, 0, sx + 0.6, by + 0.02, 16]);
        this.box(sx + 0.04, by + 0.03, 0.72, 0.13, 13, 14, '#5e3e20');
        for (let k = 0; k < 5; k++) { const gx = sx + 0.12 + k * 0.14; ctx.fillStyle = ['#c0794a', '#6a9fb8', '#a8c25a', '#d8b04a', '#b8607a'][(k + i * 2) % 5]; ctx.fillRect(this.px(gx, by + 0.09) - 1.1 * zm, this.py(gx, by + 0.09, 14) - 3.4 * zm, 2.2 * zm, 3.4 * zm); ctx.fillStyle = '#e8dcc0'; ctx.fillRect(this.px(gx, by + 0.09) - 0.7 * zm, this.py(gx, by + 0.09, 14) - 4.2 * zm, 1.4 * zm, 0.9 * zm); }
        // counter with a worn top, plank lines, and a striped cloth skirt
        this.box(sx + 0.06, by + 0.5, 0.68, 0.34, 0, 8, '#8b5a2b');
        this.box(sx + 0.03, by + 0.47, 0.74, 0.4, 8, 9, '#a9733a');
        for (let k = 1; k < 7; k++) this.line('rgba(40,22,8,0.3)', 0.6, [sx + 0.06 + k * 0.097, by + 0.84, 0, sx + 0.06 + k * 0.097, by + 0.84, 8]);
        if (i !== 1) for (let k = 0; k < 7; k++) { const xa = sx + 0.06 + k * 0.097; this.poly(k % 2 ? '#f2ead8' : cols[i], [xa, by + 0.845, 2.2, xa + 0.097, by + 0.845, 2.2, xa + 0.097, by + 0.845, 7.6, xa, by + 0.845, 7.6]); }
        goods[i](sx, by);
        // chalk price board propped on the counter
        const cbx = sx + 0.72, cby = by + 0.78; this.poly('#2c3a34', [cbx - 0.07, cby, 9, cbx + 0.07, cby, 9, cbx + 0.07, cby, 14, cbx - 0.07, cby, 14]); this.line('rgba(240,240,230,0.8)', 0.6, [cbx - 0.05, cby, 12.5, cbx + 0.04, cby, 12.5, cbx - 0.05, cby, 10.8, cbx + 0.03, cby, 10.8]);
        // posts: tall at the back, short at the front, with a crossbar
        this.box(sx, by, 0.07, 0.07, 0, 24, '#6a4a2e'); this.box(sx + 0.72, by, 0.07, 0.07, 0, 24, '#6a4a2e');
        this.box(sx, fyy - 0.04, 0.06, 0.06, 0, 17, '#6a4a2e'); this.box(sx + 0.72, fyy - 0.04, 0.06, 0.06, 0, 17, '#6a4a2e');
        // awning: stripes with seam lines, a rolled hem and scalloped front edge
        for (let k = 0; k < 4; k++) {
          const xa = sx + k * 0.19, xb = xa + 0.19;
          this.poly(k % 2 ? '#f2ead8' : cols[i], [xa, by, 24, xb, by, 24, xb, by + 0.95, 17, xa, by + 0.95, 17]);
          this.poly('rgba(0,0,0,0.10)', [xa, by, 24, xb, by, 24, xb, by + 0.95, 17, xa, by + 0.95, 17].map((v, q) => (q % 3 === 2 ? v : v)).slice(0, 0).concat([xa, by + 0.55, 20, xb, by + 0.55, 20, xb, by + 0.95, 17, xa, by + 0.95, 17]));
          this.line('rgba(0,0,0,0.18)', 0.6, [xa, by, 24, xa, by + 0.95, 17]);
        }
        this.line('#5a3a1e', 1.6, [sx - 0.01, by, 24, sx + 0.77, by, 24]);
        for (let k = 0; k < 8; k++) {
          const xa = sx + k * 0.0975, ci = Math.floor(k / 2), tone = ci % 2 ? '#f2ead8' : cols[i];
          const X = this.px(xa + 0.049, fyy), Y = this.py(xa + 0.049, fyy, 17);
          ctx.fillStyle = tone; ctx.beginPath(); ctx.ellipse(X, Y, 0.0975 * HW * zm * 0.62, 2.7 * zm, 0, 0, Math.PI); ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.6 * zm; ctx.beginPath(); ctx.ellipse(X, Y, 0.0975 * HW * zm * 0.62, 2.7 * zm, 0, 0, Math.PI); ctx.stroke();
        }
        // hanging strings of onions, peppers or garlic, and a lantern at the east post
        for (let k = 0; k < 2; k++) {
          const hx2 = sx + 0.22 + k * 0.3, X = this.px(hx2, fyy - 0.02), Y0 = this.py(hx2, fyy - 0.02, 15);
          ctx.strokeStyle = '#8a7048'; ctx.lineWidth = 0.7 * zm; ctx.beginPath(); ctx.moveTo(X, Y0); ctx.lineTo(X, Y0 + 7 * zm); ctx.stroke();
          for (let q = 0; q < 3; q++) { ctx.fillStyle = [['#c04a2a', '#d8c27a', '#e8ecdc'], ['#d9462e', '#7bb83d', '#f0c43a'], ['#e8ecdc', '#c8a050', '#c04a2a']][i][q]; ctx.beginPath(); ctx.ellipse(X, Y0 + (2.6 + q * 2.2) * zm, (1.5 - q * 0.1) * zm, 1.6 * zm, 0, 0, TAU); ctx.fill(); }
        }
        const lx = this.px(sx + 0.76, fyy - 0.02), ly = this.py(sx + 0.76, fyy - 0.02, 15.5);
        ctx.strokeStyle = '#2f2f36'; ctx.lineWidth = 0.7 * zm; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 2.4 * zm); ctx.stroke();
        ctx.fillStyle = '#2f2f36'; ctx.fillRect(lx - 1.8 * zm, ly + 2.2 * zm, 3.6 * zm, 0.8 * zm);
        ctx.fillStyle = this.lightAlpha > 0.05 ? '#ffe39a' : '#d8cfae'; ctx.fillRect(lx - 1.4 * zm, ly + 3 * zm, 2.8 * zm, 3.6 * zm);
        ctx.fillStyle = '#2f2f36'; ctx.fillRect(lx - 1.8 * zm, ly + 6.4 * zm, 3.6 * zm, 0.8 * zm);
        this.glows.push({ x: lx, y: ly + 5 * zm, r: 38 * zm, a: 0.6 });
      }
      // bunting strung between two poles across the front of the stalls
      const pole = (gx, gy) => this.box(gx - 0.03, gy - 0.03, 0.06, 0.06, 0, 27, '#6a4a2e');
      pole(x + 0.04, y + 1.24); pole(x + b.w - 0.04, y + 1.24);
      const fl = ['#c0392b', '#f2ead8', '#2e86c1', '#d4a017'], bn = 15;
      const sag = (u) => 27 - Math.sin(u * Math.PI) * 4.6;
      let pu = null;
      ctx.strokeStyle = '#6a5436'; ctx.lineWidth = 0.7 * zm; ctx.beginPath();
      for (let k = 0; k <= 30; k++) { const u = k / 30, gx = x + 0.04 + (b.w - 0.08) * u; const X = this.px(gx, y + 1.24), Y = this.py(gx, y + 1.24, sag(u)); k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
      ctx.stroke();
      for (let k = 0; k < bn; k++) {
        const u0 = (k + 0.2) / bn, u1 = (k + 0.8) / bn, um = (u0 + u1) / 2, flutter = Math.sin(t * 2.4 + k) * 0.5;
        const g0 = x + 0.04 + (b.w - 0.08) * u0, g1 = x + 0.04 + (b.w - 0.08) * u1, gm = x + 0.04 + (b.w - 0.08) * um;
        ctx.fillStyle = fl[k % 4]; ctx.beginPath();
        ctx.moveTo(this.px(g0, y + 1.24), this.py(g0, y + 1.24, sag(u0))); ctx.lineTo(this.px(g1, y + 1.24), this.py(g1, y + 1.24, sag(u1)));
        ctx.lineTo(this.px(gm, y + 1.24) + flutter * zm, this.py(gm, y + 1.24, sag(um)) + 5.6 * zm); ctx.closePath(); ctx.fill();
      }
      // props on the square: barrels with hoops, crates, sacks and a basket of bread
      const barrel = (gx, gy) => {
        const X = this.px(gx, gy), Y = this.py(gx, gy, 0);
        this.shadow(gx, gy, 0.22, 0.14);
        ctx.fillStyle = '#6e4a2a'; ctx.beginPath(); ctx.ellipse(X, Y - 0.5 * zm, 4.2 * zm, 1.9 * zm, 0, 0, Math.PI); ctx.lineTo(X - 4.2 * zm, Y - 8.5 * zm); ctx.lineTo(X + 4.2 * zm, Y - 8.5 * zm); ctx.fill();
        ctx.fillRect(X - 4.2 * zm, Y - 8.5 * zm, 8.4 * zm, 8 * zm);
        ctx.fillStyle = '#a07a48'; ctx.beginPath(); ctx.ellipse(X, Y - 8.5 * zm, 4.2 * zm, 1.9 * zm, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#2f2f36'; ctx.lineWidth = 0.8 * zm; for (const hz of [2.2, 6.2]) { ctx.beginPath(); ctx.ellipse(X, Y - hz * zm, 4.2 * zm, 1.8 * zm, 0, 0, Math.PI); ctx.stroke(); }
      };
      barrel(x + b.w - 0.3, y + 1.55); barrel(x + b.w - 0.12, y + 1.7);
      this.shadow(x + 0.3, y + 1.62, 0.3, 0.14);
      this.box(x + 0.12, y + 1.5, 0.3, 0.26, 0, 5, '#a87b46'); this.box(x + 0.16, y + 1.54, 0.3, 0.26, 5, 10, '#b88a52');
      this.line('rgba(40,22,8,0.35)', 0.6, [x + 0.12, y + 1.76, 2.5, x + 0.42, y + 1.76, 2.5]);
      const sack = (gx, gy, z, tone) => { const X = this.px(gx, gy), Y = this.py(gx, gy, z); ctx.fillStyle = tone; ctx.beginPath(); ctx.ellipse(X, Y - 3 * zm, 3.2 * zm, 3.4 * zm, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.ellipse(X - 1 * zm, Y - 4 * zm, 1.2 * zm, 1.5 * zm, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#8a7a52'; ctx.fillRect(X - 1.4 * zm, Y - 6.4 * zm, 2.8 * zm, 0.9 * zm); };
      sack(x + 1.7, y + 1.62, 0, '#d8ccaa'); sack(x + 1.9, y + 1.66, 0, '#cbb98a'); sack(x + 1.8, y + 1.64, 4.6, '#e2d8b8');
      const bk = [x + 1.1, y + 1.72], BX = this.px(bk[0], bk[1]), BY = this.py(bk[0], bk[1], 0);
      ctx.fillStyle = '#9a6a34'; ctx.beginPath(); ctx.ellipse(BX, BY - 2.6 * zm, 4.2 * zm, 2.2 * zm, 0, 0, Math.PI); ctx.lineTo(BX - 4.2 * zm, BY - 3.2 * zm); ctx.lineTo(BX + 4.2 * zm, BY - 3.2 * zm); ctx.fill();
      ctx.fillStyle = '#c8873a'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(BX - 2 * zm + k * 2 * zm, BY - 3.8 * zm, 1.6 * zm, 1.1 * zm, 0, 0, TAU); ctx.fill(); }
    }

    drawWindmill(b) {
      const ctx = this.ctx, zm = this.zm, x = b.x, y = b.y, w = b.w, h = b.h, d = b.def, wh = d.wallH;
      this.shadow(x + w / 2 + 0.5, y + h / 2 + 0.5, 1.3, 0.22);
      // tapered tower: a stone-footed base, a ledge with a rail, then the narrower plastered upper tower
      const zl = wh * 0.45, Yf = y + h - 0.1, Xe = x + w - 0.1, Yf2 = y + h - 0.3, Xe2 = x + w - 0.3, lit = this.isLit(b);
      const sg = (style, wd, arr) => { ctx.strokeStyle = style; ctx.lineWidth = wd * zm; ctx.beginPath(); for (let i = 0; i < arr.length; i += 2) { const p = arr[i], q = arr[i + 1]; ctx.moveTo(this.px(p[0], p[1]), this.py(p[0], p[1], p[2])); ctx.lineTo(this.px(q[0], q[1]), this.py(q[0], q[1], q[2])); } ctx.stroke(); };
      this.box(x + 0.1, y + 0.1, w - 0.2, h - 0.2, 0, zl, d.wall);
      // fieldstone footing with staggered blocks, and a few exposed bricks where the plaster has fallen away
      this.poly('rgba(118,110,100,0.92)', [x + 0.1, Yf, 0, Xe, Yf, 0, Xe, Yf, 7.5, x + 0.1, Yf, 7.5]);
      this.poly('rgba(92,86,78,0.92)', [Xe, y + 0.1, 0, Xe, Yf, 0, Xe, Yf, 7.5, Xe, y + 0.1, 7.5]);
      const stn = [];
      for (const z of [2.5, 5]) { stn.push([x + 0.1, Yf, z], [Xe, Yf, z], [Xe, y + 0.1, z], [Xe, Yf, z]); }
      for (let r2 = 0; r2 < 3; r2++) for (let u = x + 0.14 + (r2 % 2) * 0.11; u < Xe; u += 0.22) stn.push([u, Yf, r2 * 2.5], [u, Yf, r2 * 2.5 + 2.5]);
      for (let r2 = 0; r2 < 3; r2++) for (let u = y + 0.14 + (r2 % 2) * 0.11; u < Yf; u += 0.22) stn.push([Xe, u, r2 * 2.5], [Xe, u, r2 * 2.5 + 2.5]);
      sg('rgba(30,26,22,0.42)', 0.7, stn);
      this.poly('#b0674a', [x + 0.2, Yf, 10, x + 0.38, Yf, 10, x + 0.38, Yf, 14.5, x + 0.2, Yf, 14.5]);
      sg('rgba(60,24,14,0.55)', 0.6, [[x + 0.2, Yf, 12.2], [x + 0.38, Yf, 12.2], [x + 0.29, Yf, 10], [x + 0.29, Yf, 12.2], [x + 0.25, Yf, 12.2], [x + 0.25, Yf, 14.5], [x + 0.33, Yf, 12.2], [x + 0.33, Yf, 14.5]]);
      this.poly('#b0674a', [Xe, y + 0.3, 8.5, Xe, y + 0.52, 8.5, Xe, y + 0.52, 13, Xe, y + 0.3, 13]);
      // ledge slab with a posts-and-rail gallery
      this.box(x + 0.05, y + 0.05, w - 0.1, h - 0.1, zl - 1.4, zl + 0.5, '#8d826c');
      this.box(x + 0.3, y + 0.3, w - 0.6, h - 0.6, zl, wh, d.wall);
      const rail = [], gx0 = x + 0.12, gx1 = x + w - 0.12, gy0 = y + 0.12, gy1 = y + h - 0.12, zt = zl + 5;
      this.box(gx1 - 0.03, gy0, 0.06, gy1 - gy0, zl + 0.5, zl + 0.9, '#5a3d22');
      for (let k = 0; k <= 5; k++) { const u = gx0 + ((gx1 - gx0) * k) / 5, v = gy0 + ((gy1 - gy0) * k) / 5; this.box(u - 0.025, gy1 - 0.025, 0.05, 0.05, zl + 0.5, zt, '#6a4a2e'); this.box(gx1 - 0.025, v - 0.025, 0.05, 0.05, zl + 0.5, zt, '#6a4a2e'); }
      rail.push([gx0, gy1, zt], [gx1, gy1, zt], [gx1, gy0, zt], [gx1, gy1, zt], [gx0, gy1, zt - 2.2], [gx1, gy1, zt - 2.2], [gx1, gy0, zt - 2.2], [gx1, gy1, zt - 2.2]);
      sg('#8a6a44', 1.3, rail);
      // upper tower: a timber frame (corner post, beams) over the plaster, cracks, and a weathered band
      const ut = [], cr = [];
      ut.push([Xe2, Yf2, zl], [Xe2, Yf2, wh]);                                                                  // corner post
      for (const z of [zl + 1.5, wh * 0.74, wh - 2]) { ut.push([x + 0.3, Yf2, z], [Xe2, Yf2, z], [Xe2, y + 0.3, z], [Xe2, Yf2, z]); }
      ut.push([x + 0.3, Yf2, zl], [x + 0.3, Yf2, wh]);
      ut.push([Xe2, y + 0.3, zl], [Xe2, y + 0.3, wh]);
      ut.push([x + 0.3, Yf2, wh * 0.74], [x + 0.62, Yf2, wh - 2], [Xe2, Yf2, wh * 0.74], [Xe2 - 0.32, Yf2, wh - 2]);   // braces
      ut.push([Xe2, y + 0.3, wh * 0.74], [Xe2, y + 0.62, wh - 2], [Xe2, Yf2, wh * 0.74], [Xe2, Yf2 - 0.32, wh - 2]);
      sg('rgba(74,48,26,0.85)', 1.5, ut);
      cr.push([x + 0.55, Yf2, 31], [x + 0.6, Yf2, 35], [x + 0.6, Yf2, 35], [x + 0.54, Yf2, 38], [Xe2, y + 0.9, 36], [Xe2, y + 0.84, 39], [Xe2, y + 0.84, 39], [Xe2, y + 0.9, 43]);
      sg('rgba(60,48,34,0.32)', 0.7, cr);
      this.poly('rgba(255,255,255,0.08)', [x + 0.3, Yf2, wh * 0.74, Xe2, Yf2, wh * 0.74, Xe2, Yf2, wh - 2, x + 0.3, Yf2, wh - 2]);
      // windows: front and east of the upper tower, a small one low on the east wall
      this.window([x + w / 2 - 0.1, Yf2, wh * 0.46, x + w / 2 + 0.1, Yf2, wh * 0.46, x + w / 2 + 0.1, Yf2, wh * 0.46 + 7, x + w / 2 - 0.1, Yf2, wh * 0.46 + 7], lit);
      this.window([Xe2, y + h / 2 - 0.1, wh * 0.46, Xe2, y + h / 2 + 0.1, wh * 0.46, Xe2, y + h / 2 + 0.1, wh * 0.46 + 7, Xe2, y + h / 2 - 0.1, wh * 0.46 + 7], lit);
      this.window([Xe, y + 1.45, 12, Xe, y + 1.61, 12, Xe, y + 1.61, 18, Xe, y + 1.45, 18], lit);
      // the door: stone surround, planks, straps, latch and a step
      const dc = x + 0.875, dw = 0.11;
      this.poly('#9a9080', [dc - dw - 0.05, Yf, 0, dc + dw + 0.05, Yf, 0, dc + dw + 0.05, Yf, 17.5, dc - dw - 0.05, Yf, 17.5]);
      this.poly('#4a3020', [dc - dw, Yf, 0, dc + dw, Yf, 0, dc + dw, Yf, 12.5, dc + 0.05, Yf, 15.2, dc - 0.05, Yf, 15.2, dc - dw, Yf, 12.5]);
      sg('rgba(20,12,6,0.55)', 0.7, [[dc - 0.04, Yf, 0], [dc - 0.04, Yf, 13.5], [dc + 0.04, Yf, 0], [dc + 0.04, Yf, 13.5]]);
      sg('#2a2a30', 1.2, [[dc - dw, Yf, 4], [dc + dw, Yf, 4], [dc - dw, Yf, 10], [dc + dw, Yf, 10]]);
      ctx.fillStyle = '#e0b84a'; ctx.beginPath(); ctx.arc(this.px(dc + 0.06, Yf), this.py(dc + 0.06, Yf, 6.8), 0.8 * zm, 0, TAU); ctx.fill();
      this.box(dc - 0.19, Yf, 0.38, 0.1, 0, 1.6, '#a8a29a');
      const a = x + 0.22, bb = y + 0.22, c = x + w - 0.22, dd = y + h - 0.22, apx = x + w / 2, apy = y + h / 2, az = wh + d.roofH;
      // tower top: a stone-banded gallery ring, then a roof with real eaves, shingle courses, hip lines and a finial
      this.box(x + 0.26, y + 0.26, w - 0.52, h - 0.52, wh - 3, wh + 0.4, sh(d.wall, 0.8));
      const ov = 0.1, a2 = a - ov, b2 = bb - ov, c2 = c + ov, d2 = dd + ov, tk = 2.6, rz = wh + 0.4;
      const R = d.roof, ctx2 = this.ctx;
      const lineSeg = (style, wd, arr) => { ctx2.strokeStyle = style; ctx2.lineWidth = wd * zm; ctx2.beginPath(); for (let i = 0; i < arr.length; i += 2) { const p = arr[i], q = arr[i + 1]; ctx2.moveTo(this.px(p[0], p[1]), this.py(p[0], p[1], p[2])); ctx2.lineTo(this.px(q[0], q[1]), this.py(q[0], q[1], q[2])); } ctx2.stroke(); };
      this.poly(sh(R, 0.5), [c2, b2, rz, c2, d2, rz, c2, d2, rz - tk, c2, b2, rz - tk]);     // fascia, east eave
      this.poly(sh(R, 0.62), [a2, d2, rz, c2, d2, rz, c2, d2, rz - tk, a2, d2, rz - tk]);     // fascia, south eave
      this.poly(sh(R, 0.7), [c2, b2, rz, c2, d2, rz, apx, apy, az]);
      this.poly(sh(R, 0.95), [a2, d2, rz, c2, d2, rz, apx, apy, az]);
      const rowsN = 6, st = [];
      for (let k = 1; k < rowsN; k++) {
        const f = k / rowsN, g = 1 - f;
        st.push([apx + (c2 - apx) * g, apy + (b2 - apy) * g, az + (rz - az) * g], [apx + (c2 - apx) * g, apy + (d2 - apy) * g, az + (rz - az) * g]);
        st.push([apx + (a2 - apx) * g, apy + (d2 - apy) * g, az + (rz - az) * g], [apx + (c2 - apx) * g, apy + (d2 - apy) * g, az + (rz - az) * g]);
      }
      lineSeg('rgba(0,0,0,0.22)', 0.8, st);
      lineSeg('rgba(255,255,255,0.18)', 0.9, [[a2, d2, rz], [c2, d2, rz], [c2, d2, rz], [c2, b2, rz]]);   // lit lips of the eaves
      lineSeg(sh(R, 0.45), 1.5, [[a2, d2, rz], [apx, apy, az], [c2, d2, rz], [apx, apy, az], [c2, b2, rz], [apx, apy, az]]);   // hip ridges
      // finial: a collar, a short mast and a ball at the very top
      const fx = this.px(apx, apy), fy0 = this.py(apx, apy, az), fy1 = this.py(apx, apy, az + 6);
      ctx.fillStyle = sh(R, 0.55); ctx.beginPath(); ctx.ellipse(fx, fy0 + 0.2 * zm, 2.6 * zm, 1.2 * zm, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.1 * zm; ctx.beginPath(); ctx.moveTo(fx, fy0); ctx.lineTo(fx, fy1); ctx.stroke();
      ctx.fillStyle = '#d8b25a'; ctx.beginPath(); ctx.arc(fx, fy1 - 0.4 * zm, 1.6 * zm, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(fx - 0.5 * zm, fy1 - 1 * zm, 0.55 * zm, 0, TAU); ctx.fill();
      // sails: a big wooden wheel standing on a shaft in front of the wall, drawn in the wall's own plane so it follows its isometric angle
      const hubZ = wh * 0.9, hy0 = y + h + 0.1, hu = x + w * 0.62, hx = this.px(hu, hy0), hy = this.py(hu, hy0, hubZ), ZS = CFG.ZS, LU = 45;   // LU: z-units per tile edge
      ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 3 * zm; ctx.beginPath(); ctx.moveTo(this.px(hu, Yf2), this.py(hu, Yf2, hubZ)); ctx.lineTo(hx, hy); ctx.stroke();
      // the wheel keeps its own angle and speeds up and slows down in gusts, so it never spins like clockwork
      const wind = this.wx.wind, gust = 1 + 0.35 * Math.sin(this.t * 0.55 + b.id) + 0.2 * Math.sin(this.t * 1.7 + b.id * 2.3) + 0.12 * Math.sin(this.t * 4.1);
      b._rot = (b._rot || b.id) + (this.dtFrame || 0.016) * (0.28 + wind * 1.1) * Math.max(0.25, gust);
      const rot = b._rot, L = 36;
      ctx.save();
      const turn = 0.5, flat = Math.hypot(HW, HH);                           // 0 = lie exactly in the wall's plane, 1 = face the camera square-on
      ctx.transform(zm * (HW * (1 - turn) + flat * turn) / LU, zm * HH * (1 - turn) / LU, 0, -zm * ZS, hx, hy);   // local x runs across the wheel, local y is up
      for (let k = 0; k < 4; k++) {
        ctx.save(); ctx.rotate(rot + (k * Math.PI) / 2 + Math.sin(this.t * 2.3 + k * 1.9 + b.id) * 0.018 * (0.5 + wind * 2));   // the arms flex a touch
        const bil = 1 + Math.sin(this.t * 2.2 + k * 1.7) * 0.07 * (0.5 + wind * 2.2), amp = 0.9 + wind * 3.2;
        const fy = 7.5, fl = L - 1, fw = 12;
        // canvas: pinned along the stock, its free edge ripples and bellies in the wind
        ctx.fillStyle = 'rgba(246,238,216,0.97)'; ctx.beginPath(); ctx.moveTo(1.5, fy);
        for (let q = 0; q <= 10; q++) { const u = q / 10, ex = 1.5 + fw * bil + Math.sin(this.t * 3.1 + u * 5.2 + k * 1.3) * amp * (0.4 + u * 0.6) * (0.6 + Math.sin(this.t * 0.9 + k) * 0.4); ctx.lineTo(ex, fy + (fl - fy) * u); }
        ctx.lineTo(1.5, fl); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(180,168,136,0.35)'; ctx.beginPath(); ctx.moveTo(1.5, fy); ctx.lineTo(1.5 + fw * bil * 0.5, fy); for (let q = 0; q <= 10; q++) { const u = q / 10; ctx.lineTo(1.5 + fw * bil * 0.5 + Math.sin(this.t * 3.1 + u * 5.2 + k * 1.3 + 0.8) * amp * 0.5, fy + (fl - fy) * u); } ctx.lineTo(1.5, fl); ctx.closePath(); ctx.fill();                                 // canvas
        ctx.fillStyle = 'rgba(196,184,150,0.55)'; ctx.fillRect(1.5, fy, 2.2, fl - fy);                                   // fold near the stock
        ctx.strokeStyle = 'rgba(120,98,60,0.45)'; ctx.lineWidth = 0.6; ctx.beginPath(); for (let r2 = 0; r2 < 6; r2++) { ctx.moveTo(1.5, fy + 3 + r2 * 4.4); ctx.lineTo(1.5 + fw * bil, fy + 3.4 + r2 * 4.4); } ctx.stroke();
        ctx.strokeStyle = '#6a4a2e'; ctx.lineWidth = 2.2; ctx.strokeRect(1.5, fy - 0.5, fw * bil, fl - fy + 1);                  // frame
        ctx.lineWidth = 1.5; ctx.beginPath(); for (let r2 = 0; r2 <= 6; r2++) { ctx.moveTo(1.5, fy - 0.5 + r2 * ((fl - fy + 1) / 6)); ctx.lineTo(1.5 + fw * bil, fy - 0.5 + r2 * ((fl - fy + 1) / 6)); } ctx.stroke();   // lattice bars
        ctx.fillStyle = '#5a3d22'; ctx.fillRect(-2, 1.5, 4, L);                                                          // stock
        ctx.fillStyle = '#7a5634'; ctx.fillRect(-0.7, 1.5, 1.4, L);
        ctx.fillStyle = '#4a3020'; ctx.fillRect(-3, L - 0.5, 6, 2.6);                                                          // tip cap
        ctx.restore();
      }
      ctx.fillStyle = '#4a3020'; ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c9a35a'; ctx.beginPath(); ctx.arc(0, 0, 3.9, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7a5a2a'; ctx.beginPath(); ctx.arc(0, 0, 1.3, 0, TAU); ctx.fill();
      ctx.restore();
      // flour sacks by the door and a spare millstone leaning on the east wall
      const sack = (gx, gy, z, tone) => {
        const X = this.px(gx, gy), Y = this.py(gx, gy, z);
        ctx.fillStyle = tone; ctx.beginPath(); ctx.ellipse(X, Y - 3.2 * zm, 3.6 * zm, 3.6 * zm, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(X - 1.1 * zm, Y - 4.2 * zm, 1.4 * zm, 1.6 * zm, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#8a7a52'; ctx.fillRect(X - 1.6 * zm, Y - 6.8 * zm, 3.2 * zm, 1 * zm);
      };
      sack(x + 0.4, y + h + 0.16, 0, '#e2d8b8'); sack(x + 0.62, y + h + 0.18, 0, '#d8ccaa'); sack(x + 0.5, y + h + 0.17, 5.2, '#e8dfc2');
      const mx = this.px(x + w + 0.2, y + h - 0.7), my = this.py(x + w + 0.2, y + h - 0.7, 0);
      ctx.fillStyle = '#6e6a62'; ctx.beginPath(); ctx.ellipse(mx + 0.8 * zm, my - 5.2 * zm, 5.4 * zm, 6.4 * zm, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#a29d92'; ctx.beginPath(); ctx.ellipse(mx, my - 5.8 * zm, 5.4 * zm, 6.4 * zm, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(60,56,50,0.6)'; ctx.lineWidth = 0.7 * zm; ctx.beginPath(); for (let a2 = 0; a2 < 8; a2++) { const an = a2 * 0.785; ctx.moveTo(mx + Math.cos(an) * 1.6 * zm, my - 5.8 * zm + Math.sin(an) * 1.9 * zm); ctx.lineTo(mx + Math.cos(an + 0.35) * 4.6 * zm, my - 5.8 * zm + Math.sin(an + 0.35) * 5.4 * zm); } ctx.stroke();
      ctx.fillStyle = '#2a2622'; ctx.beginPath(); ctx.ellipse(mx, my - 5.8 * zm, 1.3 * zm, 1.6 * zm, 0, 0, TAU); ctx.fill();
    }

    drawTownHall(b) {
      const ctx = this.ctx, zm = this.zm, x = b.x, y = b.y, w = b.w, h = b.h, d = b.def;
      this.shadow(x + w / 2 + 0.5, y + h / 2 + 0.5, 2, 0.22);
      this.box(x - 0.1, y + h, w + 0.2, 0.3, 0, 3, '#bdb6a8');
      this.box(x, y, w, h, 0, d.wallH, d.wall);
      this.wallDetail(b);
      const lit = this.isLit(b);
      for (let k = 0; k < 3; k++) {
        const u = x + 0.5 + k;
        if (b.side === 'y' && Math.abs(u - (b.doorX + 0.5)) < 0.45) continue;
        this.window([u - 0.13, y + h, 14, u + 0.13, y + h, 14, u + 0.13, y + h, 24, u - 0.13, y + h, 24], lit);
        this.window([x + w, y + 0.5 + k - 0.13, 14, x + w, y + 0.5 + k + 0.13, 14, x + w, y + 0.5 + k + 0.13, 24, x + w, y + 0.5 + k - 0.13, 24], lit);
      }
      const c = b.doorX + 0.5;
      this.poly('#3a2618', [c - 0.14, y + h, 0, c + 0.14, y + h, 0, c + 0.14, y + h, 17, c - 0.14, y + h, 17]);
      this.gable(x, y, w, h, d.wallH, d.roofH, 'x', d.roof, d.wall, this.pal.snow);
      // clock tower: sits on the roof ridge, centred on the hall, with a stone shaft, a big clock on both visible faces,
      // an open belfry with a bell, a cornice and a spire. The base starts where the roof surface meets the tower's south face.
      const nw = 0.22, tx0 = x + 1 - nw, ty0 = y + 1 - nw, sh1 = 30, bel = 11, T1 = d.wall;   // nw: nudged north-west, i.e. up the screen
      const tz = d.wallH + d.roofH * Math.max(0, (h - (ty0 + 1 - y)) / (h / 2)) - 0.5;   // where the roof surface meets the tower's south face
      const stone = '#d5cdbb', zc = tz + 17.5, hr = this.town.clock.hour;
      this.box(tx0 - 0.04, ty0 - 0.04, 1.08, 1.08, tz - 0.5, tz + 2.5, '#b9b19c');                    // plinth
      this.box(tx0, ty0, 1, 1, tz, tz + sh1, stone);                                                    // shaft
      const tc = [];
      for (let z = tz + 6; z < tz + sh1 - 1; z += 6) tc.push([tx0, ty0 + 1, z], [tx0 + 1, ty0 + 1, z], [tx0 + 1, ty0, z], [tx0 + 1, ty0 + 1, z]);
      ctx.strokeStyle = 'rgba(90,80,62,0.22)'; ctx.lineWidth = 0.7 * zm; ctx.beginPath();
      for (let i = 0; i < tc.length; i += 2) { const p = tc[i], q = tc[i + 1]; ctx.moveTo(this.px(p[0], p[1]), this.py(p[0], p[1], p[2])); ctx.lineTo(this.px(q[0], q[1]), this.py(q[0], q[1], q[2])); }
      ctx.stroke();
      for (let z = tz + 3; z < tz + sh1 - 4; z += 7) {                                                  // corner quoins
        this.poly('rgba(255,255,255,0.18)', [tx0 + 1 - 0.1, ty0 + 1, z, tx0 + 1, ty0 + 1, z, tx0 + 1, ty0 + 1, z + 3.4, tx0 + 1 - 0.1, ty0 + 1, z + 3.4]);
        this.poly('rgba(0,0,0,0.1)', [tx0 + 1, ty0 + 1 - 0.1, z + 3.5, tx0 + 1, ty0 + 1, z + 3.5, tx0 + 1, ty0 + 1, z + 7, tx0 + 1, ty0 + 1 - 0.1, z + 7]);
      }
      // the clock faces: drawn in the plane of each wall so they follow its angle, showing the game's real time
      const LU = 45, ZS = CFG.ZS, night = this.lightAlpha > 0.05;
      const face = (side) => {
        const gx = side === 'L' ? tx0 + 0.5 : tx0 + 1, gy = side === 'L' ? ty0 + 1 : ty0 + 0.5;
        const e = this.px(gx, gy), f = this.py(gx, gy, zc);
        ctx.save();
        const zy = zm * ZS * 0.8;   // a touch less than the full height stretch so the dial stays close to round
        if (side === 'L') ctx.transform(zm * HW / LU, zm * HH / LU, 0, -zy, e, f); else ctx.transform(zm * HW / LU, -zm * HH / LU, 0, -zy, e, f);
        const R = 11.5;
        ctx.fillStyle = 'rgba(20,14,8,0.28)'; ctx.beginPath(); ctx.arc(1, -1.2, R + 2.4, 0, TAU); ctx.fill();                       // soft shadow
        ctx.fillStyle = '#7a6238'; ctx.beginPath(); ctx.arc(0, 0, R + 2.2, 0, TAU); ctx.fill();                                      // brass bezel
        ctx.fillStyle = '#c9a85a'; ctx.beginPath(); ctx.arc(0, 0, R + 1.2, 0, TAU); ctx.fill();
        ctx.fillStyle = night ? '#fff0b8' : '#f6f1e4'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#3a3226'; ctx.lineCap = 'round';
        for (let k = 0; k < 60; k++) {
          const an = (k / 60) * TAU, big = k % 5 === 0, qtr = k % 15 === 0, r0 = R - (qtr ? 4.6 : big ? 3.4 : 1.6);
          ctx.lineWidth = qtr ? 1.6 : big ? 1.1 : 0.5; ctx.beginPath(); ctx.moveTo(Math.sin(an) * r0, Math.cos(an) * r0); ctx.lineTo(Math.sin(an) * (R - 0.8), Math.cos(an) * (R - 0.8)); ctx.stroke();
        }
        const hang = ((hr % 12) / 12) * TAU, mang = ((hr * 60) % 60) / 60 * TAU;
        ctx.strokeStyle = '#25232a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-Math.sin(hang) * 2, -Math.cos(hang) * 2); ctx.lineTo(Math.sin(hang) * R * 0.52, Math.cos(hang) * R * 0.52); ctx.stroke();   // hour hand
        ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-Math.sin(mang) * 2.4, -Math.cos(mang) * 2.4); ctx.lineTo(Math.sin(mang) * R * 0.8, Math.cos(mang) * R * 0.8); ctx.stroke();                 // minute hand
        ctx.lineCap = 'butt'; ctx.fillStyle = '#c9a85a'; ctx.beginPath(); ctx.arc(0, 0, 1.6, 0, TAU); ctx.fill();
        ctx.restore();
        if (night) this.glows.push({ x: e, y: f, r: 40 * zm, a: 0.5 });
      };
      face('L'); face('R');
      // belfry: a cornice, a slightly narrower open stage with arched openings and a bell
      const bz = tz + sh1;
      this.box(tx0 - 0.06, ty0 - 0.06, 1.12, 1.12, bz, bz + 2.2, '#bfb7a2');
      this.box(tx0 + 0.06, ty0 + 0.06, 0.88, 0.88, bz + 2.2, bz + 2.2 + bel, '#cfc6b0');
      const open = (side) => {
        const o0 = 0.3, o1 = 0.7, zb = bz + 4.2, zt = bz + 2.2 + bel - 2.2;
        const P = (u, z) => (side === 'L' ? [tx0 + u, ty0 + 0.94, z] : [tx0 + 0.94, ty0 + u, z]);
        const pts = [].concat(P(o0, zb), P(o1, zb), P(o1, zt - 2), P(0.6, zt), P(0.4, zt), P(o0, zt - 2));
        this.poly('#2a2420', pts);
        const bp = P(0.5, zb + 2.6), bx = this.px(bp[0], bp[1]), by = this.py(bp[0], bp[1], bp[2]);
        ctx.fillStyle = '#c99a3a'; ctx.beginPath(); ctx.moveTo(bx - 1.4 * zm, by + 2 * zm); ctx.quadraticCurveTo(bx - 2.2 * zm, by - 2 * zm, bx, by - 3 * zm); ctx.quadraticCurveTo(bx + 2.2 * zm, by - 2 * zm, bx + 1.4 * zm, by + 2 * zm); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e8c260'; ctx.fillRect(bx - 0.5 * zm, by - 2.6 * zm, 0.8 * zm, 3.6 * zm);
        ctx.fillStyle = '#6a5224'; ctx.beginPath(); ctx.arc(bx, by + 2.2 * zm, 0.7 * zm, 0, TAU); ctx.fill();
        this.line('rgba(255,255,255,0.3)', 0.7, [].concat(P(o0, zb), P(o0, zt - 2)));
      };
      open('L'); open('R');
      // spire roof with a proper eave, shingle rows, hip ridges and a flag
      const rz = bz + 2.2 + bel + 0.4, az = rz + 20, ov = 0.1, a2 = tx0 - ov, b2 = ty0 - ov, c2 = tx0 + 1 + ov, d2 = ty0 + 1 + ov, tk = 2.4, mx = tx0 + 0.5, my = ty0 + 0.5;
      this.poly(sh(d.roof, 0.5), [c2, b2, rz, c2, d2, rz, c2, d2, rz - tk, c2, b2, rz - tk]);
      this.poly(sh(d.roof, 0.62), [a2, d2, rz, c2, d2, rz, c2, d2, rz - tk, a2, d2, rz - tk]);
      this.poly(sh(d.roof, 0.7), [c2, b2, rz, c2, d2, rz, mx, my, az]);
      this.poly(sh(d.roof, 0.95), [a2, d2, rz, c2, d2, rz, mx, my, az]);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 0.8 * zm; ctx.beginPath();
      for (let k = 1; k < 7; k++) {
        const g = 1 - k / 7, pts2 = [[mx + (c2 - mx) * g, my + (b2 - my) * g, az + (rz - az) * g], [mx + (c2 - mx) * g, my + (d2 - my) * g, az + (rz - az) * g], [mx + (a2 - mx) * g, my + (d2 - my) * g, az + (rz - az) * g]];
        ctx.moveTo(this.px(pts2[0][0], pts2[0][1]), this.py(pts2[0][0], pts2[0][1], pts2[0][2])); ctx.lineTo(this.px(pts2[1][0], pts2[1][1]), this.py(pts2[1][0], pts2[1][1], pts2[1][2])); ctx.lineTo(this.px(pts2[2][0], pts2[2][1]), this.py(pts2[2][0], pts2[2][1], pts2[2][2]));
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); ctx.moveTo(this.px(a2, d2), this.py(a2, d2, rz)); ctx.lineTo(this.px(c2, d2), this.py(c2, d2, rz)); ctx.lineTo(this.px(c2, b2), this.py(c2, b2, rz)); ctx.stroke();
      ctx.strokeStyle = sh(d.roof, 0.45); ctx.lineWidth = 1.4 * zm; ctx.beginPath();
      for (const [px2, py2] of [[a2, d2], [c2, d2], [c2, b2]]) { ctx.moveTo(this.px(px2, py2), this.py(px2, py2, rz)); ctx.lineTo(this.px(mx, my), this.py(mx, my, az)); }
      ctx.stroke();
      const fx = this.px(mx, my), fy = this.py(mx, my, az);
      ctx.strokeStyle = '#3a3a40'; ctx.lineWidth = zm; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 12 * zm); ctx.stroke();
      ctx.fillStyle = '#d8b25a'; ctx.beginPath(); ctx.arc(fx, fy - 12.4 * zm, 1.3 * zm, 0, TAU); ctx.fill();
      const wv = Math.sin(this.t * 3) * 1.2 * zm;
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(fx, fy - 11 * zm); ctx.lineTo(fx + 9 * zm, fy - 9 * zm + wv); ctx.lineTo(fx, fy - 6 * zm); ctx.closePath(); ctx.fill();
    }

    // ------------------------------------------------------------------ villagers
    drawNPC(n) {
      const ctx = this.ctx, zm = this.zm * 1.4, X = this.px(n.x, n.y), Y0 = this.py(n.x, n.y, 0);
      const walking = n.state === 'walk', working = n.state === 'work';
      const run = walking && n.running;
      const ph = n.bob * (walking ? (run ? 17 : 11) : 4);
      const hop = walking ? Math.abs(Math.sin(ph)) * (run ? 1.7 : 0.9) * zm : 0;
      const Y = Y0 - hop;
      // legs
      ctx.strokeStyle = '#4a3b30'; ctx.lineWidth = 1.5 * zm; ctx.lineCap = 'round';
      const sw = walking ? Math.sin(ph) * (run ? 2.6 : 1.5) * zm : 0;
      if (run && Math.random() < 0.3) this.parts.push({ x: n.x, y: n.y, z: 1, vz: 3, vx: -n.face * 5, age: 0, life: 0.5, r: 1.2, dust: true });   // kicked-up dust
      ctx.beginPath(); ctx.moveTo(X - 0.9 * zm, Y - 3 * zm); ctx.lineTo(X - 0.9 * zm + sw, Y); ctx.moveTo(X + 0.9 * zm, Y - 3 * zm); ctx.lineTo(X + 0.9 * zm - sw, Y); ctx.stroke();
      // body
      const sneaking = n.criminal && (n.wanted || (n.state === 'work' && n.kind === 'steal'));
      const shirt = sneaking ? '#22222a' : n.role === 'laborer' ? n.shirt : TF.ROLE_SHIRT[n.role] || n.shirt;
      ctx.fillStyle = shirt; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(X - 2.3 * zm, Y - 7.6 * zm, 4.6 * zm, 5 * zm, 1.2 * zm) : ctx.rect(X - 2.3 * zm, Y - 7.6 * zm, 4.6 * zm, 5 * zm); ctx.fill();
      // head
      ctx.fillStyle = n.sick ? '#b7cc98' : n.missed >= 3 || n.cold > 0.55 ? '#cdd3c2' : n.skin; ctx.beginPath(); ctx.arc(X, Y - 9.6 * zm, 2 * zm, 0, TAU); ctx.fill();
      ctx.fillStyle = n.age > 55 ? '#c6c6ca' : n.hair; ctx.beginPath(); ctx.arc(X, Y - 10.1 * zm, 2.05 * zm, Math.PI, TAU); ctx.fill();
      if (sneaking) { ctx.fillStyle = '#121216'; ctx.fillRect(X - 2.1 * zm, Y - 10.4 * zm, 4.2 * zm, 1.3 * zm); }   // a mask over the eyes
      // hats
      const hat = (col, w, h, y0) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(X, Y - 11 * zm + y0, w * zm, h * zm, 0, Math.PI, TAU); ctx.fill(); };
      const building = n.siteId >= 0 && working;
      if (n.role === 'farmer') { hat('#e3c36a', 3.6, 1.1, 0.6 * zm); hat('#e3c36a', 2.1, 2, 0.3 * zm); }
      else if (n.role === 'woodcutter') hat('#3f7a3a', 2.3, 2, 0.4 * zm);
      else if (n.role === 'miner') hat('#6a6a72', 2.3, 2.2, 0.3 * zm);
      else if (n.role === 'merchant') hat('#7a3f9a', 2.5, 2.4, 0.3 * zm);
      else if (n.role === 'miller') hat('#f2efe6', 2.4, 2.2, 0.3 * zm);
      else if (n.role === 'carpenter') hat('#e9e2cf', 2.4, 2.2, 0.3 * zm);
      else if (n.role === 'arborist') hat('#4f8a4a', 2.6, 2.3, 0.3 * zm);
      else if (n.role === 'fisher') hat('#2f6a8f', 2.6, 2.3, 0.3 * zm);
      else if (n.role === 'hunter') { hat('#3b5a2a', 2.5, 2.4, 0.3 * zm); ctx.fillStyle = '#d94a3a'; ctx.fillRect(X + 1.4 * zm, Y - 13.6 * zm, 0.9 * zm, 2.6 * zm); }
      else if (n.role === 'shipwright') hat('#9a7a4a', 2.5, 2.2, 0.3 * zm);
      else if (n.role === 'handyman') hat('#d98a2b', 2.5, 2.3, 0.3 * zm);
      else if (n.role === 'police') { hat('#1f2f55', 2.7, 2.7, 0.2 * zm); ctx.fillStyle = '#e8c24a'; ctx.beginPath(); ctx.arc(X + 1 * zm, Y - 6.2 * zm, 0.75 * zm, 0, TAU); ctx.fill(); }
      else if (n.role === 'doctor') { // white cap with a green cross, and a leather bag in hand
        hat('#ffffff', 2.5, 2.3, 0.3 * zm); ctx.fillStyle = '#2f9e63'; ctx.fillRect(X - 0.35 * zm, Y - 12.7 * zm, 0.7 * zm, 1.9 * zm); ctx.fillRect(X - 0.95 * zm, Y - 12.1 * zm, 1.9 * zm, 0.7 * zm);
        ctx.fillStyle = '#6b4226'; ctx.fillRect(X + n.face * 3.3 * zm - 1.6 * zm, Y - 4.4 * zm, 3.2 * zm, 2.3 * zm); ctx.strokeStyle = '#3f2615'; ctx.lineWidth = 0.6 * zm; ctx.beginPath(); ctx.arc(X + n.face * 3.3 * zm, Y - 4.4 * zm, 0.9 * zm, Math.PI, TAU); ctx.stroke();
      }
      else if (n.role === 'dairyman') hat('#e6e1d2', 2.4, 2.2, 0.3 * zm);
      else if (n.role === 'milkman') hat('#2b4a7a', 2.5, 2.3, 0.3 * zm);
      else if (n.role === 'mayor') { hat('#22304a', 2.4, 3, 0.2 * zm); }
      else if (n.role === 'keeper') { ctx.fillStyle = '#f2efe6'; ctx.fillRect(X - 2 * zm, Y - 6.2 * zm, 4 * zm, 3.6 * zm); }
      else if (building || n.siteId >= 0) hat('#f2c230', 2.5, 2.3, 0.3 * zm);
      // carried goods
      if (n.carry) {
        ctx.fillStyle = n.carry.type === 'wood' ? '#8b5a2b' : n.carry.type === 'stone' ? '#9a9aa4' : n.carry.icon === 'fish' ? '#8fb4c8' : n.carry.icon === 'berry' ? '#b0306a' : n.carry.icon === 'meat' ? '#b5533c' : n.carry.icon === 'milk' ? '#f4f8ff' : '#d9b24a';
        ctx.fillRect(X - 2.4 * zm, Y - 14.6 * zm, 4.8 * zm, 2.8 * zm);
        if (n.carry.type === 'wood') { ctx.fillStyle = '#c99a62'; ctx.fillRect(X - 2.4 * zm, Y - 14.6 * zm, 1.2 * zm, 2.8 * zm); }
      }
      // tools while working
      if (working && n.kind === 'fish') {
        // fishing rod with a line out to a bobber on the water
        const wx = this.px(n.aimX, n.aimY), wy = this.py(n.aimX, n.aimY, -5);
        const dir = wx >= X ? 1 : -1; n.face = dir;
        const tipX = X + dir * 9 * zm, tipY = Y - 16 * zm, bite = n.timer < 1 ? Math.sin(this.t * 25) * 1.2 * zm : 0;
        ctx.strokeStyle = '#6a4a2e'; ctx.lineWidth = 1.2 * zm; ctx.beginPath(); ctx.moveTo(X + dir * 1.5 * zm, Y - 7 * zm); ctx.lineTo(tipX, tipY); ctx.stroke();
        const by = wy + Math.sin(this.t * 3 + n.id) * 0.6 * zm + bite;
        ctx.strokeStyle = 'rgba(235,240,245,0.85)'; ctx.lineWidth = Math.max(1, 0.5 * zm); ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo((tipX + wx) / 2, Math.min(tipY, by) - 3 * zm, wx, by); ctx.stroke();
        ctx.fillStyle = '#d83a2f'; ctx.beginPath(); ctx.arc(wx, by, 1.4 * zm, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(wx, by - 0.5 * zm, 0.8 * zm, 0, Math.PI, true); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.7 * zm; ctx.beginPath(); ctx.ellipse(wx, by + zm, (2.5 + ((this.t * 1.5 + n.id) % 1) * 3) * zm, (1.1 + ((this.t * 1.5 + n.id) % 1)) * zm, 0, 0, TAU); ctx.stroke();
      } else if (working && n.kind === 'douse' && n.fight && n.fight.b) {
        // swing a bucket and hurl water at the flames
        const fb = n.fight.b, tx = this.px(fb.x + fb.w / 2, fb.y + fb.h / 2), ty = this.py(fb.x + fb.w / 2, fb.y + fb.h / 2, 12);
        const dir = tx >= X ? 1 : -1; n.face = dir;
        const ph2 = (this.t * 2.2 + n.id * 0.37) % 1, bx = X + dir * 5 * zm, by = Y - 8 * zm - Math.sin(ph2 * Math.PI) * 3 * zm;
        ctx.fillStyle = '#7a5a36'; ctx.beginPath(); ctx.moveTo(bx - 2.2 * zm, by - 2 * zm); ctx.lineTo(bx + 2.2 * zm, by - 2 * zm); ctx.lineTo(bx + 1.6 * zm, by + 2 * zm); ctx.lineTo(bx - 1.6 * zm, by + 2 * zm); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#4f9ad6'; ctx.fillRect(bx - 2 * zm, by - 2.6 * zm, 4 * zm, 1 * zm);
        if (ph2 > 0.45) { const u = (ph2 - 0.45) / 0.55; ctx.fillStyle = 'rgba(120,190,245,0.9)'; for (let k = 0; k < 5; k++) { const v = Math.min(1, u + k * 0.06); ctx.beginPath(); ctx.arc(bx + (tx - bx) * v, by + (ty - by) * v - Math.sin(Math.PI * v) * 10 * zm, 1.1 * zm, 0, TAU); ctx.fill(); } }
      } else if (working && n.kind === 'shoot') {
        // a hunter draws a bow on the target
        const dir = n.face, bx = X + dir * 4.5 * zm, by = Y - 8 * zm, pull = Math.min(1, (1 - Math.max(0, n.timer) / 0.9)) * 2 * zm;
        ctx.strokeStyle = '#6a4a2e'; ctx.lineWidth = 1.2 * zm; ctx.beginPath(); ctx.ellipse(bx, by, 1.7 * zm, 4.6 * zm, 0, dir > 0 ? -Math.PI / 2 : Math.PI / 2, dir > 0 ? Math.PI / 2 : -Math.PI / 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(240,240,240,0.8)'; ctx.lineWidth = 0.6 * zm; ctx.beginPath(); ctx.moveTo(bx, by - 4.6 * zm); ctx.lineTo(bx - dir * pull, by); ctx.lineTo(bx, by + 4.6 * zm); ctx.stroke();
        ctx.strokeStyle = '#e9dfc2'; ctx.lineWidth = 0.9 * zm; ctx.beginPath(); ctx.moveTo(bx - dir * pull, by); ctx.lineTo(bx + dir * 5 * zm, by); ctx.stroke();
      } else if (working && n.kind === 'pick') {
        ctx.fillStyle = '#b0306a'; ctx.beginPath(); ctx.arc(X + n.face * 3 * zm, Y - 5.5 * zm + Math.sin(this.t * 9) * zm, 1.2 * zm, 0, TAU); ctx.fill();
      } else if (working) {
        const sw2 = Math.sin(this.t * 10 + n.id), dir = n.face;
        ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 1.2 * zm;
        ctx.beginPath(); ctx.moveTo(X + dir * 2 * zm, Y - 6 * zm);
        const tx = X + dir * (5.5 + sw2 * 1.8) * zm, ty = Y - (9 + sw2 * 2.4) * zm;
        ctx.lineTo(tx, ty); ctx.stroke();
        ctx.fillStyle = n.kind === 'chop' ? '#c8ccd4' : n.kind === 'mine' ? '#8a8e98' : n.kind === 'build' ? '#6a6f78' : '#8b6b49';
        ctx.fillRect(tx - 1.4 * zm, ty - 1.2 * zm, 2.8 * zm, 2.2 * zm);
        if (n.kind === 'build' && sw2 > 0.92) this.parts.push({ x: n.x, y: n.y, z: 4, vz: 6, vx: (Math.random() - 0.5) * 6, age: 0, life: 0.6, r: 1.4, dust: true });
      }
      ctx.lineCap = 'butt';
      if (n.hp < 5) { // wounded: a small health bar
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 4.5 * zm, Y - 16.4 * zm, 9 * zm, 1.8 * zm);
        ctx.fillStyle = n.hp > 2 ? '#e0a63a' : '#d8453a'; ctx.fillRect(X - 4.5 * zm, Y - 16.4 * zm, 9 * zm * Math.max(0, n.hp / 5), 1.8 * zm);
      }
      if ((n.threat && n.role !== 'hunter') || n.wanted || (n.fight && n.state === 'walk')) {
        ctx.fillStyle = '#e0392b'; ctx.font = 'bold ' + (9 * zm | 0) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', X, Y - 18 * zm); ctx.textAlign = 'left';
      }
      if (n.sick) { // feverish: queasy green wisps rise from the head
        for (let k = 0; k < 3; k++) {
          const u = (this.t * 0.55 + k / 3 + n.id * 0.17) % 1;
          ctx.fillStyle = 'rgba(134,178,72,' + (0.75 * (1 - u)).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(X + Math.sin(u * 7 + k * 2) * 1.7 * zm, Y - (13 + u * 7) * zm, (0.7 + u * 0.7) * zm, 0, TAU); ctx.fill();
        }
      }
      // chat bubble
      if (n.state === 'chat' && n.timer > 0 && ((n.id * 7 + Math.floor(this.t / 3)) % 3 === 0)) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.ellipse(X + 3 * zm, Y - 17 * zm, 3.8 * zm, 2.6 * zm, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#555'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(X + (1.2 + k * 1.8) * zm, Y - 17 * zm, 0.55 * zm, 0, TAU); ctx.fill(); }
      }
    }

    // ------------------------------------------------------------------ particles & fx
    updateParticles(dt) {
      const town = this.town, parts = this.parts, h = this.hour, winter = this.pal.snow > 0.4;
      if (!this.opts.paused) {
        for (const b of town.buildings) {
          if (b.state !== 'done' || !b.def.chimney) continue;
          const on = winter || (h >= 4.6 && h < 9.5) || (h >= 16 && h < 23.8);
          if (!on || Math.random() > dt * 1.1 * (b.type === 'tavern' ? 2 : 1)) continue;
          const p = this.chimneyPos(b);
          parts.push({ x: p[0], y: p[1], z: p[2] + 12, vz: 7 + Math.random() * 4, vx: (3 + Math.random() * 2) * (1 + this.wx.wind * 3.5), age: 0, life: 3.4 + Math.random(), r: 2 });
        }
        // fires: smoke + embers; ruins smoulder for a while
        const NN = town.world.n;
        for (const f of town.fires) {
          if (f.kind === 'building') {
            const b = f.b, top = (b.def.wallH || 16) + 8;
            if (Math.random() < dt * 9) parts.push({ x: b.x + Math.random() * b.w, y: b.y + Math.random() * b.h, z: top, vz: 12 + Math.random() * 8, vx: (5 + Math.random() * 4) * (1 + this.wx.wind * 3), age: 0, life: 2.6 + Math.random() * 1.4, r: 3, dark: true });
            if (Math.random() < dt * 8) parts.push({ x: b.x + Math.random() * b.w, y: b.y + Math.random() * b.h, z: top - 4, vz: 16 + Math.random() * 10, vx: (Math.random() - 0.3) * 8, age: 0, life: 1.2, r: 0.7, spark: true });
          } else if (Math.random() < dt * 2.5) {
            parts.push({ x: (f.i % NN) + 0.5, y: ((f.i / NN) | 0) + 0.5, z: 26, vz: 10 + Math.random() * 6, vx: (4 + Math.random() * 3) * (1 + this.wx.wind * 3), age: 0, life: 2.2, r: 2.4, dark: true });
          }
        }
        for (const b of town.buildings) {
          if (b.state === 'ruin' && b.ruinT < 200 && Math.random() < dt * 1.4 * (1 - b.ruinT / 200)) {
            parts.push({ x: b.x + Math.random() * b.w, y: b.y + Math.random() * b.h, z: 4, vz: 8 + Math.random() * 4, vx: 3 * (1 + this.wx.wind * 3), age: 0, life: 3, r: 2.2, dark: true });
          }
        }
        // campfire sparks
        if (Math.random() < dt * 4) parts.push({ x: town.fire.x + 0.5, y: town.fire.y + 0.5, z: 14, vz: 14 + Math.random() * 8, vx: (Math.random() - 0.5) * 6, age: 0, life: 1.1, r: 0.7, spark: true });
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.age += dt; p.z += p.vz * dt; p.sx = (p.sx || 0) + p.vx * dt;
        if (p.age > p.life) parts.splice(i, 1);
      }
      if (parts.length > 400) parts.splice(0, parts.length - 400);
    }

    drawParticles() {
      const ctx = this.ctx, zm = this.zm;
      for (const p of this.parts) {
        const k = p.age / p.life, X = this.px(p.x, p.y) + (p.sx || 0) * zm, Y = this.py(p.x, p.y, p.z);
        if (p.spark) { ctx.fillStyle = 'rgba(255,' + (190 - k * 80 | 0) + ',80,' + (1 - k) + ')'; ctx.fillRect(X, Y, zm * 1.4, zm * 1.4); continue; }
        if (p.dark) { ctx.fillStyle = 'rgba(46,44,50,' + (0.5 * (1 - k)) + ')'; ctx.beginPath(); ctx.arc(X, Y, (p.r + k * 7) * zm, 0, TAU); ctx.fill(); continue; }
        if (p.dust) { ctx.fillStyle = 'rgba(180,160,130,' + (0.7 * (1 - k)) + ')'; ctx.beginPath(); ctx.arc(X, Y, p.r * zm * (1 + k), 0, TAU); ctx.fill(); continue; }
        ctx.fillStyle = 'rgba(232,232,236,' + (0.42 * (1 - k)) + ')';
        ctx.beginPath(); ctx.arc(X, Y, (p.r + k * 5) * zm, 0, TAU); ctx.fill();
      }
    }

    drawFx(dt) {
      const town = this.town, ctx = this.ctx, zm = this.zm;
      const fx = town.fx;
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i]; f.age += dt;
        const life = f.type === 'rip' ? 3.4 : f.type === 'hurt' ? 1.2 : 1.3;
        if (f.age > life || (this.opts.speed > 6 && f.type !== 'rip' && f.type !== 'hurt')) { fx.splice(i, 1); continue; }
        if (f.type === 'hurt') {
          const X = this.px(f.x, f.y), Y = this.py(f.x, f.y, 14 + f.age * 14);
          ctx.globalAlpha = 1 - f.age / life; ctx.fillStyle = '#ff5a4a'; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = zm;
          ctx.font = 'bold ' + (9 * zm | 0) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const tx = '-' + (Math.round(f.n * 10) / 10); ctx.strokeText(tx, X, Y); ctx.fillText(tx, X, Y); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
          continue;
        }
        if (f.type === 'rip') { // a pale wisp and a cross drift up where someone died
          const X = this.px(f.x, f.y), Y = this.py(f.x, f.y, 12 + f.age * 9), a = 1 - f.age / life;
          ctx.globalAlpha = a * 0.55; ctx.fillStyle = '#eef3ff'; ctx.beginPath(); ctx.ellipse(X, Y, 3.2 * zm, 5 * zm, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha = a; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(30,30,50,0.6)'; ctx.lineWidth = zm * 0.7;
          ctx.font = 'bold ' + (11 * zm | 0) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.strokeText('\u271D', X, Y - 8 * zm); ctx.fillText('\u271D', X, Y - 8 * zm); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
          continue;
        }
        const X = this.px(f.x, f.y), Y = this.py(f.x, f.y, 16 + f.age * 10), a = 1 - f.age / 1.3;
        ctx.globalAlpha = a;
        drawIcon(ctx, f.type, X - 7 * zm, Y - zm, 9 * zm);
        ctx.fillStyle = '#fff'; ctx.font = 'bold ' + (7.5 * zm | 0) + 'px system-ui, sans-serif'; ctx.textBaseline = 'middle';
        ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2 * zm * 0.5;
        const label = '+' + (Math.round(f.n * 10) / 10);
        ctx.strokeText(label, X - 4 * zm, Y - zm); ctx.fillText(label, X - 4 * zm, Y - zm);
        ctx.globalAlpha = 1;
      }
    }

    // ------------------------------------------------------------------ lights, weather, hud
    // silhouettes of everything tall enough to hide a lit window behind it, kept in draw order
    buildOccluders() {
      const occ = this.occ = [], w = this.town.world, N = w.n, zm = this.zm;
      const P = (gx, gy, z) => [this.px(gx, gy), this.py(gx, gy, z)];
      for (let i = 0; i < this.ents.length; i++) {
        const e = this.ents[i];
        let poly = null, ell = null;
        if (e.t === 2) {
          const b = e.a, d = b.def;
          if (b.state === 'gone' || b.state === 'ruin' || d.field || b.type === 'well') continue;
          const x = b.x, y = b.y, bw = b.w, bh = b.h;
          let wh = d.wallH || 0, rh = d.roofH || 0;
          if (b.type === 'market') { wh = 24; rh = 0; }
          if (b.state === 'site') { wh = Math.max(3, (d.wallH || 14) * Math.min(1, b.progress / d.work)); rh = 0; }
          const pts = [P(x, y, 0), P(x + bw, y, 0), P(x + bw, y + bh, 0), P(x, y + bh, 0), P(x, y, wh), P(x + bw, y, wh), P(x + bw, y + bh, wh), P(x, y + bh, wh)];
          if (rh > 0) {
            if (d.ridge === 'x') pts.push(P(x, y + bh / 2, wh + rh), P(x + bw, y + bh / 2, wh + rh));
            else if (d.ridge === 'y') pts.push(P(x + bw / 2, y, wh + rh), P(x + bw / 2, y + bh, wh + rh));
            else pts.push(P(x + bw / 2, y + bh / 2, wh + rh));
          }
          if (b.type === 'townhall') pts.push(P(x + 1.5, y + 1.5, wh + 46));
          poly = this.hull(pts);
        } else if (e.t === 0) {
          const ti = e.a, st = w.tree[ti], sc = [0, 0.4, 0.7, 1][st] * (0.9 + (w.vari[ti] % 3) * 0.07) * TS;
          const c = P((ti % N) + 0.5, ((ti / N) | 0) + 0.5, w.hgt[ti] * LV);
          ell = [c[0], c[1] - 20 * sc * zm, 11 * sc * zm, 15 * sc * zm];
        } else if (e.t === 6) {
          const ti = e.a, gx = ti % N, gy = (ti / N) | 0, h = w.hgt[ti] * LV;
          poly = this.hull([P(gx, gy, h), P(gx + 1, gy, h), P(gx + 1, gy + 1, h), P(gx, gy + 1, h), P(gx + 1, gy, 0), P(gx + 1, gy + 1, 0), P(gx, gy + 1, 0)]);
        } else continue;
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        if (poly) for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
        else { x0 = ell[0] - ell[2]; x1 = ell[0] + ell[2]; y0 = ell[1] - ell[3]; y1 = ell[1] + ell[3]; }
        occ.push({ i, x0, x1, y0, y1, poly, ell });
      }
    }

    // is this light covered by something drawn after it, i.e. standing in front of it?
    hiddenLight(px, py, ord) {
      if (ord === undefined) return false;
      for (const o of this.occ) {
        if (o.i <= ord || px < o.x0 || px > o.x1 || py < o.y0 || py > o.y1) continue;
        if (o.ell) { const dx = (px - o.ell[0]) / o.ell[2], dy = (py - o.ell[1]) / o.ell[3]; if (dx * dx + dy * dy <= 1) return true; }
        else {
          const p = o.poly; let pos = false, neg = false;
          for (let k = 0; k < p.length; k++) {
            const a = p[k], b = p[(k + 1) % p.length], c = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
            if (c > 0) pos = true; else if (c < 0) neg = true;
          }
          if (!(pos && neg)) return true;
        }
      }
      return false;
    }

    drawLights() {
      const ctx = this.ctx, la = this.lightAlpha;
      this.buildOccluders();
      ctx.globalCompositeOperation = 'lighter';
      for (const g of this.glows) {
        const a = Math.max(g.a * la, g.always ? g.always * (1 - la * 0.4) : 0) * (g.always ? 1 : 1);
        if (a < 0.02 || this.hiddenLight(g.x, g.y, g.ord)) continue;
        ctx.globalAlpha = Math.min(1, a);
        ctx.drawImage(this.glowSprite, g.x - g.r, g.y - g.r, g.r * 2, g.r * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (la > 0.05) {
        ctx.globalAlpha = Math.min(1, la * 1.4);
        ctx.fillStyle = '#ffe0a0';
        for (const w of this.wins) {
          const lx = w.q ? (w.q[0] + w.q[4]) / 2 : w.s[0] + w.s[2] / 2, ly = w.q ? (w.q[1] + w.q[5]) / 2 : w.s[1] + w.s[3] / 2;
          if (this.hiddenLight(lx, ly, w.ord)) continue;
          if (w.q) { ctx.beginPath(); ctx.moveTo(w.q[0], w.q[1]); ctx.lineTo(w.q[2], w.q[3]); ctx.lineTo(w.q[4], w.q[5]); ctx.lineTo(w.q[6], w.q[7]); ctx.closePath(); ctx.fill(); }
          else ctx.fillRect(w.s[0], w.s[1], w.s[2], w.s[3]);
        }
        ctx.globalAlpha = 1;
      }
    }

    // ------------------------------------------------------------------ weather
    softSprite(r, g, b, size) {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const x = c.getContext('2d'), gr = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      gr.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)'); gr.addColorStop(0.5, 'rgba(' + r + ',' + g + ',' + b + ',0.45)'); gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
      x.fillStyle = gr; x.fillRect(0, 0, size, size);
      return c;
    }

    // big soft shadows drifting across the land; stronger when overcast
    drawCloudShadows() {
      if (this.ambient) return this.ambient.drawCloudShadows();
      const ctx = this.ctx, W = this.W, H = this.H, wx = this.wx;
      const a = (0.06 + wx.cloud * 0.2) * (1 - this.night * 0.75);
      if (a < 0.03) return;
      const spd = 10 + wx.wind * 60;
      ctx.globalAlpha = Math.min(0.5, a);
      for (let i = 0; i < 7; i++) {
        const size = (240 + ((i * 97) % 200)) * this.dpr * (0.85 + wx.cloud * 0.5);
        const span = W + size * 2;
        const x = ((((i * 0.37 * span + this.t * spd * this.dpr * (0.6 + (i % 3) * 0.25)) % span) + span) % span) - size;
        const y = ((i * 0.61 * H * 1.3) % (H + size)) - size * 0.2;
        ctx.drawImage(this.cloudSprite, x - size, y - size * 0.55, size * 2, size * 1.1);
      }
      ctx.globalAlpha = 1;
    }

    drawWeather(dt) {
      const ctx = this.ctx, W = this.W, H = this.H, wx = this.wx, dpr = this.dpr, n = this.drops.length;
      const slant = 0.1 + wx.wind * 0.5;

      // rain + ground splashes
      const rainN = Math.floor(wx.rain * n);
      if (rainN > 0) {
        ctx.strokeStyle = 'rgba(200,215,240,' + (0.3 + 0.2 * wx.storm) + ')'; ctx.lineWidth = dpr; ctx.beginPath();
        for (let i = 0; i < rainN; i++) {
          const d = this.drops[i];
          d.y += dt * (1.8 + wx.storm * 0.9) * d.s; d.x -= dt * slant * 1.4 * d.s;
          if (d.y > 1) { d.y -= 1; d.x = Math.random(); } if (d.x < 0) d.x += 1;
          const X = d.x * W, Y = d.y * H;
          ctx.moveTo(X, Y); ctx.lineTo(X - slant * 18 * dpr * d.s, Y + (14 + 8 * wx.storm) * dpr * d.s);
        }
        ctx.stroke();
        const want = rainN * dt * 0.5;
        for (let k = 0; k < want + Math.random(); k++) if (this.splashes.length < 140) this.splashes.push({ x: Math.random() * W, y: H * (0.2 + Math.random() * 0.8), age: 0 });
      }
      for (let i = this.splashes.length - 1; i >= 0; i--) {
        const s = this.splashes[i]; s.age += dt;
        if (s.age > 0.35) { this.splashes.splice(i, 1); continue; }
        const k = s.age / 0.35;
        ctx.strokeStyle = 'rgba(225,238,255,' + (0.5 * (1 - k)) + ')'; ctx.lineWidth = dpr * 0.9;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, (1.5 + k * 5) * dpr, (0.7 + k * 2) * dpr, 0, 0, TAU); ctx.stroke();
      }

      // snow
      const snowN = Math.floor(wx.snow * n);
      if (snowN > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = 0; i < snowN; i++) {
          const d = this.drops[i];
          d.y += dt * (0.1 + wx.wind * 0.12) * (0.6 + d.s); d.x += (Math.sin(this.t * 0.8 + i) * 0.01 + 0.015 + wx.wind * 0.12) * dt * (0.5 + d.s);
          if (d.y > 1) { d.y -= 1; d.x = Math.random(); } if (d.x > 1) d.x -= 1;
          const sz = (1.6 + d.s * 1.8) * dpr;
          ctx.fillRect(d.x * W, d.y * H, sz, sz);
        }
      }

      // falling leaves in autumn, blossom petals in spring
      const season = this.town.clock.season;
      const lf = (season === 2 ? 1 : season === 0 ? 0.55 : 0) * (1 - Math.min(1, wx.snow + wx.rain));
      const leafN = Math.floor(lf * this.leaves.length * (0.4 + wx.wind * 0.9));
      if (leafN > 0) {
        const cols = season === 2 ? ['#d9772b', '#c0452a', '#e3a93a', '#9c5a22'] : ['#f6c6d8', '#fbe3ec', '#f0a9c4'];
        for (let i = 0; i < leafN; i++) {
          const l = this.leaves[i];
          l.x += dt * (30 + wx.wind * 200) * dpr * (0.5 + l.s); l.y += dt * (16 + Math.sin(this.t * 1.7 + i) * 12) * dpr * (0.5 + l.s); l.r += dt * (1 + l.s * 3);
          if (l.x > W + 20) { l.x = -20; l.y = Math.random() * H; } if (l.y > H + 20) { l.y = -20; l.x = Math.random() * W; }
          ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.r); ctx.fillStyle = cols[l.c % cols.length];
          ctx.fillRect(-2.2 * dpr * l.s, -1.2 * dpr, 4.4 * dpr * l.s, 2.4 * dpr); ctx.restore();
        }
      }

      // fog + blizzard whiteout
      if (wx.fog > 0.02) {
        const hz = 'rgba(' + Math.min(255, this.tint[0] * 0.8 + 40 | 0) + ',' + Math.min(255, this.tint[1] * 0.8 + 40 | 0) + ',' + Math.min(255, this.tint[2] * 0.8 + 40 | 0) + ',';
        ctx.fillStyle = hz + (wx.fog * 0.34) + ')'; ctx.fillRect(0, 0, W, H);
        const sz = Math.max(W, H) * 0.7;
        ctx.globalAlpha = wx.fog * 0.45;
        for (let i = 0; i < 5; i++) {
          const x = ((i * 0.31 * W + this.t * (6 + i * 3) * dpr) % (W + sz)) - sz * 0.5, y = (0.1 + ((i * 0.23) % 0.9)) * H;
          ctx.drawImage(this.fogSprite, x - sz / 2, y - sz / 3, sz, sz * 0.66);
        }
        ctx.globalAlpha = 1;
      }
      if (wx.snow > 0.6 && wx.wind > 0.55) { ctx.fillStyle = 'rgba(235,242,250,' + Math.min(0.4, (wx.snow - 0.6) * 0.9) + ')'; ctx.fillRect(0, 0, W, H); }

      // lightning: real strikes come from the simulation and the bolt lands on the actual target
      const strikes = this.town.strikes;
      if (strikes.length) {
        const s = strikes[strikes.length - 1];
        const tx = this.px(s.x, s.y), ty = this.py(s.x, s.y, 0);
        const pts = []; let x = tx + (Math.random() - 0.5) * 120 * dpr, y = -10;
        const steps = Math.max(6, Math.floor((ty + 10) / (24 * dpr)));
        for (let k = 0; k < steps; k++) { const f = k / steps; pts.push([x, y]); y += (ty + 10) / steps; x += (tx - x) * (0.25 + f * 0.5) + (Math.random() - 0.5) * 36 * dpr * (1 - f); }
        pts.push([tx, ty]);
        this.bolt = pts; this.flash = 1; this.second = false;
        strikes.length = 0;
      }
      // distant flickers in a storm (no bolt)
      if (wx.storm > 0.35 && this.flash <= 0 && Math.random() < dt * 0.1 * wx.storm) { this.flash = 0.6; this.second = true; this.bolt = null; }
      if (this.flash > 0) {
        ctx.fillStyle = 'rgba(228,234,255,' + (this.flash * 0.45) + ')'; ctx.fillRect(0, 0, W, H);
        if (this.bolt && this.flash > 0.45) {
          ctx.lineJoin = 'round';
          for (const [w, a] of [[8 * dpr, 0.22], [2.6 * dpr, 0.95]]) {
            ctx.strokeStyle = 'rgba(240,244,255,' + a * this.flash + ')'; ctx.lineWidth = w; ctx.beginPath();
            this.bolt.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
          }
        }
        this.flash -= dt * 3.4;
        if (this.flash < 0.5 && !this.second) { this.second = true; this.flash = 0.85; }
      }

      // soft vignette
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.78);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(8,14,30,' + (0.34 + wx.cloud * 0.12) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    // a red banner while a building is on fire, so the emergency is impossible to miss
    drawAlerts() {
      const town = this.town, burning = town.fires.filter((f) => f.kind === 'building');
      if (!burning.length) return;
      const ctx = this.ctx, s = this.dpr, b = burning[0].b, pulse = 0.78 + 0.22 * Math.sin(this.t * 6);
      const msg = '\u{1F525}  FIRE!  The ' + b.def.name + (burning.length > 1 ? ' and ' + (burning.length - 1) + ' more are' : ' is') + ' burning';
      ctx.font = 'bold ' + 17 * s + 'px system-ui, sans-serif';
      const w = ctx.measureText(msg).width + 36 * s, x = (this.W - w) / 2, y = 14 * s;
      ctx.globalAlpha = pulse; ctx.fillStyle = 'rgba(170,28,18,0.92)';
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, 34 * s, 9 * s); ctx.fill(); } else ctx.fillRect(x, y, w, 34 * s);
      ctx.strokeStyle = 'rgba(255,200,120,0.9)'; ctx.lineWidth = 2 * s; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(msg, this.W / 2, y + 17.5 * s);
      ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    }

    drawHUD() {
      if (!this.opts.hud) return;
      const ctx = this.ctx, town = this.town, clock = town.clock, s = this.dpr, now = Date.now();
      const hh = Math.floor(clock.hour), mm = Math.floor((clock.hour % 1) * 60);
      const season = TF.SEASON_NAMES[clock.season];
      const showMilk = town.stock.milk > 0 || town.countDone('dairy') > 0;
      const pad = 14 * s, bw = (showMilk ? 450 : 372) * s, bh = 86 * s;
      ctx.fillStyle = 'rgba(14,20,34,0.55)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(pad, pad, bw, bh, 10 * s) : ctx.rect(pad, pad, bw, bh); ctx.fill();
      ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff'; ctx.font = '600 ' + 14 * s + 'px system-ui, sans-serif';
      const wlabel = town.weather.label ? '  ·  ' + town.weather.label : '';
      ctx.fillText('Day ' + clock.day + '  ·  ' + season + wlabel + '  ·  ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), pad + 12 * s, pad + 24 * s);
      ctx.font = (13 * s) + 'px system-ui, sans-serif'; ctx.fillStyle = '#d8e2f0';
      ctx.fillText(TF.STAGES[town.stage].name + '  ·  Population ' + town.npcs.length + (town.sickCount ? '  ·  ' + town.sickCount + ' ill' : '') + (this.opts.paused ? '  ·  PAUSED' : this.opts.speed !== 1 ? '  ·  ×' + this.opts.speed : ''), pad + 12 * s, pad + 46 * s);
      const res = [['#c68a4a', 'wood', town.stock.wood], ['#b4b8c4', 'stone', town.stock.stone], ['#f0cf5a', 'food', town.stock.food], ['#e8c690', 'boards', town.stock.boards]];
      if (showMilk) res.push(['#f4f8ff', 'milk', town.stock.milk]);
      res.forEach((r, i) => {
        const x = pad + 12 * s + i * 76 * s;
        drawIcon(ctx, r[1], x + 8 * s, pad + 62 * s, 17 * s);
        ctx.fillStyle = '#fff'; ctx.fillText(String(Math.floor(r[2])), x + 21 * s, pad + 67 * s);
      });
      // event log
      const logs = town.logs.slice(-6);
      ctx.font = (12.5 * s) + 'px system-ui, sans-serif';
      let y = this.H - pad - 4 * s;
      for (let i = logs.length - 1; i >= 0; i--) {
        const age = (now - logs[i].ts) / 1000 * Math.min(1, 1);
        const a = clamp(1 - (age - 14) / 6, 0, 1);
        if (a <= 0) continue;
        ctx.globalAlpha = a; ctx.fillStyle = 'rgba(14,20,34,0.55)';
        const tw = ctx.measureText(logs[i].msg).width;
        ctx.fillRect(pad, y - 14 * s, tw + 16 * s, 19 * s);
        ctx.fillStyle = '#fff'; ctx.fillText(logs[i].msg, pad + 8 * s, y);
        y -= 23 * s;
      }
      ctx.globalAlpha = 1;
      const hint = clamp(1 - ((now - this.started) / 1000 - 12) / 4, 0, 1);
      if (hint > 0) {
        ctx.globalAlpha = hint; ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.textAlign = 'right';
        ctx.fillText('Space pause · +/- speed · H hide HUD · C free camera · drag/scroll to look around · Shift+R new town', this.W - pad, this.H - pad);
        ctx.textAlign = 'left'; ctx.globalAlpha = 1;
      }
    }
  }

  TF.Renderer = Renderer;
})();
