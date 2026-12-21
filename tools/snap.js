const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF;const clock=new TF.Clock();const town=new TF.Town(1234,clock);town.init();
const days=parseFloat(process.argv[2]||'12');
for(let s=0;s<days*240/0.05;s++)town.update(0.05);
const w=town.world,N=w.n;let rows=[];
for(let y=0;y<N;y++){let r='';for(let x=0;x<N;x++){const i=y*N+x;let c;
 if(w.terrain[i]===1)c='w';else if(w.occ[i]>=0)c='b';else if(w.tree[i]>=2)c='t';else if(w.rock[i]>0)c='r';else if(w.terrain[i]===2)c='d';else if(w.terrain[i]===4)c='p';else if(w.terrain[i]===3)c='f';else c='g';r+=c;}rows.push(r);}
const out={rows,b:town.buildings.map(b=>[b.type,b.x,b.y,b.w,b.h,b.state==='site'?1:0]),n:town.npcs.map(n=>[+n.x.toFixed(1),+n.y.toFixed(1)]),lamps:town.lamps.map(l=>[l.x,l.y]),day:clock.day,pop:town.npcs.length};
console.log(JSON.stringify(out));
