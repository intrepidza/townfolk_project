// node tools/runtest.js: compare villager speeds when walking normally vs. running in a crisis
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(5,clock);t.init();
for(let s=0;s<14*240/0.05;s++)t.update(0.05);
function measure(label,secs){const walkers=new Map();let dist=0,time=0,run=0,n0=0;
 for(let s=0;s<secs/0.05;s++){const before=t.npcs.map(n=>[n,n.x,n.y,n.state==='walk',n.running]);t.update(0.05);
  for(const [n,x,y,w,r] of before){ if(w&&n.state==='walk'){dist+=Math.hypot(n.x-x,n.y-y);time+=0.05;if(r)run++;n0++;} } }
 console.log(label,'avg walking speed',(dist/time||0).toFixed(2),'tiles/s','running samples',run,'of',n0);}
// daytime, clear
t.forceWeather='clear'; t.clock.t += ((9-t.clock.hour+24)%24)*10; measure('normal day   ',60);
// thunderstorm: everyone outdoors runs for cover
t.forceWeather='storm'; measure('thunderstorm ',40);
// fire
t.forceWeather='clear'; t.clock.t += ((10-t.clock.hour+24)%24)*10; for(let i=0;i<200;i++)t.update(0.05); t.strike(true); measure('fire alarm   ',20);
