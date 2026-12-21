// node tools/deathtest.js [seed]: check each cause of death
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
function load(){const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);return ctx.TF;}
function grow(seed,days){const TF=load(),clock=new TF.Clock(),t=new TF.Town(seed,clock);t.init();for(let s=0;s<days*240/0.05;s++)t.update(0.05);return {TF,t,clock};}
const seed=+process.argv[2]||5, step=(t,d,fn)=>{for(let s=0;s<d*240/0.05;s++){if(fn&&s%20===0)fn();t.update(0.05)}};
const D=(t)=>Object.fromEntries(Object.entries(t.stats).filter(([k])=>k.startsWith('deaths')));
let {t}=grow(seed,12); let p=t.npcs.length; step(t,6,()=>{t.stock.food=0}); console.log('famine 6 days: pop',p,'->',t.npcs.length,JSON.stringify(D(t)),t.logs.filter(l=>/starv/.test(l.msg)).slice(-2).map(l=>l.msg).join(' | '));
({t}=grow(seed,14)); p=t.npcs.length; for(let k=0;k<8;k++){t.clock.t+=((2-t.clock.hour+24)%24)*10;step(t,0.15);const ins=t.npcs.filter(n=>n.hidden&&n.inside>=0&&n.insideKind==='sleep').length;t.strike(true);step(t,0.05);}
console.log('fire (strikes on sleeping homes): pop',p,'->',t.npcs.length,JSON.stringify(D(t)),t.logs.filter(l=>/died/.test(l.msg)).slice(-2).map(l=>l.msg).join(' | '));
({t}=grow(seed,12)); const cl=t.clock; cl.t += (19.5*24 - cl.totalHours)*10; p=t.npcs.length; step(t,4,()=>{t.stock.wood=0});
console.log('winter, no firewood: season',cl.season,'pop',p,'->',t.npcs.length,JSON.stringify(D(t)),'unheated',t.unheated,t.logs.filter(l=>/freez|firewood/.test(l.msg)).slice(-3).map(l=>l.msg).join(' | '));
