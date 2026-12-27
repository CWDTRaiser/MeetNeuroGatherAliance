// Google 登入與雲端硬碟存檔：授權碼交換、名單、cookie 簽章、擁有者管理名單、存檔寫入玩家的 appDataFolder、撤銷後要求重新登入
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {gauthApi, sessionUser, sign} from '../lib/google-auth.mjs';
import {serve} from '../lib/vault.mjs';

function d1() {
  const db = new DatabaseSync(':memory:');
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a), first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({results: db.prepare(sql).all(...args)}), run: async () => ({meta: {changes: db.prepare(sql).run(...args).changes}}), exec: () => db.prepare(sql).run(...args)
  });
  const d = {prepare: (sql) => wrap(sql), batch: async (l) => l.map((x) => x.exec())};
  db.exec('CREATE TABLE saves (owner TEXT PRIMARY KEY, revision INTEGER, object_key TEXT, updated INTEGER)');
  return d;
}
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const idToken = (c) => b64u({alg: 'RS256'}) + '.' + b64u(c) + '.sig';
const env = {DB: d1(), GOOGLE_CLIENT_ID: 'cid.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'sec', SESSION_KEY: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'), GAME_OWNER_EMAIL: 'Owner@Example.com'};
const now = Math.floor(Date.now() / 1000);
const claims = (email, sub) => ({iss: 'https://accounts.google.com', aud: env.GOOGLE_CLIENT_ID, sub, email, email_verified: true, name: email.split('@')[0], exp: now + 3600});
let drive = new Map(), revoked = false, nid = 0;
const google = async (url, opt = {}) => {
  url = String(url);
  if (url === 'https://oauth2.googleapis.com/token') {
    const p = new URLSearchParams(opt.body);
    if (p.get('grant_type') === 'refresh_token') return revoked ? new Response('{"error":"invalid_grant"}', {status: 400}) : Response.json({access_token: 'at2', expires_in: 3600});
    const [email, sub, scope] = p.get('code').split('|');
    assert.equal(p.get('redirect_uri'), 'postmessage');
    return Response.json({id_token: idToken(claims(email, sub)), access_token: 'at1', refresh_token: 'rt-' + sub, expires_in: 1, scope: scope || 'openid email https://www.googleapis.com/auth/drive.appdata'});
  }
  assert.match(opt.headers.Authorization, /^Bearer at/);
  if (url.includes('/upload/drive/v3/files')) {
    assert.match(opt.body, /"parents":\["appDataFolder"\]/);
    const id = 'f' + (++nid); drive.set(id, opt.body.split('\r\n\r\n')[2].split('\r\n--')[0]); return Response.json({id});
  }
  const id = decodeURIComponent(url.split('/files/')[1].split('?')[0]);
  if (opt.method === 'DELETE') { drive.delete(id); return new Response(null, {status: 204}); }
  return drive.has(id) ? new Response(drive.get(id)) : new Response('', {status: 404});
};
const req = (body, headers = {}) => new Request('https://site.example/api/gauth', {method: body ? 'POST' : 'GET', headers: {'x-game': 'v1', 'content-type': 'application/json', ...headers}, body: body && JSON.stringify(body)});
const cookieFrom = (res) => res.headers.get('set-cookie').split(';')[0];

// 未設定時不開放
assert.equal((await (await gauthApi(req(), {DB: env.DB}, null)).json()).configured, false);
// 不在名單：拒絕
let r = await gauthApi(req({code: 'friend@gmail.com|222'}), env, null, google);
assert.equal(r.status, 403); assert.equal((await r.json()).error, 'not invited');
// 擁有者用 Google 登入（GAME_OWNER_EMAIL 不分大小寫）
r = await gauthApi(req({code: 'owner@example.com|111'}), env, null, google);
assert.equal(r.status, 200);
const ownerCookie = cookieFrom(r);
assert.match(r.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
const row = await env.DB.prepare('SELECT refresh FROM g_tokens WHERE sub=?').bind('111').first();
assert.ok(row.refresh && !row.refresh.includes('rt-111'));   // refresh token 加密保存
// 擁有者加名單；非擁有者不能改
assert.equal((await gauthApi(req({action: 'add', email: 'Friend@gmail.com'}, {cookie: ownerCookie}), env, null, google)).status, 200);
const info = await (await gauthApi(req(null, {cookie: ownerCookie}), env, null)).json();
assert.deepEqual([info.owner, info.players, info.google.email], [true, ['friend@gmail.com'], 'owner@example.com']);
r = await gauthApi(req({code: 'friend@gmail.com|222'}), env, null, google);
assert.equal(r.status, 200);
const friendCookie = cookieFrom(r);
assert.equal((await gauthApi(req({action: 'add', email: 'x@gmail.com'}, {cookie: friendCookie}), env, null, google)).status, 403);
assert.equal((await gauthApi(req({action: 'add', email: 'x@gmail.com'}), env, {email: 'owner@example.com'}, google)).status, 200);   // ChatGPT 擁有者也能管
// 沒勾雲端硬碟權限：拒絕
assert.equal((await (await gauthApi(req({code: 'x@gmail.com|333|openid email'}), env, null, google)).json()).error, 'scope');
// cookie：正確才有身分；竄改、過期、移出名單都無效
const sreq = (c) => new Request('https://site.example/api/save', {headers: {cookie: c}});
const friend = await sessionUser(sreq(friendCookie), env);
assert.deepEqual([friend.userId, friend.email], ['g:222', 'friend@gmail.com']);
assert.equal(await sessionUser(sreq(friendCookie.slice(0, -2) + 'xx'), env), null);
assert.equal(await sessionUser(sreq('sf_sess=' + await sign(env, {sub: '222', email: 'friend@gmail.com', exp: Date.now() - 1})), env), null);
// 存檔寫進玩家的雲端硬碟（D1 只存版本號與檔案 ID）
const save = (method, body) => serve(new Request('https://site.example/api/save', {method, headers: {'x-game': 'v1', 'content-type': 'application/json'}, body: body && JSON.stringify(body)}), env, friend, () => '[]');
const realFetch = globalThis.fetch; globalThis.fetch = google;
try {
  let g = await (await save('GET')).json();
  assert.deepEqual([g.revision, g.state, g.owner], [0, null, 'g:222']);
  const state = {version: 1, level: 2, profile: {name: '白鶴'}, marks: {}, records: {}, events: {}};
  assert.equal((await (await save('POST', {owner: 'g:222', revision: 0, state})).json()).revision, 1);
  assert.equal(drive.size, 1);
  assert.equal((await save('POST', {owner: 'g:222', revision: 0, state})).status, 409);   // 版本衝突
  assert.equal((await (await save('POST', {owner: 'g:222', revision: 1, state: {...state, level: 3}})).json()).revision, 2);
  assert.equal(drive.size, 1);                                                             // 舊檔已刪
  g = await (await save('GET')).json();
  assert.deepEqual([g.revision, g.state.level, g.state.profile.name], [2, 3, '白鶴']);
  const k = (await env.DB.prepare('SELECT object_key FROM saves WHERE owner=?').bind('g:222').first()).object_key;
  assert.match(k, /^drive:f\d+$/);
  // 玩家撤銷授權：要求重新登入（status 401）
  assert.equal((await gauthApi(req({code: 'x@gmail.com|333'}), env, null, google)).status, 200);   // 存取權杖 1 秒後過期
  await env.DB.prepare('INSERT INTO saves VALUES (?,?,?,?)').bind('g:333', 1, 'drive:f1', 1).run();
  revoked = true;
  await assert.rejects(() => serve(new Request('https://site.example/api/save'), env, {...friend, userId: 'g:333'}, () => '[]'), (e) => e.status === 401);
} finally { globalThis.fetch = realFetch; }
// 移出名單後 cookie 失效
await gauthApi(req({action: 'remove', email: 'friend@gmail.com'}, {cookie: ownerCookie}), env, null, google);
assert.equal(await sessionUser(sreq(friendCookie), env), null);
// 登出清 cookie
assert.match((await gauthApi(req({action: 'logout'}), env, null)).headers.get('set-cookie'), /Max-Age=0/);
console.log('Google login, invite list, signed session, Drive appData saves, conflict and revoke passed');
