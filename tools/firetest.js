// node tools/firetest.js [seed]: grow a town, then force storms with lightning and report fire outcomes
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),town=new TF.Town(+process.argv[2]||5,clock);town.init();
for(let s=0;s<20*240/0.05;s++)town.update(0.05);
const before=town.buildings.filter(b=>b.state==='done').length;
console.log('before: pop',town.npcs.length,'buildings',before);
for(let i=0;i<6;i++){town.strike(true);for(let s=0;s<60/0.05;s++)town.update(0.05);}
town.forceWeather='storm';
for(let s=0;s<2*240/0.05;s++)town.update(0.05);
town.forceWeather=null;
for(let s=0;s<3*240/0.05;s++)town.update(0.05);
const st={};for(const b of town.buildings)st[b.state]=(st[b.state]||0)+1;
console.log('states',JSON.stringify(st),'fires',town.fires.length,'pop',town.npcs.length,'stuck',town.stats.stuck);
console.log(town.logs.slice(-14).map(l=>l.msg).join('\n'));
