// 全服異獸入侵：站主開遊戲排定（2–26 小時、夜間順延）、站主答對延後（2–5 分鐘、48 小時上限）、任何請求觸發派發、
// 只推給開啟且沒開大陣的玩家、開啟前的入侵不追溯、tick 鎖與搶占、與 core.js 時限一致、事件 ID 冪等
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {tick, invasionApi, tickApi, plan, delay, dayTime, MINUTES, TZ, BASE, PER, CAP} from '../lib/invasion.mjs';

const ctx = {console}; vm.createContext(ctx); vm.runInContext(fs.readFileSync('public/core.js', 'utf8') + ';globalThis.Core=Core', ctx);
assert.equal(ctx.Core.INVADE.minutes, MINUTES);
function d1() {
  const db = new DatabaseSync(':memory:');
  const wrap = (sql, args = []) => ({bind: (...a) => wrap(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({results: db.prepare(sql).all(...args)}), run: async () => ({meta: {changes: db.prepare(sql).run(...args).changes}}), exec: () => db.prepare(sql).run(...args)});
  return {prepare: (sql) => wrap(sql), batch: async (list) => list.map((x) => x.exec())};
}
const hour = (t) => new Date(t + TZ).getUTCHours();

// 夜間保護
for (let i = 0; i < 300; i++) { const t = dayTime(Date.UTC(2026, 11, 28) + i * 17 * 60e3); assert.ok(hour(t) >= 8 && hour(t) < 23, new Date(t + TZ).toISOString()); }
assert.equal(dayTime(Date.UTC(2026, 11, 28, 15, 30), () => 0), Date.UTC(2026, 11, 29, 0));   // 臺灣 23:30 → 隔天 08:00
assert.equal(dayTime(Date.UTC(2026, 11, 28, 4), () => 0), Date.UTC(2026, 11, 28, 4));        // 臺灣 12:00 不動

const jwk = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign'])).privateKey);
const env = {DB: d1(), VAPID_JWK: JSON.stringify(jwk), INV_TICK_KEY: 'k'.repeat(32), GAME_OWNER_EMAIL: 'boss@x.com'};
let clock = Date.UTC(2026, 11, 28, 1);                  // 臺灣 09:00
const U = {boss: {userId: 'boss', email: 'Boss@x.com'}, a: {userId: 'a', email: 'a@x.com'}, b: {userId: 'b', email: 'b@x.com'}, c: {userId: 'c', email: 'c@x.com'}};
const call = (u, method, body, headers = {}) => invasionApi(new Request('https://site.example/api/invasion', {method, headers: {'x-game': 'v1', 'content-type': 'application/json', ...headers}, body: body && JSON.stringify(body)}), env, U[u] || null, null, clock);
const j = async (p) => (await p).json();
const meta = async (k) => (await env.DB.prepare('SELECT v FROM inv_meta WHERE k=?').bind(k).first())?.v ?? null;
assert.equal((await call(null, 'GET')).status, 401);
assert.equal((await call('a', 'GET', null, {'sec-fetch-site': 'cross-site'})).status, 403);

// 一般玩家開遊戲不排定；站主開遊戲才排，2–26 小時後、不在夜間
await j(call('a', 'GET'));
assert.equal(await meta('next'), null);
const g0 = await j(call('boss', 'GET'));
const next0 = await meta('next');
assert.equal(g0.next, next0);
assert.ok(next0 >= clock + BASE[0] * 3600e3 && next0 <= clock + BASE[1] * 3600e3 + 10 * 3600e3);
assert.ok(hour(next0) >= 8 && hour(next0) < 23);
assert.equal('next' in await j(call('a', 'GET')), false);          // 只有站主看得到時間
await j(call('boss', 'GET')); assert.equal(await meta('next'), next0);   // 已排定就不重排
// 答對延後：只有站主有效；每題 2–5 分鐘
await call('a', 'POST', {action: 'answered', n: 10}); assert.equal(await meta('next'), next0);
await call('boss', 'POST', {action: 'answered', n: 10});
const next1 = await meta('next');
assert.ok(next1 - next0 >= 10 * PER[0] * 60e3 - 1 || hour(next1) === 8, 'delayed');
assert.equal((await j(call('boss', 'POST', {action: 'answered', n: 0}))).next, undefined);
// 上限：延到排定當下 48 小時後為止
for (let i = 0; i < 20; i++) await call('boss', 'POST', {action: 'answered', n: 200});
assert.ok(await meta('next') <= (await meta('anchor')) + CAP + 3600e3);

// 玩家開啟：A、B 開啟（B 兩台、一台失效），C 開啟後開宗門大陣；站主沒開
for (const [u, ep] of [['a', 'https://fcm.googleapis.com/fcm/send/a1'], ['b', 'https://fcm.googleapis.com/fcm/send/b1'], ['b', 'https://fcm.googleapis.com/fcm/send/gone'], ['c', 'https://web.push.apple.com/c1']]) assert.equal((await call(u, 'POST', {action: 'on', endpoint: ep})).status, 200);
await call('c', 'POST', {action: 'shield', until: clock + 30 * 864e5});
assert.equal((await call('c', 'POST', {action: 'shield', until: clock + 30 * 864e5})).status, 400);   // 超過 9 天
await call('c', 'POST', {action: 'shield', until: clock + 4 * 864e5});
// 還沒到：不派
const sent = [], post = async (url) => { sent.push(url.href); return {status: url.href.endsWith('gone') ? 410 : 201}; };
assert.equal((await tick(env, clock + 60e3, post)).sent, 0);
// 時間到（假設沒人在線，排程恢復時已逾期）：照樣派發，時限從觸發時算
const overdue = await meta("next");
for (const night of [clock + 62 * 3600e3, clock + 71 * 3600e3 - 1]) {
  assert.ok(night > overdue);
  assert.equal((await tick(env, night, post)).quiet, true);
  assert.equal(await meta("next"), overdue);
  assert.equal(sent.length, 0);
}
const at = clock + 71 * 3600e3;  // 臺灣 08:00 可補派
const r = await tick(env, at, post);
assert.equal(r.sent, 1);
assert.deepEqual(sent.sort(), ['https://fcm.googleapis.com/fcm/send/a1', 'https://fcm.googleapis.com/fcm/send/b1', 'https://fcm.googleapis.com/fcm/send/gone']);  // C 有大陣不推
assert.equal(await meta('next'), null);                               // 派完清空，等站主下次開遊戲再排
assert.equal((await tick(env, at + 10e3, post)).skipped, true);        // 同一分鐘的鎖
assert.equal((await tick(env, at + 61e3, post)).sent, 0);              // 不會重派
clock = at + 60e3;
const ga = await j(call('a', 'GET')), gc = await j(call('c', 'GET')), gb = await j(call('b', 'GET'));
assert.ok(ga.latest && ga.latest.id === r.id && ga.latest.deadline - ga.latest.at === MINUTES * 60e3);
assert.equal(gb.devices, 1);                                            // 410 已刪
assert.equal(gc.latest, null);                                          // 大陣期間的入侵不算
// 之後才開啟的人不追溯
await call('boss', 'POST', {action: 'on', endpoint: 'https://fcm.googleapis.com/fcm/send/boss'});
assert.equal((await j(call('boss', 'GET'))).latest, null);
// 派完後站主再開遊戲 → 重新排定
assert.ok(await meta('next') > clock);
// 關閉：不再收到；沒開尬廣就刪裝置
await call('a', 'POST', {action: 'off'});
const ga2 = await j(call('a', 'GET'));
assert.deepEqual([ga2.enabled, ga2.devices, ga2.latest], [false, 0, null]);
// tick 端點
const tq = (k) => tickApi(new Request('https://site.example/api/invasion-tick', {method: 'POST', headers: {'x-tick-key': k}}), env);
assert.equal((await tq('nope')).status, 403);
assert.equal((await tq('k'.repeat(32))).status, 200);

// 遊戲端：同一事件 ID 只套用一次；多裝置挑到同樣的題
const C = ctx.Core, bank = Array.from({length: 40}, (_, i) => ({id: 'q' + i, c: i % 2 ? 'epi' : 'move', a: 0, d: 1}));
C.useBank(new Map(bank.map((q) => [q.id, q])));
const s = C.fresh(); C.apply.join(s, {sect: 'xuanji', date: '2026-12-27'});
const pick = C.invasionPick(bank, s, ga.latest.id);
assert.equal(pick.join(), C.invasionPick(bank.slice().reverse(), s, ga.latest.id).join());
assert.equal(C.apply.invade(s, {id: ga.latest.id, at: ga.latest.at, qids: pick}), true);
s.invasion.status = 'won';
assert.equal(C.apply.invade(s, {id: ga.latest.id, at: ga.latest.at, qids: pick}), false);
// plan／delay 單元
{ const e2 = {DB: d1()}; const {schema} = await import('../lib/invasion.mjs'); await schema(e2.DB);
  assert.equal(await plan(e2.DB, Date.UTC(2026, 11, 28, 1), () => 0), true);
  assert.equal(await meta.call(null, 'next') !== undefined, true);
  assert.equal(await plan(e2.DB, Date.UTC(2026, 11, 28, 1), () => 0), false);
  const n0 = (await e2.DB.prepare('SELECT v FROM inv_meta WHERE k=?').bind('next').first()).v;
  assert.equal(n0, Date.UTC(2026, 11, 28, 3));                          // 09:00 + 2 小時 = 11:00
  assert.equal(await delay(e2.DB, 3, () => 0), n0 + 3 * PER[0] * 60e3);
  assert.equal(await delay(e2.DB, 1, () => 1), n0 + 3 * PER[0] * 60e3 + PER[1] * 60e3); }
console.log('Global invasion: owner plan, owner-answer delay with cap and night guard, any-request dispatch, shield, no backdating, idempotency passed');
