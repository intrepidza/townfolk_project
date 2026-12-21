// node tools/firedrill.js [seed] [hour]: strike a building and see who responds
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(+process.argv[2]||5,clock);t.init();
for(let s=0;s<18*240/0.05;s++)t.update(0.05);
const hour=+process.argv[3]||10; t.forceWeather='clear'; t.clock.t += ((hour-t.clock.hour+24)%24)*10; for(let i=0;i<300;i++)t.update(0.05);
const outdoors=t.npcs.filter(n=>!n.hidden).length;
t.strike(true); const f=t.fires.find(x=>x.kind==='building'); const name=f&&f.b.def.name;
console.log('hour',hour,'pop',t.npcs.length,'outdoors',outdoors,'burning',name);
for(let sec=1;sec<=30;sec++){ for(let i=0;i<20;i++)t.update(0.05);
  if(sec%3===0||!t.fires.length){ const fighters=t.npcs.filter(n=>n.fight).length, running=t.npcs.filter(n=>n.running).length, dousing=t.npcs.filter(n=>n.kind==='douse'&&n.state==='work').length;
   console.log('t+'+sec+'s','alert',t.fireAlert,'fighters',fighters,'dousing',dousing,'running',running,'burn',f?f.b.burn.toFixed(2):'-','fires',t.fires.length); if(!t.fires.length) break; } }
console.log(t.logs.slice(-3).map(l=>l.msg).join(' | '));
