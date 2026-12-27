// 神道榜：名片欄位清洗、上榜開關、上線狀態（隱藏時顯示離線、逾時離線）、排序、不外流帳號 ID；境界層次顯示
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {boardApi, FRESH} from '../lib/board.mjs';
function d1() {
  const db = new DatabaseSync(':memory:');
  const wrap = (sql, args = []) => ({bind: (...a) => wrap(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({results: db.prepare(sql).all(...args)}), run: async () => ({meta: {changes: db.prepare(sql).run(...args).changes}}), exec: () => db.prepare(sql).run(...args)});
  return {prepare: (sql) => wrap(sql), batch: async (l) => l.map((x) => x.exec())};
}
const env = {DB: d1()};
let clock = Date.UTC(2026, 11, 28, 4);
const call = (u, body) => boardApi(new Request('https://site.example/api/board', {method: body ? 'POST' : 'GET', headers: {'x-game': 'v1', 'content-type': 'application/json'}, body: body && JSON.stringify(body)}), env, u && {userId: u}, clock);
const get = async (u) => (await call(u)).json();
assert.equal((await call(null)).status, 401);
const card = (name, level, xp, extra = {}) => ({action: 'card', card: {name, title: '鍛體弟子', level, xp, stage: '煉氣第三層', root: '癲癇', sign: '<script>x</script>簽名', avatar: {dir: 'avatar/cute-f', robe: 'r1', hair: 'h1', pet: '../evil', gear: ''}}, ...extra});
assert.equal((await call('a', {action: 'card', card: {name: ''}})).status, 400);
assert.equal((await call('a', card('白鶴', 1, 120))).status, 200);
assert.equal((await call('b', card('青雲子', 4, 2000))).status, 200);
assert.equal((await call('c', card('隱士', 6, 9000, {listed: false}))).status, 200);
assert.equal((await call('d', card('小蓮', 2, 400, {showStatus: false}))).status, 200);
let g = await get('a');
assert.deepEqual(g.cards.map((c) => c.name), ['青雲子', '小蓮', '白鶴']);   // 依境界排序；不上榜的不顯示
assert.equal(g.cards.find((c) => c.name === '白鶴').mine, true);
assert.equal('owner' in g.cards[0], false);
const a = g.cards.find((c) => c.name === '白鶴');
assert.equal(a.sign, 'scriptx/script簽名'); assert.equal(a.avatar.pet, ''); assert.equal(a.avatar.dir, 'avatar/cute-f');
assert.ok(g.cards.every((c) => c.status === 'offline'));
// 心跳
assert.equal((await call('b', {action: 'beat', status: 'hack'})).status, 400);
await call('b', {action: 'beat', status: 'ret'}); await call('d', {action: 'beat', status: 'quiz'});
g = await get('a');
assert.equal(g.cards.find((c) => c.name === '青雲子').status, 'ret');
assert.equal(g.cards.find((c) => c.name === '小蓮').status, 'offline');   // 關閉狀態顯示 → 離線中
clock += FRESH + 1;
assert.equal((await get('a')).cards.find((c) => c.name === '青雲子').status, 'offline');
assert.deepEqual((await get('c')).me, {listed: false, showStatus: true});
// 境界層次
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync('public/core.js', 'utf8') + ';globalThis.Core=Core', ctx);
const C = ctx.Core, st = (level, x) => { const s = C.fresh(); s.level = level; return C.stage(s, x).label; };
assert.equal(st(1, 80), '煉氣第一層'); assert.equal(st(1, 101), '煉氣第一層'); assert.equal(st(1, 102), '煉氣第二層'); assert.equal(st(1, 299), '煉氣第十層'); assert.equal(st(1, 452), '煉氣圓滿');
assert.equal(st(2, 300), '築基第一層'); assert.equal(st(3, 800), '金丹前期'); assert.equal(st(3, 1500), '金丹後期'); assert.equal(st(4, 3600), '元嬰圓滿'); assert.equal(st(8, 99999), '飛升');
console.log('Board cards, listing, presence, sorting, sanitising and realm stages passed');
