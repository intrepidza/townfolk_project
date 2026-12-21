const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(+process.argv[2]||12,clock);t.init();
let lastDay=-1;
for(let s=0;s<30*240/0.05;s++){t.update(0.05);const d=clock.dayIndex;if(d!==lastDay&&d%3===0){lastDay=d;
 const done=t.buildings.filter(b=>b.state==='done'&&b.type!=='shed'&&!b.def.field);const h=t.npcs.filter(n=>n.role==='handyman');
 const ws=t.buildings.filter(b=>b.type==='workshop');
 console.log('day',d+1,'pop',t.npcs.length,'bld',done.length,'minCond',Math.min(...done.map(b=>b.cond)).toFixed(0),'avg',(done.reduce((a,b)=>a+b.cond,0)/done.length).toFixed(0),'workshops',ws.map(w=>w.state+':'+w.workers.length).join(','),'handymen',h.length,'wood',t.stock.wood|0,'hstates',h.map(n=>n.state).join('/'));}}
