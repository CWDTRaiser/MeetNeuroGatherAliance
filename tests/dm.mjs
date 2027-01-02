// 私訊：只有好友能傳與讀、推播給對方、收回自己的、洗版限制、SW 叫醒；傳音貼文刪除與改名後顯示新名字
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {boardApi} from '../lib/board.mjs';
import {friendsApi} from '../lib/friends.mjs';
import {dmApi} from '../lib/dm.mjs';
import {newsApi} from '../lib/news.mjs';
function d1() {
  const db = new DatabaseSync(':memory:');
  const wrap = (sql, args = []) => ({bind: (...a) => wrap(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({results: db.prepare(sql).all(...args)}), run: async () => ({meta: {changes: db.prepare(sql).run(...args).changes}}), exec: () => db.prepare(sql).run(...args)});
  return {prepare: (sql) => wrap(sql), batch: async (l) => l.map((x) => x.exec())};
}
const jwk = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign'])).privateKey);
const env = {DB: d1(), VAPID_JWK: JSON.stringify(jwk), GAME_OWNER_EMAIL: 'o@x.com'}, out = [];
let clock = Date.UTC(2026, 11, 28, 6);
const post = async (url) => { out.push(url.href); return {status: 201}; };
const U = (u) => ({userId: u, email: u + '@x.com'});
const R = (path, body, q = '') => new Request('https://s.example/api/' + path + q, {method: body ? 'POST' : 'GET', headers: {'x-game': 'v1', 'content-type': 'application/json'}, body: body && JSON.stringify(body)});
const j = async (p) => (await p).json();
const card = (u, name) => boardApi(R('board', {action: 'card', card: {name, level: 1, xp: 1}}), env, U(u), clock);
const fr = (u, body) => friendsApi(R('friends', body), env, U(u), clock);
const dm = (u, body, q = '') => dmApi(R('dm', body, q), env, U(u), null, clock, post);
const news = (u, body, q = '') => newsApi(R('news', body, q), env, U(u), null, clock, post);
for (const [u, n] of [['a', '白鶴'], ['b', '青雲子'], ['c', '小蓮'], ['o', '站主']]) { await card(u, n); await news(u, {action: 'on', endpoint: 'https://fcm.googleapis.com/fcm/send/' + u}); }
const code = {}; for (const u of 'abco') code[u] = (await j(fr(u))).code;
assert.equal((await dm('a', {code: code.b, text: '嗨'})).status, 404);                 // 還不是好友
await fr('a', {action: 'add', code: code.b}); await fr('b', {action: 'accept', code: code.a});
out.length = 0;
assert.equal((await dm('a', {code: code.b, text: '嗨，<b>一起刷題</b>？'})).status, 200);
assert.deepEqual(out, ['https://fcm.googleapis.com/fcm/send/b']);                       // 只推對方
clock += 1000;
await dm('b', {code: code.a, text: '好啊'});
let t = await j(dm('a', null, '?with=' + code.b));
assert.deepEqual(t.messages.map((m) => [m.mine, m.text]), [[true, '嗨，b一起刷題/b？'], [false, '好啊']]);
assert.equal(t.peer.name, '青雲子');
assert.equal((await dm('c', null, '?with=' + code.a)).status, 404);                     // 非好友讀不到
const list = await j(dm('a'));
assert.deepEqual([list.threads[0].name, list.threads[0].last.text, list.threads[0].last.mine], ['青雲子', '好啊', false]);
// SW 叫醒：A 會看到 B 的私訊
const w = await j(news('a', null, '?wake=1'));
assert.deepEqual([w.dm.name, w.dm.text, w.dm.code], ['青雲子', '好啊', code.b]);
// 收回：只能收回自己的
const mid = t.messages[0].id, bid = t.messages[1].id;
assert.equal((await dm('a', {action: 'delete', id: bid})).status, 403);
assert.equal((await dm('a', {action: 'delete', id: mid})).status, 200);
assert.equal((await j(dm('b', null, '?with=' + code.a))).messages.length, 1);
// 題目求助：只傳好友、同題不重複、只有收件人能幫忙且一次、雙方看到結果、推播
{
  clock += 120e3; out.length = 0;
  assert.equal((await dm('a', {action: 'ask', codes: [code.c], qid: 'b115A3'})).status, 404);
  assert.equal((await dm('a', {action: 'ask', codes: [code.b], qid: '<x>'})).status, 400);
  assert.deepEqual((await j(dm('a', {action: 'ask', codes: [code.b, code.c], qid: 'b115A3', text: '為什麼不是 <C>'}))).sent, ['青雲子']);
  assert.deepEqual(out, ['https://fcm.googleapis.com/fcm/send/b']);
  assert.deepEqual((await j(dm('a', {action: 'ask', codes: [code.b], qid: 'b115A3'}))).sent, []);
  const inc = (await j(dm('b'))).asks.incoming;
  assert.deepEqual([inc.length, inc[0].name, inc[0].qid, inc[0].text], [1, '白鶴', 'b115A3', '為什麼不是 C']);
  assert.equal((await j(news('b', null, '?wake=1'))).dm.kind, 'ask');
  for (const u of ['a', 'c']) assert.equal((await dm(u, {action: 'help', id: inc[0].id, pick: 1})).status, 404);
  assert.equal((await dm('b', {action: 'help', id: inc[0].id, pick: 77})).status, 400);
  clock += 1000;
  assert.equal((await dm('b', {action: 'help', id: inc[0].id, pick: 1, text: '看影像'})).status, 200);
  assert.equal((await dm('b', {action: 'help', id: inc[0].id, pick: 2})).status, 409);
  const mine = (await j(dm('a'))).asks.mine;
  assert.deepEqual([mine.length, mine[0].names, mine[0].replies.map((r) => [r.name, r.pick, r.text])], [1, ['青雲子'], [['青雲子', 1, '我選 B。看影像']]]);
  assert.equal((await j(dm('b'))).asks.incoming.length, 0);
  const th = await j(dm('b', null, '?with=' + code.a));
  assert.deepEqual(th.messages.slice(-2).map((m) => [m.kind, m.qid, m.done]), [['ask', 'b115A3', true], ['help', 'b115A3', false]]);
}
// 頻道與網址求助：世界頻人人可答、宗門頻限同宗門、網址只有拿到的人看得到；回覆通知求助者；同題不重複
{
  clock += 120e3; out.length = 0;
  const w = await j(news('a', {action: 'ask', channel: 'world', qid: 'b115A4', text: '求解'}));
  assert.deepEqual(out, []);                                                              // 世界頻不推播（站主除外）
  assert.deepEqual(await j(news('a', {action: 'ask', channel: 'world', qid: 'b115A4'})), {id: w.id, dup: true});
  assert.equal((await news('a', {action: 'ask', channel: 'sect', qid: 'b115A4'})).status, 400);
  assert.equal((await news('a', {action: 'ask', channel: 'friend', qid: 'b115A4'})).status, 400);
  const l = await j(news('a', {action: 'ask', channel: 'link', qid: 'b115A5'}));
  const see = async (u) => (await j(news(u))).items.filter((x) => x.kind === 'ask').map((x) => x.qid).sort();
  assert.deepEqual([await see('a'), await see('c')], [['b115A4', 'b115A5'], ['b115A4']]);
  const k = await j(news('c', null, '?ask=' + l.id));
  assert.deepEqual([k.qid, k.name, k.mine], ['b115A5', '白鶴', false]);
  assert.equal((await news('c', null, '?ask=news-none')).status, 404);
  clock += 1000;
  assert.equal((await news('c', {action: 'reply', id: l.id, pick: 2, text: '看年齡'})).status, 200);
  assert.deepEqual(out, ['https://fcm.googleapis.com/fcm/send/a']);
  assert.deepEqual((await j(news('a'))).items.find((x) => x.id === l.id).replies.map((r) => [r.name, r.text]), [['小蓮', '我選 C。看年齡']]);
  assert.deepEqual((({name, text}) => [name, text])((await j(news('a', null, '?wake=1'))).helped), ['小蓮', '我選 C。看年齡']);
}
// 解除好友後不能再傳
await fr('a', {action: 'remove', code: code.b});
assert.equal((await dm('b', {code: code.a, text: '在嗎'})).status, 404);
// 傳音：改名後顯示新名字；作者與站主可刪，其他人不行；回覆也可刪
const p = await j(news('a', {action: 'message', text: '大家好', name: '白鶴'}));
await news('c', {action: 'reply', id: p.id, text: '你好', name: '小蓮'});
await card('a', '白鶴真人'); await card('c', '蓮花仙子');
let it = (await j(news('b'))).items.find((x) => x.id === p.id);
assert.deepEqual([it.name, it.replies[0].name, it.canDelete, it.replies[0].canDelete], ['白鶴真人', '蓮花仙子', false, false]);
assert.equal((await news('b', {action: 'delete', id: p.id})).status, 403);
const rid = (await j(news('c'))).items.find((x) => x.id === p.id).replies[0].rid;
assert.equal((await news('b', {action: 'unreply', rid})).status, 403);
assert.equal((await news('c', {action: 'unreply', rid})).status, 200);
assert.equal((await j(news('o'))).items.find((x) => x.id === p.id).canDelete, true);
assert.equal((await news('o', {action: 'delete', id: p.id})).status, 200);              // 站主刪別人的
assert.ok(!(await j(news('b'))).items.some((x) => x.id === p.id));
const q = await j(news('b', {action: 'message', text: '我自己刪'}));
assert.equal((await news('b', {action: 'delete', id: q.id})).status, 200);
console.log('DM friends-only, push, recall, wake; post delete by author/owner; renamed authors shown with current name passed');
