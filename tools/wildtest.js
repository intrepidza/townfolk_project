// node tools/wildtest.js [seed] [days]: wildlife, hunting, combat, boatyard + fishing boats
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF,clock=new TF.Clock(),t=new TF.Town(+process.argv[2]||5,clock);t.init();
const days=+process.argv[3]||40;let meat=0,trips=0,launched=0,maxHurt=0,flee=0,fight=0;
const orig=t.addStock.bind(t);t.addStock=(ty,n,npc,a,icon)=>{if(icon==='meat')meat++;return orig(ty,n,npc,a,icon)};
const ol=t.launchBoat.bind(t);t.launchBoat=(y)=>{launched++;return ol(y)};
const ob=t.boardBoat.bind(t);t.boardBoat=(fb,n)=>{trips++;return ob(fb,n)};
for(let s=0;s<days*240/0.05;s++){t.update(0.05);if(s%20===0){for(const n of t.npcs){if(n.threat){if(n.role==='hunter')fight++;else flee++;}maxHurt=Math.max(maxHurt,5-n.hp);}}}
const cnt={};for(const a of t.animals)cnt[a.kind]=(cnt[a.kind]||0)+1;
const st={};for(const b of t.buildings)if(['hunter','boatyard','fishery'].includes(b.type))st[b.type]=(st[b.type]||0)+1;
console.log('pop',t.npcs.length,'animals',JSON.stringify(cnt),'carcasses',t.carcasses.length,'stuck',t.stats.stuck);
console.log('buildings',JSON.stringify(st),'fishBoats',t.fishBoats.length,'launched',launched,'boat trips',trips,'meat drops',meat);
console.log('threat samples: fleeing',flee,'fighting',fight,'max hp lost',maxHurt,'deaths',JSON.stringify(Object.fromEntries(Object.entries(t.stats).filter(([k])=>k.startsWith('deaths')))));
console.log(t.logs.filter(l=>/boar|lion|killed|boat/i.test(l.msg)).slice(-8).map(l=>l.msg).join('\n'));
