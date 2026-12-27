import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {serve} from '../lib/vault.mjs';
const read=p=>fs.readFileSync(p,'utf8');
const board=read('bank/board.json'),extra=read('bank/extra.json'),y115=read('bank/y115.json');
const seed=()=> '['+board+','+extra+','+y115+']';
const bank=JSON.parse(seed()).flat(), q=bank[0];
const db=new DatabaseSync(':memory:');
db.exec(read('drizzle/0000_messy_kulan_gath.sql'));
const objects=new Map();
const env={
  DB:{prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {first:async()=>stmt.get(...args),run:async()=>({meta:stmt.run(...args)})}}}}},
  BUCKET:{put:async(k,v)=>objects.set(k,v),get:async k=>objects.has(k)?{body:objects.get(k),json:()=>JSON.parse(objects.get(k))}:null,delete:async k=>objects.delete(k)}
};
const me={userId:'player1',displayName:'Alice'};
const api=(path,opts,user=me)=>serve(new Request('https://game.test/api/'+path,opts),env,user,seed);
for(const path of ['bank','figure?n=0','save'])assert.equal((await api(path,{},null)).status,401);
assert.equal((await api('bank',{method:'POST'})).status,403);
assert.equal((await api('figure?n=189')).status,400);
assert.equal((await api('save',{method:'POST',headers:{'x-game':'v1'},body:JSON.stringify({owner:'other'})})).status,403);
for(let i=0;i<2;i++){
 const out=await api('bank');
 assert.equal(out.headers.get('cache-control'),'private, no-store');
 assert.equal(await out.text(),seed());
}
assert.equal(bank.length,1433);
assert.equal(new Set(bank.map(q=>q.id)).size,1433);
const refs=new Set(bank.flatMap(q=>q.f||[]));
assert.equal(refs.size,189);
for(const q of bank)assert.ok(Number.isInteger(q.a)&&q.a>=0&&q.a<q.o.length);
for(let i=0;i<189;i++)assert.ok(refs.has('p/'+i+'.jpg')&&fs.existsSync('public/plates/'+i+'.bin'));
if(process.argv[2]){
 env.PLATE_KEY=fs.readFileSync(0,'utf8').trim();
 for(let i=0;i<189;i++){
  const path='figure?n='+i;
  if([95,123,138].includes(i)){assert.equal((await api(path)).status,403);continue;}   // 含病人資料，遮蔽前封鎖（V16）
  assert.equal((await api(path)).status,204);
  const sealed=fs.readFileSync('public/plates/'+i+'.bin');
  const original=fs.readFileSync(process.argv[2]+'/'+i+'.jpg');
  const r=await api(path,{method:'POST',headers:{'x-game':'v1'},body:sealed});
  assert.equal(r.status,200);
  assert.ok(original.equals(Buffer.from(await r.arrayBuffer())));
  assert.ok(original.equals(Buffer.from(await (await api(path)).arrayBuffer())));
  assert.equal((await api(path,{},null)).status,401);
 }
 console.log('186 original JPEGs verified (3 withheld) on insert and read, anonymous access rejected');
}
const core=vm.runInNewContext(read('public/core.js')+';Core',{crypto});
const state=core.fresh();
assert.equal(core.answer(state,q,q.a,new Date(2026,1,1,12)).delta,15);
assert.equal(core.answer(state,q,q.a,new Date(2026,1,1,13)).delta,1);
assert.equal(core.answer(state,q,q.a,new Date(2026,1,2,12)).delta,7);
assert.equal(core.answer(state,q,-1).delta,-5);
assert.equal(core.filter(bank,state,{cats:[],sources:['board'],range:'all',y:'114',t:'AII'}).length,40);
assert.equal(core.xp(core.merge(state,state)),core.xp(state));
console.log('Original data, reward and filter rules passed');
function client(){
 const context=vm.createContext({icon:()=>"",Core:core,crypto,structuredClone,AbortSignal,console,setInterval:()=>{},setTimeout:()=>{},clearTimeout:()=>{},
  window:{addEventListener(){},scrollTo(){}},document:{querySelector:()=>({dataset:{}}),documentElement:{dataset:{}},querySelectorAll:()=>[],addEventListener(){},body:{dataset:{}}},
  localStorage:{getItem(){},setItem(){},removeItem(){}},
  fetch:(url,opt)=>api(url.slice(5),opt)
 });
 vm.runInContext(read('public/app.js').replace(/init\(\);\s*$/,''),context);
 return (str)=>vm.runInContext(str,context);
}
const a=client(),b=client();
await Promise.all([a('init()'),b('init()')]);
for(const t of [a,b])assert.equal(t('ready'),true);
function answer(t,idx){
 t(`session={items:bank.slice(0,4),i:${idx},result:null};
 {const target=bank[session.i];session.result={...Core.answer(s,target,target.a),choice:target.a};save('answer',{qid:target.id,choice:target.a})}`);
}
async function flush(t){
 for(let i=0;i<100&&t('busy');i++)await new Promise(done=>setImmediate(done));
 assert.equal(t('busy'),false);
 assert.equal(t('queue.length'),0);
}
answer(a,0);answer(b,1);
await Promise.all([flush(a),flush(b)]);
await a('sync(true)');
assert.equal(a('Object.keys(s.events).length'),2);
assert.equal(a('Object.keys(s.records).length'),2);
const c=client();await c('init()');
assert.equal(c('session.result.correct'),true);
assert.equal(c('session.items.length'),4);
assert.equal(c('Core.xp(s)'),a('Core.xp(s)'));
answer(a,2);answer(c,2);
await Promise.all([flush(a),flush(c)]);
const latest=await (await api('save')).json();
assert.equal(latest.state.records[bank[2].id].right,2);
assert.equal(latest.revision,4);
assert.equal(Object.keys(latest.state.events).length,4);
assert.equal((await (await api('save',{}, {userId:'player2'})).json()).state,null);
console.log('Two concurrent clients, same-question collision, restore and account isolation passed');
