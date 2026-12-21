// node tools/craftest.js [seed] [days]: carpenter (wood -> boards) and arborist (replanting)
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(+process.argv[2]||5,clock);t.init();
const days=+process.argv[3]||35;let sawn=0,planted=0,watered=0;
const os=t.addStock.bind(t);t.addStock=(ty,n,npc,a,icon)=>{if(ty==='boards')sawn+=n;return os(ty,n,npc,a,icon)};
const op=t.world.plantTree.bind(t.world);t.world.plantTree=(i)=>{planted++;return op(i)};
const rows=[];
for(let s=0;s<days*240/0.05;s++){t.update(0.05);if(s%(5*240/0.05)===0&&s)rows.push(`d${clock.day} pop ${t.npcs.length} wood ${t.stock.wood|0} boards ${t.stock.boards|0} trees ${t.world.treeCount}`);}
console.log(rows.join('\n'));
const st={};for(const b of t.buildings)if(b.state==='done'&&['carpenter','arborist','house','tavern','market','townhall','windmill'].includes(b.type))st[b.type]=(st[b.type]||0)+1;
console.log('built',JSON.stringify(st),'| boards sawn',sawn,'| saplings planted',planted,'| stuck',t.stats.stuck);
