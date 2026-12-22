// Sickness and doctor check: node tools/sicktest.js [seed] [days] [off|nodoctor]
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..', 'js');
const ctx = vm.createContext({ console, Math, Date, Uint8Array, Int16Array, Float32Array, Int32Array, Uint32Array, Set, Map, Object, Array, Infinity });
ctx.globalThis = ctx;
for (const f of ['config', 'rng', 'clock', 'buildings', 'world', 'path', 'npc', 'animals', 'town']) vm.runInContext(fs.readFileSync(path.join(root, f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const TF = ctx.TF, seed = +(process.argv[2] || 5), days = +(process.argv[3] || 60), mode = process.argv[4] || '';
if (mode === 'off') TF.CFG.SICKNESS = false;
if (mode === 'nodoctor') TF.BDEF.clinic.stage = 99;
const clock = new TF.Clock(), town = new TF.Town(seed, clock); town.init();
const per = Math.round(TF.CFG.DAY_SECONDS / TF.CFG.SIM_DT);
let maxIll = 0, illDays = 0, clinicDay = 0, waits = [], since = new Map(), nightVisits = 0, visits = 0, inTreat = false, vigilant = 0;
for (let d = 1; d <= days; d++) for (let i = 0; i < per; i++) {
  town.update(TF.CFG.SIM_DT);
  if (i % 20) continue;
  maxIll = Math.max(maxIll, town.sickCount); illDays += town.sickCount * 20 / per;
  if (!clinicDay && town.npcs.some((n) => n.role === 'doctor')) clinicDay = d;
  for (const n of town.npcs) {
    if (n.sick && !n.treated && !since.has(n.id)) since.set(n.id, town.time);
    if (since.has(n.id) && (n.treated || !n.sick)) { if (n.treated && clinicDay) waits.push((town.time - since.get(n.id)) / 10); since.delete(n.id); }
    if (n.sick && !n.hidden && n.state === 'work') vigilant++;   // the ill must not be at work
  }
  const tr = town.npcs.some((n) => n.insideKind === 'treat' && n.hidden);
  if (tr && !inTreat) { visits++; if (clock.hour > 21.5 || clock.hour < 5) nightVisits++; }
  inTreat = tr;
}
waits.sort((a, b) => a - b);
const s = town.stats;
console.log(`seed ${seed} ${mode || 'normal'} days ${days} pop ${town.npcs.length} built ${town.buildings.filter((b) => b.state === 'done').length} | doctor from day ${clinicDay} | ill ${s.ill || 0} treated ${s.treated || 0} recovered ${s.recovered || 0} maxAtOnce ${maxIll} avgIll ${(illDays / days).toFixed(2)} | wait h median ${waits.length ? waits[waits.length >> 1].toFixed(1) : '-'} max ${waits.length ? waits[waits.length - 1].toFixed(1) : '-'} | visits ${visits} night ${nightVisits} | deaths ${JSON.stringify(Object.fromEntries(Object.entries(s).filter((e) => e[0].startsWith('deaths'))))} stuck ${s.stuck} illAtWork ${vigilant}`);
// save and reload keeps the ill ill
const q = town.npcs.filter((n) => !n.sick && !n.boat).slice(0, 2); if (mode !== 'off') q.forEach((n) => town.fallIll(n));
const before = town.npcs.map((n) => [n.id, n.sick, n.treated, n.immuneUntil, n.role].join()).join('|');
const t2 = TF.Town.fromSave(JSON.parse(JSON.stringify(town.serialize())), new TF.Clock());
console.log('  save round trip', t2.npcs.map((n) => [n.id, n.sick, n.treated, n.immuneUntil, n.role].join()).join('|') === before ? 'ok' : 'MISMATCH');
