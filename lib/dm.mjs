// 題目求助（kind='ask'）與幫忙（kind='help'，ref 指向求助那則）也走私訊，共用好友限制、推播、收回與保存期限。
// 好友私訊：只有互為好友的兩人看得到；發送時推播給對方。以道友碼指定對象，帳號 ID 不外流。
import {schema as friendSchema, FRIENDS_OF, codeOf} from './friends.mjs';
import {target, send} from './push-test.mjs';
const reply = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
const clean = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, '').trim().slice(0, n) : '';
const KEEP = 60 * 864e5, WAKE = 30 * 60e3, ASK_KEEP = 14 * 864e5;
const pair = (x, y) => x < y ? [x, y] : [y, x];
const made = new WeakSet();
export async function schema(db) {
  if (made.has(db)) return;
  await friendSchema(db);
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS dm (id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, b TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS dm_pair ON dm(a, b, created)')
  ]);
  // 舊表補欄位
  for (const col of ['kind TEXT', 'qid TEXT', 'pick INTEGER', 'ref INTEGER']) try { await db.prepare('ALTER TABLE dm ADD COLUMN ' + col).run(); } catch {}
  made.add(db);
}
const nameOfCard = (card) => { try { return JSON.parse(card).name || '道友'; } catch { return '道友'; } };
async function peerOf(db, me, code) {
  if (typeof code !== 'string' || !/^[2-9A-Z]{6}$/.test(code.toUpperCase())) return null;
  const p = await db.prepare(`SELECT owner, card, code FROM cards WHERE code=? AND owner IN (${FRIENDS_OF})`).bind(code.toUpperCase(), me).first();
  return p ? {owner: p.owner, name: nameOfCard(p.card), code: p.code} : null;
}
// SW 叫醒用：30 分鐘內別人私訊我的最新一則
export async function dmWake(db, me, now) {
  await schema(db);
  const x = await db.prepare('SELECT d.id, d.author, d.text, d.created, d.kind, c.card, c.code FROM dm d JOIN cards c ON c.owner=d.author WHERE (d.a=? OR d.b=?) AND d.author<>? AND d.created>? ORDER BY d.created DESC LIMIT 1').bind(me, me, me, now - WAKE).first();
  return x ? {id: x.id, name: nameOfCard(x.card), code: x.code, text: x.text, created: x.created, kind: x.kind || ''} : null;
}
// 我送出的求助（含道友回覆）與道友等我幫忙的題目
async function asksOf(db, me, now) {
  const since = now - ASK_KEEP, all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results || [];
  const sent = await all("SELECT d.id, d.qid, d.created, c.card FROM dm d JOIN cards c ON c.owner=CASE WHEN d.a=d.author THEN d.b ELSE d.a END WHERE d.author=? AND d.kind='ask' AND d.created>? ORDER BY d.created DESC LIMIT 60", me, since);
  const got = await all("SELECT d.ref, d.pick, d.text, d.created, c.card, c.code FROM dm d JOIN cards c ON c.owner=d.author WHERE (d.a=? OR d.b=?) AND d.author<>? AND d.kind='help' AND d.created>? ORDER BY d.created LIMIT 100", me, me, me, since);
  const wait = await all(`SELECT d.id, d.qid, d.text, d.created, c.card, c.code FROM dm d JOIN cards c ON c.owner=d.author WHERE (d.a=? OR d.b=?) AND d.author<>? AND d.kind='ask' AND d.created>? AND d.author IN (${FRIENDS_OF}) AND NOT EXISTS (SELECT 1 FROM dm h WHERE h.kind='help' AND h.ref=d.id) ORDER BY d.created DESC LIMIT 20`, me, me, me, since, me);
  const mine = new Map();
  for (const r of sent) {
    const x = mine.get(r.qid) || {qid: r.qid, created: r.created, names: [], replies: []};
    x.names.push(nameOfCard(r.card));
    x.replies.push(...got.filter((g) => g.ref === r.id).map((g) => ({name: nameOfCard(g.card), code: g.code, pick: g.pick, text: g.text, created: g.created})));
    mine.set(r.qid, x);
  }
  return {mine: [...mine.values()], incoming: wait.map((r) => ({id: r.id, qid: r.qid, name: nameOfCard(r.card), code: r.code, text: r.text, created: r.created}))};
}
export async function pushTo(env, owner, post) {
  const db = env.DB, jwk = JSON.parse(env.VAPID_JWK);
  const subs = (await db.prepare('SELECT s.endpoint FROM inv_sub s LEFT JOIN news_pref p ON p.owner=s.owner WHERE s.owner=? AND COALESCE(p.enabled,1)=1').bind(owner).all()).results || [];
  await Promise.all(subs.map(async ({endpoint}) => {
    const url = target(endpoint);
    let status = -1;
    if (url) try { status = await send(url, jwk, post); } catch {}
    if (status === 404 || status === 410 || !url) await db.prepare('DELETE FROM inv_sub WHERE endpoint=?').bind(endpoint).run();
  }));
}

export async function dmApi(req, env, user, waitUntil, clock = Date.now(), post = fetch) {
  if (!user?.userId) return reply({}, 401);
  if (req.headers.get('x-game') !== 'v1' || (req.headers.get('sec-fetch-site') || 'same-origin') !== 'same-origin') return reply({}, 403);
  const db = env.DB, me = user.userId, now = clock;
  await schema(db);
  if (!await codeOf(db, me)) return reply({error: 'nocard'}, 409);
  if (req.method === 'GET') {
    const code = new URL(req.url).searchParams.get('with');
    if (code) {
      const p = await peerOf(db, me, code);
      if (!p) return reply({error: 'notfriend'}, 404);
      const [a, b] = pair(me, p.owner);
      const rows = (await db.prepare("SELECT id, author, text, created, kind, qid, pick, EXISTS (SELECT 1 FROM dm h WHERE h.kind='help' AND h.ref=dm.id) AS done FROM dm WHERE a=? AND b=? AND created>? ORDER BY created DESC LIMIT 100").bind(a, b, now - KEEP).all()).results || [];
      return reply({peer: {code: p.code, name: p.name}, messages: rows.reverse().map((r) => ({id: r.id, mine: r.author === me, text: r.text, created: r.created, ...r.kind ? {kind: r.kind, qid: r.qid, pick: r.pick ?? undefined, done: !!r.done} : {}}))});
    }
    // 對話列表：每位好友最後一則
    const friends = (await db.prepare(`SELECT owner, card, code FROM cards WHERE owner IN (${FRIENDS_OF})`).bind(me).all()).results || [];
    const threads = [];
    for (const f of friends) {
      const [a, b] = pair(me, f.owner);
      const last = await db.prepare('SELECT author, text, created FROM dm WHERE a=? AND b=? ORDER BY created DESC LIMIT 1').bind(a, b).first();
      threads.push({code: f.code, name: nameOfCard(f.card), last: last ? {mine: last.author === me, text: last.text, created: last.created} : null});
    }
    threads.sort((x, y) => (y.last?.created || 0) - (x.last?.created || 0));
    return reply({threads, asks: await asksOf(db, me, now), now});
  }
  if (req.method !== 'POST' || Number(req.headers.get('content-length')) > 4096) return reply({}, 400);
  const body = await req.json().catch(() => null) || {};
  if (body.action === 'delete') {
    const x = Number.isSafeInteger(body.id) && await db.prepare('SELECT author FROM dm WHERE id=?').bind(body.id).first();
    if (!x) return reply({}, 404);
    if (x.author !== me) return reply({}, 403);           // 只能收回自己的
    await db.prepare('DELETE FROM dm WHERE id=?').bind(body.id).run();
    return reply({ok: true});
  }
  const push = async (to) => {
    const job = env.VAPID_JWK ? Promise.all(to.map((o) => pushTo(env, o, post))).catch(() => {}) : Promise.resolve();
    if (waitUntil) waitUntil(job); else await job;
  };
  if (body.action === 'ask') {
    // 把一題傳給最多 5 位好友；同一題一天內不重複傳給同一人
    if (typeof body.qid !== 'string' || !/^[a-z0-9-]{2,24}$/i.test(body.qid) || !Array.isArray(body.codes) || !body.codes.length || body.codes.length > 5) return reply({}, 400);
    const peers = (await Promise.all([...new Set(body.codes)].map((c) => peerOf(db, me, c)))).filter(Boolean);
    if (!peers.length) return reply({error: 'notfriend'}, 404);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM dm WHERE author=? AND created>?').bind(me, now - 60e3).first();
    if (n.n + peers.length > 20) return reply({error: 'slow'}, 429);
    const note = clean(body.text, 100) || '這題我不會，請幫我看看。', fresh = [];
    for (const x of peers) {
      const [a, b] = pair(me, x.owner);
      const old = await db.prepare("SELECT 1 AS k FROM dm WHERE a=? AND b=? AND author=? AND kind='ask' AND qid=? AND created>?").bind(a, b, me, body.qid, now - 864e5).first();
      if (old) continue;
      await db.prepare("INSERT INTO dm (a, b, author, text, created, kind, qid) VALUES (?,?,?,?,?,'ask',?)").bind(a, b, me, note, now, body.qid).run();
      fresh.push(x);
    }
    await push(fresh.map((x) => x.owner));
    return reply({ok: true, sent: fresh.map((x) => x.name)});
  }
  if (body.action === 'help') {
    const x = Number.isSafeInteger(body.id) && await db.prepare("SELECT a, b, author, qid FROM dm WHERE id=? AND kind='ask'").bind(body.id).first();
    if (!x || x.author === me || x.a !== me && x.b !== me) return reply({}, 404);
    if (!Number.isInteger(body.pick) || body.pick < 0 || body.pick > 9) return reply({}, 400);
    if (!await db.prepare(`SELECT 1 AS k FROM cards WHERE owner=? AND owner IN (${FRIENDS_OF})`).bind(x.author, me).first()) return reply({error: 'notfriend'}, 404);
    const note = clean(body.text, 300), text = '我選 ' + String.fromCharCode(65 + body.pick) + (note ? '。' + note : '。');
    const r = await db.prepare("INSERT INTO dm (a, b, author, text, created, kind, qid, pick, ref) SELECT ?,?,?,?,?,'help',?,?,? WHERE NOT EXISTS (SELECT 1 FROM dm WHERE kind='help' AND ref=?)").bind(x.a, x.b, me, text, now, x.qid, body.pick, body.id, body.id).run();
    if (!r.meta.changes) return reply({error: 'done'}, 409);
    await push([x.author]);
    return reply({ok: true});
  }
  const p = await peerOf(db, me, body.code), text = clean(body.text, 300);
  if (!p) return reply({error: 'notfriend'}, 404);
  if (!text) return reply({}, 400);
  const recent = await db.prepare('SELECT COUNT(*) AS n FROM dm WHERE author=? AND created>?').bind(me, now - 60e3).first();
  if (recent.n >= 20) return reply({error: 'slow'}, 429);
  const [a, b] = pair(me, p.owner);
  await db.prepare('INSERT INTO dm (a, b, author, text, created) VALUES (?,?,?,?,?)').bind(a, b, me, text, now).run();
  await push([p.owner]);
  await db.prepare('DELETE FROM dm WHERE created<?').bind(now - KEEP).run();
  return reply({ok: true});
}
