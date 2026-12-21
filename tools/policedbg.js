const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(31,clock);t.init();
for(let s=0;s<20*240/0.05;s++)t.update(0.05);
t.forceWeather='clear'; t.clock.t += ((9-t.clock.hour+24)%24)*10; for(let i=0;i<200;i++)t.update(0.05);
const w=t.world; let lion=null;
for(let k=0;k<400&&!lion;k++){const x=t.cx+(Math.random()-0.5)*22,y=t.cy+(Math.random()-0.5)*22; if(w.passable(Math.floor(x),Math.floor(y))&&Math.hypot(x-t.fire.x,y-t.fire.y)>9){lion=new TF.Animal(t,9999,'lion',x,y);t.animals.push(lion);}}
t.animals=t.animals.filter(a=>a.kind==='deer'||a===lion);
const cop=t.npcs.find(n=>n.role==='police');
for(let sec=1;sec<=120;sec++){for(let i=0;i<20;i++)t.update(0.05); if(sec%10===0) console.log('t+'+sec,'cop state',cop.state,cop.kind||'','act',cop.act(),'lastAct',cop.lastAct,'hidden',cop.hidden,'hp',cop.hp.toFixed(1),'threat',!!cop.threat,'dist',cop.threat?Math.hypot(cop.threat.x-cop.x,cop.threat.y-cop.y).toFixed(1):'-','pos',cop.x.toFixed(0),cop.y.toFixed(0),'lion',lion.x.toFixed(0),lion.y.toFixed(0),lion.state);}
