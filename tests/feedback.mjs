// 回報清單：只有站主可用；新增、修改、勾選、複製標記、刪除；欄位檢查與上限
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {feedbackApi, MAX_ITEMS} from '../lib/feedback.mjs';
const db = new DatabaseSync(':memory:');
const wrap = (sql, args = []) => ({bind: (...a) => wrap(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({results: db.prepare(sql).all(...args)}), run: async () => ({meta: {changes: db.prepare(sql).run(...args).changes}}), exec: () => db.prepare(sql).run(...args)});
const env = {DB: {prepare: (q) => wrap(q), batch: async (l) => l.map((x) => x.exec())}, GAME_OWNER_EMAIL: 'owner@example.com'};
let clock = Date.UTC(2026, 11, 31);
const owner = {userId: 'a', email: 'Owner@example.com'};
const call = (body, user = owner, headers = {}) => feedbackApi(new Request('https://site.example/api/feedback', {method: body ? 'POST' : 'GET', headers: {'x-game': 'v1', ...headers}, body: body && JSON.stringify(body)}), env, user, clock++);
const items = async (p) => { const r = await p; assert.equal(r.status, 200); return (await r.json()).items; };
const add = {action: 'save', kind: 'fix', place: '傳音', text: ' 第一行\r\n<b>第二行</b>\u0007 '};

assert.equal((await call(null, null)).status, 401);
for (const user of [{userId: 'b', email: 'b@x.com'}, {userId: 'c', email: ''}]) for (const body of [null, add]) assert.equal((await call(body, user)).status, 403);
assert.equal((await feedbackApi(new Request('https://site.example/api/feedback', {headers: {'x-game': 'v1'}}), {DB: env.DB}, {userId: 'c', email: ''})).status, 403);   // 沒設定站主時不開放
assert.equal((await call(add, owner, {'sec-fetch-site': 'cross-site'})).status, 403);
assert.deepEqual(await items(call()), []);
for (const bad of [{kind: 'x'}, {place: ''}, {text: ' \n '}]) assert.equal((await call({...add, ...bad})).status, 400);
assert.equal((await call({action: 'nope'})).status, 400);

let l = await items(call(add));
assert.equal(l[0].text, '第一行\n<b>第二行</b>'); assert.deepEqual([l[0].pick, l[0].copied], [false, null]);
l = await items(call({...add, kind: 'new', text: '長'.repeat(600)}));
assert.equal(l.length, 2); assert.equal(l[1].text.length, 500);
const [x, y] = l;
l = await items(call({action: 'pick', id: x.id, on: true})); assert.deepEqual(l.map((i) => i.pick), [true, false]);
l = await items(call({action: 'copied', ids: [x.id]})); assert.equal(l[0].pick, false); assert.ok(l[0].copied); assert.equal(l[1].copied, null);
l = await items(call({...add, id: x.id, text: '改過'})); assert.deepEqual([l[0].text, l[0].copied, l.length], ['改過', null, 2]);
assert.equal((await call({...add, id: 'fb-none'})).status, 404);
assert.equal((await call({action: 'copied', ids: []})).status, 400);
l = await items(call({action: 'delete', id: x.id})); assert.deepEqual(l.map((i) => i.id), [y.id]);
for (let i = 1; i < MAX_ITEMS; i++) assert.equal((await call(add)).status, 200);
assert.equal((await call(add)).status, 409);
console.log('Feedback list: owner only, edit, pick, copied mark, delete and limits passed');
