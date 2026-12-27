import assert from 'node:assert/strict';
import { ownerSlot } from '../lib/owner.mjs';
import { serve } from '../lib/vault.mjs';
const expected = 'owner@example.invalid';
const mobile = {'oai-authenticated-user-email':'Owner@Example.invalid','oai-authenticated-user-full-name':'Private'};
const desktop = {...mobile,'oai-authenticated-user-id':'desktop-id'};
const resolve = (h)=>ownerSlot(new Headers(h),expected);
const user = resolve(mobile);
assert.ok(user);
assert.deepEqual(user,resolve(desktop));
assert.equal(ownerSlot(new Headers(mobile),undefined),null);
for(const headers of [{},{'oai-authenticated-user-email':'guest@example.invalid'},{email:expected},{'x-user-email':expected}]) {
 assert.equal(resolve(headers),null);
 for (const path of ['bank','save','figure?n=1']){
   const res=await serve(new Request('https://site.example/api/'+path),{},resolve(headers),()=>{throw Error()});
   assert.equal(res.status,401);
 }
}
for(const h of [mobile,desktop]){
 const response=await serve(new Request('https://site.example/api/bank'),{},resolve(h),()=> '[[],[]]');
 assert.equal(response.status,200); assert.equal(await response.text(),'[[],[]]');
}
import {DatabaseSync} from 'node:sqlite';
const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE saves(owner TEXT PRIMARY KEY, revision INTEGER, object_key TEXT, updated INTEGER)');
const objects=new Map();
const env={DB:{prepare(sql){return {bind(...args){const s=db.prepare(sql);return {first:()=>s.get(...args),run:()=>({meta:s.run(...args)})}}}}},
 BUCKET:{put:async(k,v)=>objects.set(k,v),get:async k=>({json:()=>JSON.parse(objects.get(k))}),delete:async k=>objects.delete(k)}};
const player=id=>resolve({'oai-authenticated-user-id':id,'oai-authenticated-user-email':'guest@example.invalid'});
const a=player('A'), b=player('B');
const save=(u,body)=>serve(new Request('https://site.example/api/save',body?{method:'POST',headers:{'x-game':'v1'},body:JSON.stringify(body)}:{}),env,u);
for(const [level,u] of [user,a,b].entries()){
 assert.equal((await (await save(u)).json()).state,null);
 const state={version:1,profile:{},marks:{},records:{},events:{},level};
 const payload={owner:u.userId,state,revision:0};
 assert.equal((await save(u,payload)).status,200);
 assert.equal((await save(u,payload)).status,409);
 assert.equal((await save(u===a?b:a,payload)).status,403);
}
for(const [level,u] of [resolve(desktop),player('A'),player('B')].entries()){
 assert.equal((await (await save(u)).json()).state.level,level);
 assert.equal((await serve(new Request('https://site.example/api/bank'),env,u,()=> '[]')).status,200);
}
console.log('PASS: legacy owner, two players, cross-device reads, rejected anonymous access, mismatched writes and stale saves');
for(const n of [95,123,138]) for(const method of ['GET','POST']){
 const req=new Request('https://site.example/api/figure?n='+n,{method,headers:{'x-game':'v1'}});
 assert.equal((await serve(req,{},a)).status,403);
}
