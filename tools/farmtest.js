// node tools/farmtest.js [seed] [days]: farms stay on the outskirts and get relocated as the town grows
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(+process.argv[2]||5,clock);t.init();
let minPlaced=99,moved=0;const op=t.placeBuilding.bind(t);
t.placeBuilding=(type,x,y,...r)=>{const def=TF.BDEF[type];if(def.field){const d=Math.hypot(x+def.w/2-t.cx,y+def.h/2-t.cy);minPlaced=Math.min(minPlaced,d);}return op(type,x,y,...r)};
const od=t.demolish.bind(t);t.demolish=(b)=>{moved++;return od(b)};
const days=+process.argv[3]||45;
for(let s=0;s<days*240/0.05;s++)t.update(0.05);
const farms=t.buildings.filter(b=>b.def.field&&b.state!=='gone'&&b.state!=='ruin');
console.log('pop',t.npcs.length,'farmRadius',t.farmRadius().toFixed(1),'farms',farms.map(b=>Math.hypot(b.x+b.w/2-t.cx,b.y+b.h/2-t.cy).toFixed(0)).join(','),'closest farm ever placed',minPlaced.toFixed(1),'relocated',moved,'stuck',t.stats.stuck);
console.log(t.logs.filter(l=>/cleared as the town grew/.test(l.msg)).length,'relocation messages; food',t.stock.food|0);
