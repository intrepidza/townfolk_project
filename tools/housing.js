const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(+process.argv[2]||5,clock);t.init();
for(let s=0;s<40*240/0.05;s++){t.update(0.05);
 if(s%(5*240/0.05)===0&&s>0){const homes=t.buildings.filter(b=>b.def.beds&&b.state==='done');const huts=homes.filter(b=>b.type==='hut'),hs=homes.filter(b=>b.type==='house');
  const beds=homes.reduce((a,b)=>a+b.def.beds,0),res=homes.reduce((a,b)=>a+b.residents.length,0),homeless=t.npcs.filter(n=>n.home===null).length,building=t.buildings.filter(b=>b.def.beds&&b.state==='site').length;
  console.log('day',clock.day,'pop',t.npcs.length,'| huts',huts.length,'houses',hs.length,'building',building,'| beds',beds,'occupied',res,'empty',beds-res,'homeless',homeless);}}
const hs=t.buildings.filter(b=>b.type==='house'&&b.state==='done');
console.log('residents per big house:',hs.map(b=>b.residents.length).join(','),'| capacity',TF.BDEF.house.beds,'per house,',TF.BDEF.hut.beds,'per hut');
