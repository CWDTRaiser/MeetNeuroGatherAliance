// 好友：以 6 碼道友碼互加。A 送出邀請 → B 接受後成為好友；任一方可解除。
// 好友關係用於好友傳音（只有好友看得到、收得到推播）與神道榜的好友標記。
import {schema as boardSchema} from './board.mjs';
const reply = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', MAX = 200;
const made = new WeakSet();
export async function schema(db) {
  if (made.has(db)) return;
  await boardSchema(db);
  await db.prepare('CREATE TABLE IF NOT EXISTS friend (from_user TEXT NOT NULL, to_user TEXT NOT NULL, ok INTEGER NOT NULL DEFAULT 0, created INTEGER, PRIMARY KEY (from_user, to_user))').run();
  made.add(db);
}
// 雙方都確認才算好友
export const FRIENDS_OF = 'SELECT f.to_user FROM friend f JOIN friend g ON g.from_user=f.to_user AND g.to_user=f.from_user WHERE f.from_user=? AND f.ok=1 AND g.ok=1';
export async function codeOf(db, owner) {
  const row = await db.prepare('SELECT code FROM cards WHERE owner=?').bind(owner).first();
  if (!row) return null;
  if (row.code) return row.code;
  for (let i = 0; i < 8; i++) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ABC[b % ABC.length]).join('');
    try { await db.prepare('UPDATE cards SET code=? WHERE owner=? AND code IS NULL').bind(code, owner).run(); } catch { continue; }
    const r = await db.prepare('SELECT code FROM cards WHERE owner=?').bind(owner).first();
    if (r?.code) return r.code;
  }
  return null;
}
const who = async (db, code) => typeof code === 'string' && /^[2-9A-Z]{6}$/.test(code.toUpperCase()) ? db.prepare('SELECT owner, card FROM cards WHERE code=?').bind(code.toUpperCase()).first() : null;
const brief = (r) => { const c = JSON.parse(r.card); return {code: r.code, name: c.name, stage: c.stage, level: c.level, title: c.title}; };

export async function friendsApi(req, env, user, clock = Date.now()) {
  if (!user?.userId) return reply({}, 401);
  if (req.headers.get('x-game') !== 'v1' || (req.headers.get('sec-fetch-site') || 'same-origin') !== 'same-origin') return reply({}, 403);
  const db = env.DB, me = user.userId, now = clock;
  await schema(db);
  const code = await codeOf(db, me);
  if (!code) return reply({error: 'nocard'}, 409);                 // 先上傳名片（遊戲開啟時自動）才有道友碼
  if (req.method === 'GET') {
    const list = (sql) => db.prepare(sql).bind(me).all().then((r) => (r.results || []).map(brief));
    return reply({code,
      friends: await list(`SELECT owner, card, code FROM cards WHERE owner IN (${FRIENDS_OF})`),
      incoming: await list('SELECT c.owner, c.card, c.code FROM friend f JOIN cards c ON c.owner=f.from_user WHERE f.to_user=? AND f.ok=0'),
      outgoing: await list('SELECT c.owner, c.card, c.code FROM friend f JOIN cards c ON c.owner=f.to_user WHERE f.from_user=? AND f.ok=0')});
  }
  if (req.method !== 'POST' || Number(req.headers.get('content-length')) > 2048) return reply({}, 400);
  const body = await req.json().catch(() => null) || {}, t = await who(db, body.code);
  if (!t) return reply({error: 'notfound'}, 404);
  if (t.owner === me) return reply({error: 'self'}, 400);
  if (body.action === 'add' || body.action === 'accept') {
    const n = await db.prepare('SELECT COUNT(*) AS n FROM friend WHERE from_user=?').bind(me).first();
    if (n.n >= MAX) return reply({error: 'full'}, 429);
    const back = await db.prepare('SELECT ok FROM friend WHERE from_user=? AND to_user=?').bind(t.owner, me).first();
    if (body.action === 'accept' && !back) return reply({error: 'norequest'}, 404);
    if (back) {   // 對方已邀請過我 → 直接成為好友
      await db.batch([
        db.prepare('UPDATE friend SET ok=1 WHERE from_user=? AND to_user=?').bind(t.owner, me),
        db.prepare('INSERT INTO friend VALUES (?,?,1,?) ON CONFLICT(from_user, to_user) DO UPDATE SET ok=1').bind(me, t.owner, now)
      ]);
      return reply({friends: true});
    }
    await db.prepare('INSERT OR IGNORE INTO friend VALUES (?,?,0,?)').bind(me, t.owner, now).run();
    return reply({requested: true});
  }
  if (body.action === 'decline' || body.action === 'remove' || body.action === 'cancel') {
    await db.batch([
      db.prepare('DELETE FROM friend WHERE from_user=? AND to_user=?').bind(t.owner, me),
      db.prepare('DELETE FROM friend WHERE from_user=? AND to_user=?').bind(me, t.owner)
    ]);
    return reply({ok: true});
  }
  return reply({}, 400);
}
