// node tools/pathtest.js [days]: does the town ever cut walkable ground off from the shed? (compares KEEP_PATHS on/off)
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
function run(seed,days,keep){
  const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
  for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
  const TF=ctx.TF; TF.CFG.KEEP_PATHS=keep;
  const clock=new TF.Clock(),t=new TF.Town(seed,clock);t.init();
  for(let s=0;s<days*240/0.05;s++)t.update(0.05);
  // land that is cut off now but would be reachable if the buildings were not there: i.e. truly sealed off BY buildings
  const w=t.world,N=w.n,now=t.flood(null);
  const saved=w.block.slice(), foot=new Uint8Array(N*N);
  for(const b of t.buildings){ if(b.state==='gone'||b.def.walkable) continue; for(let j=0;j<b.h;j++)for(let i=0;i<b.w;i++){const k=(b.y+j)*N+b.x+i; foot[k]=1; w.block[k]=0;} }
  const free=t.flood(null); w.block.set(saved);
  let sealed=0; for(let i=0;i<N*N;i++){ if(free.vis[i]&&!now.vis[i]&&!foot[i]) sealed++; }
  const unreachable=sealed;
  return {pop:t.npcs.length,buildings:t.buildings.filter(b=>b.state==='done').length,unreachable,reach:now.count};
}
const days=+process.argv[2]||40;
for(const seed of [5,12,31,7]){ const a=run(seed,days,false), b=run(seed,days,true);
  console.log('seed',seed,'| off: unreachable',a.unreachable,'pop',a.pop,'| on: unreachable',b.unreachable,'pop',b.pop,'bld',b.buildings); }
