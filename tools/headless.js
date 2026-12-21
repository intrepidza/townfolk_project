// Headless simulation runner for tuning/verification: node tools/headless.js [seed] [days] [--quiet]
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..', 'js');
const files = ['config', 'rng', 'clock', 'buildings', 'world', 'path', 'npc', 'animals', 'town'];
const ctx = vm.createContext({ console, Math, Date, Uint8Array, Int16Array, Float32Array, Int32Array, Uint32Array, Set, Map, Object, Array, Infinity });
ctx.globalThis = ctx;
for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const TF = ctx.TF;

const seed = parseInt(process.argv[2] || '1234', 10);
const days = parseFloat(process.argv[3] || '10');
const clock = new TF.Clock();
const town = new TF.Town(seed, clock);
town.init();

const dt = TF.CFG.SIM_DT;
const total = (days * TF.CFG.DAY_SECONDS) / dt;
let nextReport = 0;
const t0 = Date.now();
for (let s = 0; s < total; s++) {
  town.update(dt);
  const d = clock.dayIndex;
  if (d >= nextReport) {
    nextReport = d + 1;
    const counts = {};
    for (const b of town.buildings) counts[b.type + (b.state === 'site' ? '*' : '')] = (counts[b.type + (b.state === 'site' ? '*' : '')] || 0) + 1;
    const states = {};
    for (const n of town.npcs) states[n.state] = (states[n.state] || 0) + 1;
    console.log(
      `day ${clock.day} season ${TF.SEASON_NAMES[clock.season]} pop ${town.npcs.length} stage ${town.stage} ` +
      `wood ${town.stock.wood | 0} stone ${town.stock.stone | 0} food ${town.stock.food | 0} stuck ${town.stats.stuck} ` +
      `lamps ${town.lamps.length} trees ${town.world.treeCount}`
    );
    if (!process.argv.includes('--quiet')) console.log('   ', JSON.stringify(counts), JSON.stringify(states));
  }
}
console.log('elapsed ms', Date.now() - t0);
console.log(town.logs.slice(-12).map((l) => l.msg).join('\n'));
