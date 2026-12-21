const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(5,clock);t.init();
for(let s=0;s<30*240/0.05;s++)t.update(0.05);
const y=t.buildings.find(b=>b.type==='boatyard'), fb=t.fishBoats[0];
console.log('yard',y&&y.state,'pier',JSON.stringify(y&&y.pier),'boats',t.fishBoats.length,'openWater',y&&t.openWater(y.pier.mx,y.pier.my));
const w=t.world,N=w.n,p=y.pier;
console.log('terrain around mooring:');
for(let yy=p.my-6;yy<=p.my+6;yy++){let row='';for(let xx=p.mx-12;xx<=p.mx+12;xx++){row+=(!w.inb(xx,yy)?'#':xx===p.mx&&yy===p.my?'M':w.terrain[yy*N+xx]===1?'~':'.');}console.log(row);}
const n=t.npcs.find(q=>q.role==='fisher');
let reasons={owner:0,state:0,nospots:0,nopath:0,ok:0};
for(let k=0;k<20;k++){ const f=t.fishBoats[0]; f.owner=n.id; f.state='moored'; f.cooldown=0; t.boardBoat(f,n); if(f.state==='out'){reasons.ok++; f.state='moored';n.boat=null;n.hidden=false;n.state='idle';f.crew=null;f.owner=null;} else reasons.nopath++; }
console.log(JSON.stringify(reasons));
