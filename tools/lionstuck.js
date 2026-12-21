// node tools/lionstuck.js [seed]: park a lion beside the town and watch what the villagers do
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(+process.argv[2]||5,clock);t.init();
for(let s=0;s<20*240/0.05;s++)t.update(0.05);
t.forceWeather='clear'; t.clock.t += ((9-t.clock.hour+24)%24)*10; for(let i=0;i<200;i++)t.update(0.05);
// put a lion on the edge of the settlement, outdoors where workers go
const w=t.world; let lion=null;
for(let k=0;k<400&&!lion;k++){const x=t.cx+(Math.random()-0.5)*22,y=t.cy+(Math.random()-0.5)*22; if(w.passable(Math.floor(x),Math.floor(y))&&Math.hypot(x-t.fire.x,y-t.fire.y)>9){lion=new TF.Animal(t,9999,'lion',x,y);t.animals.push(lion);}}
t.animals=t.animals.filter(a=>a.kind==='deer'||a===lion);
const hunters=t.npcs.filter(n=>n.role==='hunter').length, police=t.npcs.filter(n=>n.role==='police').length;
console.log('pop',t.npcs.length,'hunters',hunters,'police',police,'lion at',lion.x.toFixed(0),lion.y.toFixed(0));
let hideSamples=0,total=0,doorDance=0;
for(let sec=1;sec<=240;sec++){ for(let i=0;i<20;i++){ if(lion.dead)break; t.update(0.05);} 
  const hiding=t.npcs.filter(n=>n.hidden&&n.insideKind==='shelter').length; hideSamples+=hiding; total+=t.npcs.length;
  if(sec%30===0||lion.dead) console.log('t+'+sec+'s','hiding',hiding,'threatened',t.npcs.filter(n=>n.threat).length,'defenders engaged',t.npcs.filter(n=>(n.role==='hunter'||n.role==='police')&&n.threat).length,'lion',lion.dead?'DEAD':lion.state+' hp '+lion.hp.toFixed(1));
  if(lion.dead||!t.animals.includes(lion)) break; }
console.log('share of villagers hiding while the lion lived:',(100*hideSamples/total).toFixed(0)+'%','deaths',JSON.stringify(Object.fromEntries(Object.entries(t.stats).filter(([k])=>k.startsWith('deaths')))));
console.log(t.logs.filter(l=>/lion|killed/i.test(l.msg)).slice(-4).map(l=>l.msg).join('\n'));
