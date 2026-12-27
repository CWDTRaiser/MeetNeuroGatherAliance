// 異獸入侵伺服器派發：排程時間窗、搶占不重複、失效訂閱清除、API 權限、與 core.js 時限一致
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {nextTime, tick, invasionApi, tickApi, MINUTES, TZ, WINDOW, GAP} from '../lib/invasion.mjs';

// core.js 的時限要和伺服器一致
const ctx = {console}; vm.createContext(ctx); vm.runInContext(fs.readFileSync('public/core.js', 'utf8') + ';globalThis.Core=Core', ctx);
assert.equal(ctx.Core.INVADE.minutes, MINUTES);

// D1 替身（node:sqlite）
function d1() {
  const db = new DatabaseSync(':memory:');
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({results: db.prepare(sql).all(...args)}),
    run: async () => ({meta: {changes: db.prepare(sql).run(...args).changes}}),
    exec: () => db.prepare(sql).run(...args)
  });
  return {prepare: (sql) => wrap(sql), batch: async (list) => list.map((x) => x.exec())};
}
const local = (t) => new Date(t + TZ);
const hour = (t) => local(t).getUTCHours() + local(t).getUTCMinutes() / 60;

// 排程只落在 09–22 時、至少隔 GAP、每段一次
for (const freq of [1, 2, 3]) for (let i = 0; i < 400; i++) {
  const now = Date.UTC(2026, 11, 27) + i * 3.7e6, t = nextTime(now, freq);
  assert.ok(t >= now + GAP, 'gap');
  assert.ok(hour(t) >= WINDOW[0] && hour(t) <= WINDOW[1], 'window ' + local(t).toISOString());
  assert.ok(t - now < 2 * 864e5, 'not too far');
}
assert.equal(nextTime(Date.UTC(2026, 11, 27, 0), 1, () => 0), Date.UTC(2026, 11, 27, 2)); // 臺灣 08:00 → 最早 10:00（隔 2 小時）

// API 與派發
const jwk = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign'])).privateKey);
const env = {DB: d1(), VAPID_JWK: JSON.stringify(jwk), INV_TICK_KEY: 'k'.repeat(32)};
let clock = Date.UTC(2026, 11, 27, 1);
const user = {userId: 'owner-1'}, call = (method, body, u = user, headers = {}) =>
  invasionApi(new Request('https://site.example/api/invasion', {method, headers: {'x-game': 'v1', 'content-type': 'application/json', ...headers}, body: body && JSON.stringify(body)}), env, u, null, clock);
assert.equal((await call('GET', null, null)).status, 401);
assert.equal((await call('GET', null, user, {'x-game': ''})).status, 403);
assert.equal((await call('GET', null, user, {'sec-fetch-site': 'cross-site'})).status, 403);
assert.equal((await call('POST', {action: 'on', endpoint: 'https://evil.example/x'})).status, 400);
let g = await (await call('GET')).json();
assert.equal(g.enabled, false); assert.equal(g.latest, null);
const ep1 = 'https://fcm.googleapis.com/fcm/send/dev1', ep2 = 'https://web.push.apple.com/dev2';
assert.equal((await call('POST', {action: 'on', endpoint: ep1, freq: 2})).status, 200);
assert.equal((await call('POST', {action: 'on', endpoint: ep2, freq: 2})).status, 200);
g = await (await call('GET')).json();
assert.deepEqual([g.enabled, g.freq, g.devices], [true, 2, 2]);

// 還沒到時間：不派發
const sent = [], post = async (url) => { sent.push(url.href); return {status: url.href === ep2 ? 410 : 201}; };
let next = (await env.DB.prepare('SELECT next_at FROM inv_pref WHERE owner=?').bind('owner-1').first()).next_at;
assert.equal((await tick(env, next - 120000, post)).sent, 0);
// 到時間：派發一次，兩台都推；410 的裝置被刪除
assert.equal((await tick(env, next + 1000, post)).sent, 1);
clock = next + 2000;
assert.deepEqual(sent.sort(), [ep1, ep2].sort());
g = await (await call('GET')).json();
assert.equal(g.devices, 1);
assert.ok(g.latest && g.latest.id.startsWith('inv-') && g.latest.deadline - g.latest.at === MINUTES * 60e3);
// 同一分鐘內重複 tick 不會再跑；換下一個排程才會再派
assert.equal((await tick(env, next + 5000, post)).skipped, true);
const n2 = (await env.DB.prepare('SELECT next_at FROM inv_pref WHERE owner=?').bind('owner-1').first()).next_at;
assert.ok(n2 > next + GAP - 1);
// 排程延誤超過一半時限就跳過，不送出必然失守的入侵
const c0 = (await env.DB.prepare('SELECT COUNT(*) n FROM inv_event').bind().first()).n;
await tick(env, n2 + MINUTES * 60e3, post);
assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM inv_event').bind().first()).n, c0);
// 宗門大陣：期限內到期的排程不派發，下一次排到大陣結束之後；只延長不縮短；超過 9 天拒絕
const n3 = (await env.DB.prepare('SELECT next_at FROM inv_pref WHERE owner=?').bind('owner-1').first()).next_at;
clock = n3 - 3600e3;
assert.equal((await call('POST', {action: 'shield', until: clock + 10 * 864e5})).status, 400);
assert.equal((await call('POST', {action: 'shield', until: clock + 3 * 864e5})).status, 200);
assert.equal((await call('POST', {action: 'shield', until: clock + 864e5})).status, 200);
g = await (await call('GET')).json();
assert.equal(g.shield_until, clock + 3 * 864e5);
const before = (await env.DB.prepare('SELECT COUNT(*) n FROM inv_event').bind().first()).n;
assert.equal((await tick(env, n3 + 1000, post)).sent, 0);
assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM inv_event').bind().first()).n, before);
assert.ok((await env.DB.prepare('SELECT next_at FROM inv_pref WHERE owner=?').bind('owner-1').first()).next_at >= g.shield_until + GAP);
// 別的帳號看不到
const other = await (await call('GET', null, {userId: 'owner-2'})).json();
assert.equal(other.latest, null);
// 關閉：刪訂閱、停排程
await call('POST', {action: 'off'});
g = await (await call('GET')).json();
assert.deepEqual([g.enabled, g.devices], [false, 0]);
// tick 端點：沒有正確 key 一律 403
const tq = (k) => tickApi(new Request('https://site.example/api/invasion-tick', {method: 'POST', headers: {'x-tick-key': k}}), env);
assert.equal((await tq('nope')).status, 403);
assert.equal((await tq('k'.repeat(31) + 'x')).status, 403);
assert.equal((await tq('k'.repeat(32))).status, 200);

// 遊戲端：同一事件 ID 只套用一次；多裝置挑到同樣的題
const C = ctx.Core, bank = Array.from({length: 40}, (_, i) => ({id: 'q' + i, c: i % 2 ? 'epi' : 'move', a: 0, d: 1}));
C.useBank(new Map(bank.map((q) => [q.id, q])));
const s = C.fresh(); C.apply.join(s, {sect: 'xuanji', date: '2026-12-27'});
const pick = C.invasionPick(bank, s, g.latest.id);
assert.deepEqual(pick, C.invasionPick(bank.slice().reverse(), s, g.latest.id));
assert.ok(pick.every((id) => C.sectInfo(s).cats.includes(bank.find((q) => q.id === id).c)));
assert.equal(C.apply.invade(s, {id: g.latest.id, at: g.latest.at, qids: pick}), true);
s.invasion.status = 'won';
assert.equal(C.apply.invade(s, {id: g.latest.id, at: g.latest.at, qids: pick}), false);
console.log('Invasion schedule, dispatch, claim, cleanup, auth and idempotency passed');

// 每天一次時，即使上午派發也不能重排到同一天。
const morning = Date.UTC(2026, 11, 27, 2);
assert.equal(nextTime(morning,1,()=>0,true),Date.UTC(2026,11,28,1));
assert.equal(nextTime(morning,2,()=>0,true),Date.UTC(2026,11,27,7,30));
