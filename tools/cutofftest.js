// synthetic check of the "don't seal off a passage" rule: a walled pocket with a 2-wide gap
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,t=new TF.Town(5,new TF.Clock());t.init();const w=t.world,N=w.n;
// clear a region far from the town of anything, then build a ring of hill tiles with a 2-wide opening on the east
const X0=44,Y0=14,S=9; for(let y=Y0-2;y<Y0+S+2;y++)for(let x=X0-2;x<X0+S+2;x++){const i=y*N+x; if(w.inb(x,y)){w.terrain[i]=0;w.tree[i]=0;w.rock[i]=0;w.bush[i]=0;w.hgt[i]=0;w.occ[i]=-1;w.block[i]=0;}}
// connect the area to the town with an open corridor so it is reachable from the shed
for(let x=t.shed.doorX;x<=X0+S;x++){const i=(Y0+4)*N+x; w.terrain[i]=0;w.tree[i]=0;w.rock[i]=0;w.hgt[i]=0;w.block[i]=0;}
for(let y=Math.min(Y0+4,t.shed.doorY);y<=Math.max(Y0+4,t.shed.doorY);y++){const i=y*N+t.shed.doorX; w.terrain[i]=0;w.tree[i]=0;w.rock[i]=0;w.hgt[i]=0;w.block[i]=0;}
for(let y=Y0;y<Y0+S;y++)for(let x=X0;x<X0+S;x++){ const edge=(x===X0||y===Y0||y===Y0+S-1||x===X0+S-1); const gap=(x===X0&&(y===Y0+4||y===Y0+3)); if(edge&&!gap) w.hgt[y*N+x]=1; }
// a pocket interior only reachable via the gap on the west side (x===X0); corridor arrives from the west along row Y0+4
const base=t.flood(null);
const inGap={x:X0,y:Y0+3,w:1,h:2};      // plug the 2-wide gap itself
const inPocket={x:X0+3,y:Y0+3,w:2,h:2}; // a building in the middle of the pocket: leaves the gap open
const outside={x:X0+12,y:Y0+4,w:2,h:2};
console.log('gap reachable from town:',!!base.vis[(Y0+3)*N+X0],'pocket reachable:',!!base.vis[(Y0+4)*N+X0+4]);
console.log('plugging the gap seals the pocket (should be true):',t.cutsOff(inGap,base));
console.log('building inside the pocket (should be false):',t.cutsOff(inPocket,base));
console.log('building out in the open (should be false):',t.cutsOff(outside,base));
