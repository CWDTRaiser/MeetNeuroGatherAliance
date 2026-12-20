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
for(const headers of [{},{'oai-authenticated-user-id':'desktop-id'},{'oai-authenticated-user-email':'guest@example.invalid'},{email:expected},{'x-user-email':expected}]) {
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
console.log('PASS: Android without ID and desktop with ID resolve to one owner. Anonymous and other accounts rejected.');
