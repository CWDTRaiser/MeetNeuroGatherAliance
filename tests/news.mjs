// 尬廣：發布即推播給其他開啟通知的玩家、每人每境界一次、恭喜去重與禁止自賀、SW 叫醒後顯示公告、存檔獎勵冪等
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {newsApi} from '../lib/news.mjs';
import {invasionApi} from '../lib/invasion.mjs';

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
const jwk = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign'])).privateKey);
const env = {DB: d1(), VAPID_JWK: JSON.stringify(jwk)};
let clock = Date.UTC(2026, 11, 28, 2);
const sent = [], post = async (url) => { sent.push(url.href); return {status: url.href.endsWith('gone') ? 410 : 201}; };
env.GAME_OWNER_EMAIL = 'owner@example.com';
const call = (user, method, body, q = '', headers = {}) => newsApi(new Request('https://site.example/api/news' + q, {method, headers: {'x-game': 'v1', 'content-type': 'application/json', ...headers}, body: body && JSON.stringify(body)}), env, user && {userId: user, email: user === 'a' ? 'Owner@example.com' : user + '@x.com'}, null, clock, post);
const json = async (p) => (await p).json();

assert.equal((await call(null, 'GET')).status, 401);
assert.equal((await call('a', 'GET', null, '', {'sec-fetch-site': 'cross-site'})).status, 403);
// 三位玩家：A 發布者（站主）；B 開通知（兩台，其中一台失效）；C 只開異獸入侵（尬廣預設開啟，所以也收得到）；D 關閉尬廣
assert.equal((await call('b', 'POST', {action: 'on', endpoint: 'https://fcm.googleapis.com/fcm/send/b1'})).status, 200);
assert.equal((await call('b', 'POST', {action: 'on', endpoint: 'https://fcm.googleapis.com/fcm/send/gone'})).status, 200);
assert.equal((await call('a', 'POST', {action: 'on', endpoint: 'https://fcm.googleapis.com/fcm/send/a1'})).status, 200);
await invasionApi(new Request('https://site.example/api/invasion', {method: 'POST', headers: {'x-game': 'v1', 'content-type': 'application/json'}, body: JSON.stringify({action: 'on', endpoint: 'https://web.push.apple.com/c1'})}), env, {userId: 'c'}, null, clock);
await invasionApi(new Request('https://site.example/api/invasion', {method: 'POST', headers: {'x-game': 'v1', 'content-type': 'application/json'}, body: JSON.stringify({action: 'on', endpoint: 'https://web.push.apple.com/d1'})}), env, {userId: 'd'}, null, clock);
await call('d', 'POST', {action: 'off'});
assert.equal((await call('a', 'POST', {action: 'publish', level: 9, name: 'A'})).status, 400);
assert.equal((await call('a', 'POST', {action: 'publish', level: 4, name: ''})).status, 400);
const pub = await json(call('a', 'POST', {action: 'publish', level: 4, name: '<b>青雲子</b>\n', pronoun: '他'}));
assert.ok(pub.id.startsWith('news-'));
assert.deepEqual(sent.sort(), ['https://fcm.googleapis.com/fcm/send/b1', 'https://fcm.googleapis.com/fcm/send/gone', 'https://web.push.apple.com/c1']);  // 不推作者、不推關掉的人；沒設定的預設開啟
assert.equal((await call('a', 'POST', {action: 'publish', level: 4, name: '青雲子'})).status, 409);           // 同境界只能一次
let gb = await json(call('b', 'GET'));
assert.equal(gb.devices, 1);                                     // 410 的裝置已刪
assert.equal(gb.items.length, 1); assert.equal(gb.items[0].name, 'b青雲子/b'); assert.equal(gb.items[0].mine, false);
assert.equal('author' in gb.items[0], false);                    // 不外流作者 ID
assert.equal(gb.items[0].pronoun, '他');
// SW 叫醒：B 看得到 A 的公告；A 自己看不到；30 分鐘後不再顯示
assert.equal((await json(call('b', 'GET', null, '?wake=1'))).latest.id, pub.id);
assert.equal((await json(call('a', 'GET', null, '?wake=1'))).latest, null);
// 恭喜：不能自賀、去重、作者看得到誰恭喜
assert.equal((await call('a', 'POST', {action: 'cheer', id: pub.id, name: 'A'})).status, 403);
assert.equal((await json(call('b', 'POST', {action: 'cheer', id: pub.id, name: '白鶴'}))).fresh, true);
assert.equal((await json(call('b', 'POST', {action: 'cheer', id: pub.id, name: '白鶴'}))).fresh, false);
assert.equal((await call('b', 'POST', {action: 'cheer', id: 'news-nope', name: 'x'})).status, 404);
const ga = await json(call('a', 'GET'));
assert.deepEqual([ga.items[0].mine, ga.items[0].cheers, ga.items[0].from], [true, 1, ['白鶴']]);
assert.deepEqual(ga.posted, [4]);
clock += 31 * 60e3;
assert.equal((await json(call('b', 'GET', null, '?wake=1'))).latest, null);
assert.equal((await json(call('c', 'GET'))).enabled, true);   // 預設開啟
// 世界頻：人人可發，但只有站主的會推播；可讚、可回覆；不佔每境界一次
sent.length = 0;
assert.equal((await call('b', 'POST', {action: 'message', text: '大家好', name: '白鶴'})).status, 200);
assert.equal(sent.length, 0);
sent.length = 0; clock += 60e3;
const msg = await json(call('a', 'POST', {action: 'message', text: '神道榜現世！現在立刻開啟神道榜爭鋒模式！', name: '站主'}));
assert.ok(msg.id); assert.deepEqual(sent.sort(), ['https://fcm.googleapis.com/fcm/send/b1', 'https://web.push.apple.com/c1']);   // B 的失效裝置已刪
const wake = (await json(call('c', 'GET', null, '?wake=1'))).latest;
assert.deepEqual([wake.kind, wake.text], ['msg', '神道榜現世！現在立刻開啟神道榜爭鋒模式！']);
assert.equal((await json(call('c', 'POST', {action: 'cheer', id: msg.id}))).fresh, true);   // 通知上按讚：不帶名字也可
assert.equal((await call('c', 'POST', {action: 'reply', id: msg.id, text: ''})).status, 400);
assert.equal((await call('c', 'POST', {action: 'reply', id: msg.id, text: '衝！', name: '小蓮'})).status, 200);
const gm = (await json(call('a', 'GET'))).items.find((x) => x.id === msg.id);
assert.deepEqual([gm.kind, gm.cheers, gm.replies[0].name, gm.replies[0].text, gm.mine], ['msg', 1, '小蓮', '衝！', true]);
assert.equal((await json(call('a', 'GET'))).owner, true); assert.equal((await json(call('b', 'GET'))).owner, false);
// 關閉尬廣：C 有開異獸入侵，所以 C 的裝置保留；B 兩種都沒開，裝置刪除
await call('b', 'POST', {action: 'off'});
assert.equal((await json(call('b', 'GET'))).devices, 0);
await call('c', 'POST', {action: 'off'});
assert.equal((await json(call('c', 'GET'))).devices, 1);

// SW：無載荷推播 → 沒有入侵時顯示尬廣
let push, notice;
const res = (d) => ({ok: true, json: async () => d});
vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), {Date, Math, String, fetch: async (u) => u.startsWith('/api/invasion') ? res({latest: null, now: 0}) : u.startsWith('/api/news') ? res({latest: {id: pub.id, level: 4, name: '青雲子', pronoun: '他'}}) : res(JSON.parse(fs.readFileSync('public/news.json', 'utf8'))), self: {addEventListener: (n, f) => { if (n === 'push') push = f; }, registration: {showNotification: (t, o) => notice = {t, o}}}});
let job; push({data: null, waitUntil(p) { job = p; }}); await job;
assert.equal(notice.t, '🎉 同門尬廣'); assert.match(notice.o.body, /青雲子.*元嬰.*他/); assert.equal(notice.o.data.url, '/?news=' + pub.id);
assert.equal(notice.o.actions.map((a) => a.action).join(), 'like,reply');

// 存檔：恭喜每天前 5 次得 5 靈石；被恭喜依人數補差額；發布紀錄不重複
const ctx = {console}; vm.createContext(ctx); vm.runInContext(fs.readFileSync('public/core.js', 'utf8') + ';globalThis.Core=Core', ctx);
const C = ctx.Core, s = C.fresh(), at = Date.UTC(2026, 11, 28, 3);
for (let i = 0; i < 7; i++) assert.equal(C.apply.cheer(s, {id: 'news-x' + i, at: at + i}), true);
assert.equal(s.wallet, 25);
assert.equal(C.apply.cheer(s, {id: 'news-x0', at}), false);
assert.equal(C.apply.cheer(s, {id: 'news-y', at: at + 864e5}), true); assert.equal(s.wallet, 30);   // 隔天重新計
assert.equal(C.apply.cheered(s, {id: pub.id, n: 3}), true); assert.equal(s.wallet, 36);
assert.equal(C.apply.cheered(s, {id: pub.id, n: 3}), false);
assert.equal(C.apply.cheered(s, {id: pub.id, n: 5}), true); assert.equal(s.wallet, 40);
s.level = 4;
assert.equal(C.apply.posted(s, {level: 5}), false); assert.equal(C.apply.posted(s, {level: 4}), true); assert.equal(C.apply.posted(s, {level: 4}), false);
// 宗門頻與好友頻（另開資料庫）
{
  const {boardApi} = await import('../lib/board.mjs');
  const {friendsApi} = await import('../lib/friends.mjs');
  const e2 = {DB: d1(), VAPID_JWK: env.VAPID_JWK, GAME_OWNER_EMAIL: 'owner@example.com'}, out = [];
  const p2 = async (url) => { out.push(url.href); return {status: 201}; };
  const n2 = (u, method, body, q = '') => newsApi(new Request('https://site.example/api/news' + q, {method, headers: {'x-game': 'v1', 'content-type': 'application/json'}, body: body && JSON.stringify(body)}), e2, {userId: u, email: u + '@x.com'}, null, clock, p2);
  const b2 = (u, body) => boardApi(new Request('https://site.example/api/board', {method: 'POST', headers: {'x-game': 'v1', 'content-type': 'application/json'}, body: JSON.stringify(body)}), e2, {userId: u}, clock);
  const f2 = (u, body) => friendsApi(new Request('https://site.example/api/friends', {method: body ? 'POST' : 'GET', headers: {'x-game': 'v1', 'content-type': 'application/json'}, body: body && JSON.stringify(body)}), e2, {userId: u}, clock);
  for (const [u, sect] of [['p', 'qinglan'], ['q', 'qinglan'], ['r', 'xuanji'], ['t', '']]) {
    await b2(u, {action: 'card', card: {name: u.toUpperCase(), level: 1, xp: 100, sect}});
    await n2(u, 'POST', {action: 'on', endpoint: 'https://fcm.googleapis.com/fcm/send/' + u});
  }
  assert.equal((await n2('t', 'POST', {action: 'message', channel: 'sect', text: '沒宗門'})).status, 400);
  out.length = 0;
  const sm = await json(n2('p', 'POST', {action: 'message', channel: 'sect', text: '青嵐集合', name: 'P'}));
  assert.deepEqual(out, ['https://fcm.googleapis.com/fcm/send/q']);                 // 只推同宗門
  assert.ok((await json(n2('q', 'GET'))).items.some((x) => x.id === sm.id && x.channel === 'sect'));
  assert.ok(!(await json(n2('r', 'GET'))).items.some((x) => x.id === sm.id));       // 別宗看不到
  assert.equal((await n2('r', 'POST', {action: 'cheer', id: sm.id})).status, 404);
  // 好友：P 用道友碼加 R，R 接受；好友頻只推好友
  assert.equal((await f2('z')).status, 409);                                        // 沒名片沒有道友碼
  const codeR = (await json(f2('r'))).code, codeP = (await json(f2('p'))).code;
  assert.match(codeR, /^[2-9A-Z]{6}$/);
  assert.equal((await f2('p', {action: 'add', code: codeP})).status, 400);          // 不能加自己
  assert.equal((await json(f2('p', {action: 'add', code: codeR.toLowerCase()}))).requested, true);
  assert.deepEqual((await json(f2('r'))).incoming.map((x) => x.name), ['P']);
  out.length = 0;
  await n2('p', 'POST', {action: 'message', channel: 'friend', text: '還不是好友'});
  assert.deepEqual(out, []);
  assert.equal((await json(f2('r', {action: 'accept', code: codeP}))).friends, true);
  assert.deepEqual((await json(f2('p'))).friends.map((x) => x.name), ['R']);
  out.length = 0; clock += 61e3;
  const fm = await json(n2('p', 'POST', {action: 'message', channel: 'friend', text: '好友限定'}));
  assert.deepEqual(out, ['https://fcm.googleapis.com/fcm/send/r']);
  assert.ok((await json(n2('r', 'GET'))).items.some((x) => x.id === fm.id));
  assert.ok(!(await json(n2('q', 'GET'))).items.some((x) => x.id === fm.id));
  assert.equal((await json(n2('r', 'GET', null, '?wake=1'))).latest.channel, 'friend');
  // 神道榜標記好友；解除後看不到好友頻
  const {boardApi: ba} = await import('../lib/board.mjs');
  const bl = await (await ba(new Request('https://site.example/api/board', {headers: {'x-game': 'v1'}}), e2, {userId: 'p'}, clock)).json();
  assert.equal(bl.cards.find((c) => c.name === 'R').friend, true);
  await f2('r', {action: 'remove', code: codeP});
  assert.ok(!(await json(n2('r', 'GET'))).items.some((x) => x.id === fm.id));
  // 洗版限制：一般玩家每分鐘最多 5 則
  for (let i = 0; i < 5; i++) await n2('q', 'POST', {action: 'message', text: 'x' + i});
  assert.equal((await n2('q', 'POST', {action: 'message', text: 'x6'})).status, 429);
}
console.log('News publish, broadcast, once-per-realm, cheers, wake notice and rewards passed');
