// 全服異獸入侵：每日 23:59 結算（站主雲端存檔答對數、機率 max(10,80−n)%、隔天 09:00–22:00、不重抽、漏跑補算、讀檔失敗不抽）、任何請求觸發派發、
// 只推給開啟且沒開大陣的玩家、開啟前的入侵不追溯、tick 鎖與搶占、與 core.js 時限一致、事件 ID 冪等
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {wakeApi, tick, invasionApi, tickApi, settle, period, odds, MINUTES, TZ} from '../lib/invasion.mjs';

const ctx = {console}; vm.createContext(ctx); vm.runInContext(fs.readFileSync('public/core.js', 'utf8') + ';globalThis.Core=Core', ctx);
assert.equal(ctx.Core.INVADE.minutes, MINUTES);
function d1() {
  const db = new DatabaseSync(':memory:');
  const wrap = (sql, args = []) => ({bind: (...a) => wrap(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({results: db.prepare(sql).all(...args)}), run: async () => ({meta: {changes: db.prepare(sql).run(...args).changes}}), exec: () => db.prepare(sql).run(...args)});
  return {prepare: (sql) => wrap(sql), batch: async (list) => list.map((x) => x.exec())};
}
const hour = (t) => new Date(t + TZ).getUTCHours();

// 機率與結算期
assert.deepEqual([odds(0), odds(30), odds(70), odds(500)], [80, 50, 10, 10]);
assert.equal(period(Date.UTC(2026, 11, 30, 15, 59)), '2026-12-30');    // 臺灣 23:59 → 當天
assert.equal(period(Date.UTC(2026, 11, 30, 15, 58)), '2026-12-29');    // 23:58 → 前一天（漏跑補算）
assert.equal(period(Date.UTC(2026, 11, 31, 1)), '2026-12-30');         // 隔天 09:00 補算昨天

const jwk = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign'])).privateKey);
const env = {DB: d1(), VAPID_JWK: JSON.stringify(jwk), INV_TICK_KEY: 'k'.repeat(32), GAME_OWNER_EMAIL: 'boss@x.com'};
let clock = Date.UTC(2026, 11, 28, 1);                  // 臺灣 09:00
const U = {boss: {userId: 'boss', email: 'Boss@x.com'}, a: {userId: 'a', email: 'a@x.com'}, b: {userId: 'b', email: 'b@x.com'}, c: {userId: 'c', email: 'c@x.com'}};
const call = (u, method, body, headers = {}) => invasionApi(new Request('https://site.example/api/invasion', {method, headers: {'x-game': 'v1', 'content-type': 'application/json', ...headers}, body: body && JSON.stringify(body)}), env, U[u] || null, null, clock);
const j = async (p) => (await p).json();
const meta = async (k) => (await env.DB.prepare('SELECT v FROM inv_meta WHERE k=?').bind(k).first())?.v ?? null;
assert.equal((await call(null, 'GET')).status, 401);
assert.equal((await call('a', 'GET', null, {'sec-fetch-site': 'cross-site'})).status, 403);

// 站主開遊戲只記帳號、不排定；只有站主看得到時間與結算
await j(call('a', 'GET'));
const g0 = await j(call('boss', 'GET'));
assert.equal(await meta('next'), null);
assert.equal(g0.next, null);
assert.equal('next' in await j(call('a', 'GET')), false);
assert.equal((await env.DB.prepare('SELECT v FROM inv_text WHERE k=?').bind('owner').first()).v, 'boss');
// 結算：從站主雲端存檔數當天答對（R2 模擬）
const save = {events: {}};
for (let i = 0; i < 30; i++) save.events['e' + i] = {qid: 'q' + i, date: '2026-12-27', delta: 10, correct: i < 25};
save.events.x = {qid: 'q', date: '2026-12-26', correct: true};
env.DB.prepare('CREATE TABLE IF NOT EXISTS saves (owner TEXT PRIMARY KEY, revision INTEGER, object_key TEXT, updated INTEGER)').exec();
await env.DB.prepare('INSERT INTO saves VALUES (?,?,?,?)').bind('boss', 3, 'saves/boss.json', 1).run();
env.BUCKET = {get: async (k) => k === 'saves/boss.json' ? {json: async () => save} : null};
const s23 = Date.UTC(2026, 11, 27, 15, 59);                              // 臺灣 12/27 23:59
assert.equal((await tick(env, s23, async () => ({status: 201}))).quiet, true);
let rolls = [0.3, 0.5];                                                 // 30 < 55 → 中；分鐘 = floor(0.5×781)=390 → 15:30
const r1 = await settle(env, s23, () => rolls.shift());
assert.deepEqual([r1.date, r1.n, r1.p, r1.hit], ['2026-12-27', 25, 55, 1]);
assert.equal(r1.at, Date.UTC(2026, 11, 28, 7, 30));                      // 臺灣 12/28 15:30
assert.equal(await meta('next'), r1.at);
const r2 = await settle(env, s23 + 30e3, () => 0);                       // 重試：讀回原結果，不重抽
assert.equal(r2.again, true); assert.equal(r2.at, r1.at);
const g1 = await j(call('boss', 'GET'));
assert.equal(g1.next, r1.at); assert.equal(g1.last.p, 55);
// 時段邊界：最早 09:00、最晚 22:00
{ const e2 = {DB: d1()};
  const lo = await settle(e2, Date.UTC(2026, 11, 28, 15, 59), (() => { const v = [0, 0]; return () => v.shift(); })(), async () => 0);
  assert.equal(lo.at, Date.UTC(2026, 11, 29, 1));                        // 09:00
  const hi = await settle(e2, Date.UTC(2026, 11, 29, 15, 59), (() => { const v = [0, 0.99999]; return () => v.shift(); })(), async () => 0);
  assert.equal(hi.at, Date.UTC(2026, 11, 30, 14));                       // 22:00
  assert.equal((await e2.DB.prepare('SELECT v FROM inv_meta WHERE k=?').bind('next').first()).v, hi.at, '過期場次不阻塞新場次');
  const miss = await settle(e2, Date.UTC(2026, 11, 30, 15, 59), () => 0.5, async () => 70);   // 10%：50 不中
  assert.deepEqual([miss.p, miss.hit, miss.at], [10, 0, null]);
  await assert.rejects(settle(e2, Date.UTC(2026, 11, 31, 15, 59), () => 0, async () => { throw new Error('no save'); }));
  assert.equal(await e2.DB.prepare('SELECT 1 FROM inv_day WHERE date=?').bind('2026-12-31').first(), null, '讀檔失敗不落庫，可重試');
}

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
for (const night of [Date.UTC(2026, 11, 28, 15), Date.UTC(2026, 11, 28, 23, 59)]) {   // 隔天 23:00、07:59 都不補派
  assert.ok(night > overdue);
  assert.equal((await tick(env, night, post)).quiet, true);
  assert.equal(await meta("next"), overdue);
  assert.equal(sent.length, 0);
}
const at = Date.UTC(2026, 11, 28, 13);  // 臺灣當日 21:00 補派
const r = await tick(env, at, post);
assert.equal(r.sent, 1);
assert.deepEqual(sent.sort(), ['https://fcm.googleapis.com/fcm/send/a1', 'https://fcm.googleapis.com/fcm/send/b1', 'https://fcm.googleapis.com/fcm/send/gone']);  // C 有大陣不推
assert.equal(await meta('next'), null);                               // 派完清空，等下次結算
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
// 派完後站主再開遊戲不會自己排定，要等下一次結算
assert.equal(await meta('next'), null);
// 關閉：不再收到；沒開尬廣就刪裝置
await call('a', 'POST', {action: 'off'});
const ga2 = await j(call('a', 'GET'));
assert.deepEqual([ga2.enabled, ga2.devices, ga2.latest], [false, 0, null]);
// tick 端點
const tq = (k, body) => tickApi(new Request('https://site.example/api/invasion-tick', {method: 'POST', headers: {'x-tick-key': k}, body: body && JSON.stringify(body)}), env);
assert.equal((await tq('nope')).status, 403);
assert.equal((await tq('nope', {action: 'settle'})).status, 403);
assert.equal((await tq('k'.repeat(32))).status, 200);
const ts = await tq('k'.repeat(32), {action: 'settle'});
assert.equal(ts.status, 200); assert.ok((await ts.json()).date);
delete env.BUCKET; await env.DB.prepare('DELETE FROM inv_day').run();
assert.equal((await tq('k'.repeat(32), {action: 'settle'})).status, 503);   // 讀不到存檔：回報失敗

// 遊戲端：同一事件 ID 只套用一次；多裝置挑到同樣的題
const C = ctx.Core, bank = Array.from({length: 40}, (_, i) => ({id: 'q' + i, c: i % 2 ? 'epi' : 'move', a: 0, d: 1}));
C.useBank(new Map(bank.map((q) => [q.id, q])));
const s = C.fresh(); C.apply.join(s, {sect: 'xuanji', date: '2026-12-27'});
const pick = C.invasionPick(bank, s, ga.latest.id);
assert.equal(pick.join(), C.invasionPick(bank.slice().reverse(), s, ga.latest.id).join());
assert.equal(C.apply.invade(s, {id: ga.latest.id, at: ga.latest.at, qids: pick}), true);
s.invasion.status = 'won';
assert.equal(C.apply.invade(s, {id: ga.latest.id, at: ga.latest.at, qids: pick}), false);
console.log('Global invasion: daily settle from cloud save (odds, window, no re-roll, catch-up, read failure), night guard, any-request dispatch, shield, no backdating, idempotency passed');

// 無人值守介面：公開準備不透露票值、一次有效，舊版隔日 08:03 移到 09:00。
{
  const e={DB:d1()}, now=Date.UTC(2026,11,30,15,59);
  const run=(body,t=now)=>wakeApi(new Request('https://site.example/api/invasion-wake',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),e,t);
  const read=async()=> (await e.DB.prepare("SELECT ticket FROM inv_wake").first()).ticket;
  e.DB.prepare('CREATE TABLE inv_meta(k TEXT PRIMARY KEY,v INTEGER)').exec();
  e.DB.prepare("INSERT INTO inv_meta VALUES('next',?)").bind(now+484*60000).exec();
  assert.deepEqual(await j(run({action:'prepare'})),{ready:true});
  const key=await read();
  assert.equal((await run({action:'check'})).status,403);
  const kept=Date.UTC(2026,11,31,1);
  assert.equal((await j(run({action:'check',ticket:key}))).effectiveNext,kept);
  assert.equal((await run({action:'check',ticket:key})).status,403);
  await run({action:'prepare'});
  assert.equal((await run({action:'check',ticket:await read()},now+180000)).status,403);
  assert.equal((await settle(e,now,()=>0.1,async()=>0)).effectiveNext,kept);
  assert.equal((await settle(e,now)).effectiveNext,kept);
  await run({action:'prepare'},now+181000);
  assert.equal((await j(run({action:'dispatch',at:kept,ticket:await read()},now+181000))).stale,true);
}
