// 好友私訊：只有互為好友的兩人看得到；發送時推播給對方。以道友碼指定對象，帳號 ID 不外流。
import {schema as friendSchema, FRIENDS_OF, codeOf} from './friends.mjs';
import {target, send} from './push-test.mjs';
const reply = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
const clean = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, '').trim().slice(0, n) : '';
const KEEP = 60 * 864e5, WAKE = 30 * 60e3;
const pair = (x, y) => x < y ? [x, y] : [y, x];
const made = new WeakSet();
export async function schema(db) {
  if (made.has(db)) return;
  await friendSchema(db);
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS dm (id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, b TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS dm_pair ON dm(a, b, created)')
  ]);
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
  const x = await db.prepare('SELECT d.id, d.author, d.text, d.created, c.card, c.code FROM dm d JOIN cards c ON c.owner=d.author WHERE (d.a=? OR d.b=?) AND d.author<>? AND d.created>? ORDER BY d.created DESC LIMIT 1').bind(me, me, me, now - WAKE).first();
  return x ? {id: x.id, name: nameOfCard(x.card), code: x.code, text: x.text, created: x.created} : null;
}
async function pushTo(env, owner, post) {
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
      const rows = (await db.prepare('SELECT id, author, text, created FROM dm WHERE a=? AND b=? AND created>? ORDER BY created DESC LIMIT 100').bind(a, b, now - KEEP).all()).results || [];
      return reply({peer: {code: p.code, name: p.name}, messages: rows.reverse().map((r) => ({id: r.id, mine: r.author === me, text: r.text, created: r.created}))});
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
    return reply({threads, now});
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
  const p = await peerOf(db, me, body.code), text = clean(body.text, 300);
  if (!p) return reply({error: 'notfriend'}, 404);
  if (!text) return reply({}, 400);
  const recent = await db.prepare('SELECT COUNT(*) AS n FROM dm WHERE author=? AND created>?').bind(me, now - 60e3).first();
  if (recent.n >= 20) return reply({error: 'slow'}, 429);
  const [a, b] = pair(me, p.owner);
  await db.prepare('INSERT INTO dm (a, b, author, text, created) VALUES (?,?,?,?,?)').bind(a, b, me, text, now).run();
  const job = env.VAPID_JWK ? pushTo(env, p.owner, post).catch(() => {}) : Promise.resolve();
  if (waitUntil) waitUntil(job); else await job;
  await db.prepare('DELETE FROM dm WHERE created<?').bind(now - KEEP).run();
  return reply({ok: true});
}
