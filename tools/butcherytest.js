// node tools/butcherytest.js [seed] [days]: hunters -> butchery -> butcher -> food
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..','js');
const ctx=vm.createContext({console,Math,Date,Uint8Array,Int16Array,Float32Array,Int32Array,Uint32Array,Set,Map,Object,Array,Infinity});ctx.globalThis=ctx;
for(const f of ['config','rng','clock','buildings','world','path','npc','animals','town'])vm.runInContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),ctx);
const TF=ctx.TF;if(process.argv[4]==='off')TF.CFG.BUTCHERY=false;const clock=new TF.Clock(),t=new TF.Town(+process.argv[2]||5,clock);t.init();
const days=+process.argv[3]||50;let raw=0,cleaves=0,cleaved=0,field=0,built=null;
const os=t.addStock.bind(t);t.addStock=(ty,n,npc,a,icon)=>{if(icon==='meat'&&ty==='food'){if(npc&&npc.role==='butcher'){cleaves++;cleaved+=n}else field+=n}return os(ty,n,npc,a,icon)};
const ow=ctx.TF.NPC.prototype.goDeposit;ctx.TF.NPC.prototype.goDeposit=function(){if(this.carry&&this.carry.raw)raw++;return ow.call(this)};
for(let s=0;s<days*240/0.05;s++){t.update(0.05);if(!built){const b=t.buildings.find(q=>q.type==='butchery'&&q.state==='done');if(b){built=Math.round(s*0.05/240);}}}
const bt=t.buildings.find(b=>b.type==='butchery');
console.log('pop',t.npcs.length,'stuck',t.stats.stuck,'butchery',bt?bt.state:'none','built day',built,'hung left',bt?(bt.hung||0):0);
console.log('raw carcasses delivered',raw,'butcher batches',cleaves,'meat from butcher',cleaved.toFixed(1),'field-dressed meat',field.toFixed(1));
const roles={};for(const n of t.npcs)roles[n.role]=(roles[n.role]||0)+1;console.log('roles',JSON.stringify(roles));
// save/load round trip keeps the hung carcasses
const d=JSON.parse(JSON.stringify(t.serialize()));const t2=ctx.TF.Town.fromSave(d,new TF.Clock());const b2=t2.buildings.find(b=>b.type==='butchery');console.log('reload hung',b2?(b2.hung||0):'-','(was',bt?(bt.hung||0):'-',')');
