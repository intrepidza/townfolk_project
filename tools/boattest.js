// node tools/boattest.js [seed] [days]: check boat arrivals, fishing and berry foraging
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),town=new TF.Town(+process.argv[2]||5,clock);town.init();
const days=+process.argv[3]||25;let maxBoats=0,picks=0,fish=0,overland=0;
const orig=town.addStock.bind(town);town.addStock=(t,n,npc,a,icon)=>{if(icon==='berry')picks++;if(icon==='fish')fish++;return orig(t,n,npc,a,icon)};
for(let s=0;s<days*240/0.05;s++){town.update(0.05);maxBoats=Math.max(maxBoats,town.boats.length);}
const st={};for(const b of town.buildings)st[b.type]=(st[b.type]||0)+1;
console.log('pop',town.npcs.length,'dock',JSON.stringify(town.dock),'arrived',town.stats.arrived,'maxBoats',maxBoats,'incoming',town.incoming);
console.log('berry drops',picks,'fish drops',fish,'ripe bushes',town.world.ripeCount,'stuck',town.stats.stuck);
console.log('buildings',JSON.stringify(st));
console.log(town.logs.filter(l=>/boat/.test(l.msg)).slice(-3).map(l=>l.msg).join(' | '));
