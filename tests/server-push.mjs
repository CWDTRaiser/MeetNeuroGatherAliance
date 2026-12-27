import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {target,send,pushTest} from '../lib/push-test.mjs';
const src=fs.readFileSync('public/app.js','utf8');
assert.equal(atob(src.match(/const VAPID_KEY = "([^"]+)"/)[1]).length,65);
for(const raw of ['http://fcm.googleapis.com/fcm/send/a','https://example.com/test','https://web.push.apple.com.evil.example/a']) assert.equal(target(raw),null);
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const jwk=await crypto.subtle.exportKey('jwk',pair.privateKey);
for(const endpoint of ['https://fcm.googleapis.com/fcm/send/a','https://web.push.apple.com/q']){
 const status=await send(target(endpoint),jwk,async(url,o)=>{
  assert.equal(url.href,endpoint);
  const [header,claims,sig]=o.headers.Authorization.split(',')[0].slice(8).split('.');
  assert.equal(JSON.parse(Buffer.from(claims,'base64url')).aud,url.origin);
  assert.ok(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pair.publicKey,Buffer.from(sig,'base64url'),Buffer.from(header+'.'+claims)));
  return {status:201};
 });
 assert.equal(status,201);
}
assert.equal((await pushTest(new Request('https://example.org'),{},null)).status,401);
let push,notice;
vm.runInNewContext(fs.readFileSync('public/sw.js','utf8'),{fetch:async()=>{throw Error('offline')},Date,Math,self:{addEventListener:(name,fn)=>{if(name==='push')push=fn},registration:{showNotification:(t,o)=>notice={t,o}}}});
let job; push({data:null,waitUntil(p){job=p}}); await job;
assert.match(notice.t,/伺服器推播/);
assert.equal(notice.o.data.url,'/');
console.log('Push signature, endpoint, auth and worker checks passed');
