// node tools/featuretest.js [seed] [days]: decay + handymen, crime + police, dairy + milkman
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(+process.argv[2]||5,clock);t.init();
const days=+process.argv[3]||45;let repairs=0,deliveries=0,milkings=0;
const os=t.addStock.bind(t);t.addStock=(ty,n,npc,a,icon)=>{if(icon==='milk')milkings++;return os(ty,n,npc,a,icon)};
for(let s=0;s<days*240/0.05;s++){t.update(0.05);}
const st={};for(const b of t.buildings)st[b.type+':'+b.state]=(st[b.type+':'+b.state]||0)+1;
const done=t.buildings.filter(b=>b.state==='done'&&b.type!=='shed'&&!b.def.field);
const avg=done.reduce((s,b)=>s+b.cond,0)/(done.length||1);
console.log('pop',t.npcs.length,'avg condition',avg.toFixed(0),'min',Math.min(...done.map(b=>b.cond)).toFixed(0),'stuck',t.stats.stuck);
console.log(JSON.stringify(Object.fromEntries(Object.entries(st).filter(([k])=>/workshop|police|dairy|ruin|gone/.test(k)))));
const roles={};for(const n of t.npcs)roles[n.role]=(roles[n.role]||0)+1;console.log('roles',JSON.stringify(Object.fromEntries(Object.entries(roles).filter(([k])=>/handyman|police|dairyman|milkman/.test(k)))));
console.log('thefts',t.stats.thefts||0,'arrests',t.stats.arrests||0,'milk stock',t.stock.milk.toFixed(1),'milkings',milkings,'house milk',t.buildings.filter(b=>b.milk>0).length,'criminals now',t.npcs.filter(n=>n.criminal).length);
console.log(t.logs.filter(l=>/collaps|stole|raid|break-in|arrest|released|caught|fled|thief|Thieves/i.test(l.msg)).slice(-8).map(l=>l.msg).join('\n'));
