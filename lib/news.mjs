// 尬廣（突破公告）：發布時立即以無載荷 Web Push 叫醒其他玩家的裝置，不需要排程。
// 裝置訂閱共用異獸入侵的 inv_sub 表；SW 被叫醒後向 GET /api/news?wake=1 取回最新一則再顯示。
// 獎勵在各自存檔以操作冪等套用：恭喜者 apply.cheer、被恭喜者 apply.cheered（依恭喜人數補差額）。
import {target, send} from './push-test.mjs';
import {schema as invSchema} from './invasion.mjs';
import {nameOf} from './board.mjs';

export const LEVELS = [2, 3, 4, 5, 6, 7, 8];   // 築基至飛升（public/news.json 的鍵）
const KEEP = 14 * 864e5, WAKE = 30 * 60e3, MAX_PUSH = 200;
export const isOwner = (env, user) => !!user?.email && user.email.trim().toLowerCase() === env.GAME_OWNER_EMAIL?.trim().toLowerCase();
const reply = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
const clean = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n) : '';
const newId = () => 'news-' + Date.now().toString(36) + '-' + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);

const made = new WeakSet();
export async function schema(db) {
  if (made.has(db)) return;
  await invSchema(db);
  await db.batch([
    // kind：realm＝突破公告（level 2–8）；msg＝站主傳音（level 為 NULL，不受每境界一次限制）
    db.prepare('CREATE TABLE IF NOT EXISTS news (id TEXT PRIMARY KEY, author TEXT NOT NULL, level INTEGER, name TEXT NOT NULL, pronoun TEXT NOT NULL, created INTEGER NOT NULL, sent INTEGER DEFAULT 0, delivered INTEGER DEFAULT 0, kind TEXT NOT NULL DEFAULT \'realm\', text TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS news_reply (news_id TEXT NOT NULL, from_user TEXT NOT NULL, from_name TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS news_reply_id ON news_reply(news_id, created)'),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS news_once ON news(author, level)'),   // 每人每境界一次
    db.prepare('CREATE INDEX IF NOT EXISTS news_created ON news(created)'),
    db.prepare('CREATE TABLE IF NOT EXISTS news_cheer (news_id TEXT NOT NULL, from_user TEXT NOT NULL, from_name TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (news_id, from_user))'),
    db.prepare('CREATE TABLE IF NOT EXISTS news_pref (owner TEXT PRIMARY KEY, enabled INTEGER NOT NULL)')
  ]);
  made.add(db);
}

// 推給開啟尬廣的其他玩家裝置（預設開啟，關掉的人不推；作者自己的裝置不推）
export async function broadcast(env, id, author, post = fetch) {
  const db = env.DB, jwk = JSON.parse(env.VAPID_JWK);
  const subs = (await db.prepare('SELECT s.endpoint FROM inv_sub s LEFT JOIN news_pref p ON p.owner=s.owner WHERE s.owner<>? AND COALESCE(p.enabled,1)=1 LIMIT ?').bind(author, MAX_PUSH).all()).results || [];
  let ok = 0;
  await Promise.all(subs.map(async ({endpoint}) => {
    const url = target(endpoint);
    let status = -1;
    if (url) try { status = await send(url, jwk, post); } catch {}
    if (status >= 200 && status < 300) ok++;
    if (status === 404 || status === 410 || !url) await db.prepare('DELETE FROM inv_sub WHERE endpoint=?').bind(endpoint).run();
  }));
  await db.prepare('UPDATE news SET sent=?, delivered=? WHERE id=?').bind(subs.length, ok, id).run();
  return {sent: subs.length, delivered: ok};
}

export async function newsApi(req, env, user, waitUntil, clock = Date.now(), post = fetch) {
  if (!user?.userId) return reply({}, 401);
  if (req.headers.get('x-game') !== 'v1' || (req.headers.get('sec-fetch-site') || 'same-origin') !== 'same-origin') return reply({}, 403);
  const db = env.DB, me = user.userId, now = clock;
  await schema(db);
  if (req.method === 'GET') {
    const url = new URL(req.url);
    if (url.searchParams.get('wake')) {
      // SW 用：最近 30 分鐘內別人發的最新一則
      const x = await db.prepare('SELECT id, kind, level, name, pronoun, text, created FROM news WHERE author<>? AND created>? ORDER BY created DESC LIMIT 1').bind(me, now - WAKE).first();
      return reply({latest: x || null, now});
    }
    const rows = (await db.prepare('SELECT id, author, kind, level, name, pronoun, text, created FROM news WHERE created>? ORDER BY created DESC LIMIT 30').bind(now - KEEP).all()).results || [];
    const ids = rows.map((r) => r.id), cheers = ids.length ? (await db.prepare(`SELECT news_id, from_user, from_name FROM news_cheer WHERE news_id IN (${ids.map(() => '?').join(',')}) ORDER BY created`).bind(...ids).all()).results || [] : [];
    const replies = ids.length ? (await db.prepare(`SELECT news_id, from_name, text, created FROM news_reply WHERE news_id IN (${ids.map(() => '?').join(',')}) ORDER BY created`).bind(...ids).all()).results || [] : [];
    const pref = await db.prepare('SELECT enabled FROM news_pref WHERE owner=?').bind(me).first();
    const devices = await db.prepare('SELECT COUNT(*) AS n FROM inv_sub WHERE owner=?').bind(me).first();
    const items = rows.map((r) => {
      const c = cheers.filter((x) => x.news_id === r.id), mine = r.author === me;
      // 作者身分不外流：只回傳 mine 與恭喜者道號
      return {id: r.id, kind: r.kind || 'realm', level: r.level, name: r.name, pronoun: r.pronoun, text: r.text || '', created: r.created, mine, replies: replies.filter((x) => x.news_id === r.id).slice(-30).map((x) => ({name: x.from_name, text: x.text, created: x.created})), cheers: c.length, cheered: c.some((x) => x.from_user === me), from: mine ? c.map((x) => x.from_name) : undefined};
    });
    const posted = (await db.prepare('SELECT level FROM news WHERE author=? AND level IS NOT NULL').bind(me).all()).results?.map((r) => r.level) || [];
    return reply({items, posted, enabled: pref ? !!pref.enabled : true, devices: devices?.n || 0, owner: isOwner(env, user), now});
  }
  if (req.method !== 'POST' || Number(req.headers.get('content-length')) > 4096) return reply({}, 400);
  const body = await req.json().catch(() => null) || {};
  if (body.action === 'publish') {
    const level = body.level, name = clean(body.name, 32), pronoun = body.pronoun === '他' ? '他' : '她';
    if (!LEVELS.includes(level) || !name) return reply({}, 400);
    const id = newId();
    const r = await db.prepare('INSERT OR IGNORE INTO news (id, author, level, name, pronoun, created) VALUES (?,?,?,?,?,?)').bind(id, me, level, name, pronoun, now).run();
    if (!r.meta.changes) return reply({error: 'posted'}, 409);
    const job = env.VAPID_JWK ? broadcast(env, id, me, post).catch(() => {}) : Promise.resolve();
    if (waitUntil) waitUntil(job); else await job;
    await db.prepare('DELETE FROM news WHERE created<?').bind(now - 90 * 864e5).run();
    return reply({id});
  }
  if (body.action === 'message') {
    // 站主傳音：開發人員頁輸入訊息，立即推給所有開啟尬廣的玩家
    if (!isOwner(env, user)) return reply({}, 403);
    const text = clean(body.text, 120);
    if (!text) return reply({}, 400);
    const id = newId();
    await db.prepare('INSERT INTO news (id, author, level, name, pronoun, created, kind, text) VALUES (?,?,NULL,?,?,?,\'msg\',?)').bind(id, me, clean(body.name, 32) || '站主', '她', now, text).run();
    const job = env.VAPID_JWK ? broadcast(env, id, me, post).catch(() => {}) : Promise.resolve();
    if (waitUntil) waitUntil(job); else await job;
    return reply({id});
  }
  if (body.action === 'reply') {
    const x = typeof body.id === 'string' && await db.prepare('SELECT created FROM news WHERE id=?').bind(body.id).first();
    const text = clean(body.text, 100);
    if (!x || now - x.created > KEEP) return reply({}, 404);
    if (!text) return reply({}, 400);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM news_reply WHERE news_id=? AND from_user=?').bind(body.id, me).first();
    if (n.n >= 20) return reply({}, 429);
    await db.prepare('INSERT INTO news_reply VALUES (?,?,?,?,?)').bind(body.id, me, clean(body.name, 32) || await nameOf(db, me) || '道友', text, now).run();
    return reply({ok: true});
  }
  if (body.action === 'cheer') {
    const x = typeof body.id === 'string' && await db.prepare('SELECT author, created FROM news WHERE id=?').bind(body.id).first();
    if (!x || now - x.created > KEEP) return reply({}, 404);
    if (x.author === me) return reply({error: 'self'}, 403);
    const r = await db.prepare('INSERT OR IGNORE INTO news_cheer VALUES (?,?,?,?)').bind(body.id, me, clean(body.name, 32) || await nameOf(db, me) || '道友', now).run();
    return reply({ok: true, fresh: !!r.meta.changes});
  }
  if (body.action === 'on') {
    // 這台裝置接收尬廣：登記裝置（與異獸入侵共用）並開啟
    const url = target(body.endpoint);
    if (!url) return reply({}, 400);
    if (!env.VAPID_JWK) return reply({}, 503);
    await db.prepare('INSERT INTO inv_sub (endpoint, owner, created, fails) VALUES (?,?,?,0) ON CONFLICT(endpoint) DO UPDATE SET owner=excluded.owner, fails=0').bind(url.href, me, now).run();
    await db.prepare('INSERT INTO news_pref VALUES (?,1) ON CONFLICT(owner) DO UPDATE SET enabled=1').bind(me).run();
    return reply({enabled: true});
  }
  if (body.action === 'off') {
    await db.prepare('INSERT INTO news_pref VALUES (?,0) ON CONFLICT(owner) DO UPDATE SET enabled=0').bind(me).run();
    const inv = await db.prepare('SELECT 1 AS k FROM inv_pref WHERE owner=? AND enabled=1').bind(me).first();
    if (!inv) await db.prepare('DELETE FROM inv_sub WHERE owner=?').bind(me).run();   // 兩種通知都關了才刪裝置
    return reply({enabled: false});
  }
  return reply({}, 400);
}
