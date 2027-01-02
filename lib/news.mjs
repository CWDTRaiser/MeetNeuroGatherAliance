// 尬廣（突破公告）：發布時立即以無載荷 Web Push 叫醒其他玩家的裝置，不需要排程。
// 裝置訂閱共用異獸入侵的 inv_sub 表；SW 被叫醒後向 GET /api/news?wake=1 取回最新一則再顯示。
// 獎勵在各自存檔以操作冪等套用：恭喜者 apply.cheer、被恭喜者 apply.cheered（依恭喜人數補差額）。
import {target, send} from './push-test.mjs';
import {schema as invSchema} from './invasion.mjs';
import {nameOf} from './board.mjs';
import {schema as friendSchema, FRIENDS_OF} from './friends.mjs';
import {dmWake, pushTo} from './dm.mjs';
export const CHANNELS = ['world', 'sect', 'friend'];   // 神峰傳音（世界）、宗門傳音、好友傳音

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
    // kind：ask＝題目求助（qid 為題號；channel 可為 link＝只有拿到網址的人看得到）
    // kind：realm＝突破公告（level 2–8）；msg＝站主傳音（level 為 NULL，不受每境界一次限制）
    db.prepare('CREATE TABLE IF NOT EXISTS news (id TEXT PRIMARY KEY, author TEXT NOT NULL, level INTEGER, name TEXT NOT NULL, pronoun TEXT NOT NULL, created INTEGER NOT NULL, sent INTEGER DEFAULT 0, delivered INTEGER DEFAULT 0, kind TEXT NOT NULL DEFAULT \'realm\', text TEXT, channel TEXT NOT NULL DEFAULT \'world\', scope TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS news_reply (news_id TEXT NOT NULL, from_user TEXT NOT NULL, from_name TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS news_reply_id ON news_reply(news_id, created)'),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS news_once ON news(author, level)'),   // 每人每境界一次
    db.prepare('CREATE INDEX IF NOT EXISTS news_created ON news(created)'),
    db.prepare('CREATE TABLE IF NOT EXISTS news_cheer (news_id TEXT NOT NULL, from_user TEXT NOT NULL, from_name TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (news_id, from_user))'),
    db.prepare('CREATE TABLE IF NOT EXISTS news_pref (owner TEXT PRIMARY KEY, enabled INTEGER NOT NULL)')
  ]);
  for (const col of ["kind TEXT NOT NULL DEFAULT 'realm'", 'text TEXT', "channel TEXT NOT NULL DEFAULT 'world'", 'scope TEXT', 'qid TEXT']) try { await db.prepare('ALTER TABLE news ADD COLUMN ' + col).run(); } catch {}
  await friendSchema(db);
  made.add(db);
}
// 顯示名稱一律用作者目前名片上的道號（改名後舊訊息也跟著改）；沒有名片才用發文當時的名字
export async function namesOf(db, owners) {
  const ids = [...new Set(owners.filter(Boolean))], out = new Map();
  for (let i = 0; i < ids.length; i += 80) {
    const part = ids.slice(i, i + 80);
    const rows = (await db.prepare(`SELECT owner, card FROM cards WHERE owner IN (${part.map(() => '?').join(',')})`).bind(...part).all()).results || [];
    for (const r of rows) { try { const n = JSON.parse(r.card).name; if (n) out.set(r.owner, n); } catch {} }
  }
  return out;
}
// 我看得到的訊息：世界頻、我目前宗門的宗門頻、我與好友的好友頻
async function sectOf(db, me) { return (await db.prepare('SELECT sect FROM cards WHERE owner=?').bind(me).first())?.sect || ''; }
const VISIBLE = `(channel='world' OR (channel='sect' AND scope<>'' AND scope=?) OR (channel='friend' AND (author=? OR author IN (${FRIENDS_OF}))))`;

// 推給開啟尬廣的其他玩家裝置（預設開啟，關掉的人不推；作者自己的裝置不推）
export async function broadcast(env, id, author, post = fetch, channel = 'world', scope = '') {
  const db = env.DB, jwk = JSON.parse(env.VAPID_JWK);
  // 收件人：世界頻＝所有人；宗門頻＝同宗門；好友頻＝作者的好友
  const who = channel === 'sect' ? ' AND s.owner IN (SELECT owner FROM cards WHERE sect=?)' : channel === 'friend' ? ` AND s.owner IN (${FRIENDS_OF})` : '';
  const args = channel === 'sect' ? [author, scope, MAX_PUSH] : channel === 'friend' ? [author, author, MAX_PUSH] : [author, MAX_PUSH];
  const subs = (await db.prepare(`SELECT s.endpoint FROM inv_sub s LEFT JOIN news_pref p ON p.owner=s.owner WHERE s.owner<>? AND COALESCE(p.enabled,1)=1${who} LIMIT ?`).bind(...args).all()).results || [];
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
    if (url.searchParams.get('ask')) {
      // 從分享網址打開的求助題目
      const x = await db.prepare(`SELECT id, author, qid, name, text, channel, created FROM news WHERE id=? AND kind='ask' AND created>? AND (channel='link' OR ${VISIBLE})`).bind(url.searchParams.get('ask').slice(0, 60), now - KEEP, await sectOf(db, me), me, me).first();
      if (!x) return reply({}, 404);
      return reply({id: x.id, qid: x.qid, name: (await namesOf(db, [x.author])).get(x.author) || x.name, text: x.text, channel: x.channel, mine: x.author === me});
    }
    if (url.searchParams.get('wake')) {
      // SW 用：最近 30 分鐘內別人發的最新一則
      const x = await db.prepare(`SELECT id, author, kind, channel, level, name, pronoun, text, created FROM news WHERE author<>? AND created>? AND ${VISIBLE} ORDER BY created DESC LIMIT 1`).bind(me, now - WAKE, await sectOf(db, me), me, me).first();
      if (x) { x.name = (await namesOf(db, [x.author])).get(x.author) || x.name; delete x.author; }
      let dm = null;
      try { dm = await dmWake(db, me, now); } catch {}
      // 我的求助有人回覆
      const h = await db.prepare("SELECT r.news_id AS id, r.from_user, r.from_name, r.text, r.created FROM news_reply r JOIN news n ON n.id=r.news_id WHERE n.author=? AND n.kind='ask' AND r.from_user<>? AND r.created>? ORDER BY r.created DESC LIMIT 1").bind(me, me, now - WAKE).first();
      const helped = h ? {id: h.id, name: (await namesOf(db, [h.from_user])).get(h.from_user) || h.from_name, text: h.text, created: h.created} : null;
      return reply({latest: x || null, dm, helped, now});
    }
    const mySect = await sectOf(db, me);
    const rows = (await db.prepare(`SELECT id, author, kind, channel, level, name, pronoun, text, created, qid FROM news WHERE created>? AND (${VISIBLE} OR (channel='link' AND author=?)) ORDER BY created DESC LIMIT 90`).bind(now - KEEP, mySect, me, me, me).all()).results || [];
    const ids = rows.map((r) => r.id), cheers = ids.length ? (await db.prepare(`SELECT news_id, from_user, from_name FROM news_cheer WHERE news_id IN (${ids.map(() => '?').join(',')}) ORDER BY created`).bind(...ids).all()).results || [] : [];
    const replies = ids.length ? (await db.prepare(`SELECT rowid AS rid, news_id, from_user, from_name, text, created FROM news_reply WHERE news_id IN (${ids.map(() => '?').join(',')}) ORDER BY created`).bind(...ids).all()).results || [] : [];
    const pref = await db.prepare('SELECT enabled FROM news_pref WHERE owner=?').bind(me).first();
    const devices = await db.prepare('SELECT COUNT(*) AS n FROM inv_sub WHERE owner=?').bind(me).first();
    const nm = await namesOf(db, [...rows.map((r) => r.author), ...cheers.map((x) => x.from_user), ...replies.map((x) => x.from_user)]);
    const owner = isOwner(env, user), name = (u, old) => nm.get(u) || old;
    const items = rows.map((r) => {
      const c = cheers.filter((x) => x.news_id === r.id), mine = r.author === me;
      // 作者身分不外流：只回傳 mine 與恭喜者道號
      return {id: r.id, kind: r.kind || 'realm', channel: r.channel || 'world', level: r.level, name: name(r.author, r.name), pronoun: r.pronoun, text: r.text || '', qid: r.qid || undefined, created: r.created, mine, canDelete: mine || owner, replies: replies.filter((x) => x.news_id === r.id).slice(-30).map((x) => ({rid: x.rid, name: name(x.from_user, x.from_name), text: x.text, created: x.created, canDelete: x.from_user === me || owner})), cheers: c.length, cheered: c.some((x) => x.from_user === me), from: mine ? c.map((x) => name(x.from_user, x.from_name)) : undefined};
    });
    const posted = (await db.prepare('SELECT level FROM news WHERE author=? AND level IS NOT NULL').bind(me).all()).results?.map((r) => r.level) || [];
    return reply({items, posted, sect: mySect, enabled: pref ? !!pref.enabled : true, devices: devices?.n || 0, owner: isOwner(env, user), now});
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
    // 傳音：世界頻人人可發，只有站主發的會推播給所有人；宗門頻推給同宗門；好友頻推給好友
    const channel = CHANNELS.includes(body.channel) ? body.channel : 'world', owner = isOwner(env, user);
    const text = clean(body.text, 120);
    if (!text) return reply({}, 400);
    const scope = channel === 'sect' ? await sectOf(db, me) : '';
    if (channel === 'sect' && !scope) return reply({error: 'nosect'}, 400);
    const recent = await db.prepare('SELECT COUNT(*) AS n FROM news WHERE author=? AND created>?').bind(me, now - 60e3).first();
    if (!owner && recent.n >= 5) return reply({error: 'slow'}, 429);     // 每分鐘最多 5 則
    const id = newId();
    await db.prepare('INSERT INTO news (id, author, level, name, pronoun, created, kind, text, channel, scope) VALUES (?,?,NULL,?,?,?,\'msg\',?,?,?)').bind(id, me, clean(body.name, 32) || await nameOf(db, me) || '道友', '她', now, text, channel, scope).run();
    const push = env.VAPID_JWK && (channel !== 'world' || owner);
    const job = push ? broadcast(env, id, me, post, channel, scope).catch(() => {}) : Promise.resolve();
    if (waitUntil) waitUntil(job); else await job;
    return reply({id});
  }
  if (body.action === 'ask') {
    // 題目求助：世界頻、宗門頻，或只給網址。同一題同一頻道一天一則
    const channel = ['world', 'sect', 'link'].includes(body.channel) ? body.channel : '', owner = isOwner(env, user);
    if (!channel || typeof body.qid !== 'string' || !/^[a-z0-9-]{2,24}$/i.test(body.qid)) return reply({}, 400);
    const scope = channel === 'sect' ? await sectOf(db, me) : '';
    if (channel === 'sect' && !scope) return reply({error: 'nosect'}, 400);
    const old = await db.prepare("SELECT id FROM news WHERE author=? AND kind='ask' AND channel=? AND qid=? AND created>? AND COALESCE(scope,'')=?").bind(me, channel, body.qid, now - 864e5, scope).first();
    if (old) return reply({id: old.id, dup: true});
    const recent = await db.prepare('SELECT COUNT(*) AS n FROM news WHERE author=? AND created>?').bind(me, now - 60e3).first();
    if (!owner && recent.n >= 5) return reply({error: 'slow'}, 429);
    const id = newId();
    await db.prepare("INSERT INTO news (id, author, level, name, pronoun, created, kind, text, channel, scope, qid) VALUES (?,?,NULL,?,?,?,'ask',?,?,?,?)").bind(id, me, await nameOf(db, me) || clean(body.name, 32) || '道友', '她', now, clean(body.text, 100) || '這題我不會，請幫我看看。', channel, scope, body.qid).run();
    const job = env.VAPID_JWK && (channel === 'sect' || channel === 'world' && owner) ? broadcast(env, id, me, post, channel, scope).catch(() => {}) : Promise.resolve();
    if (waitUntil) waitUntil(job); else await job;
    return reply({id});
  }
  if (body.action === 'delete') {
    // 刪除貼文：作者本人或站主；連同讚與回覆一起刪
    const x = typeof body.id === 'string' && await db.prepare('SELECT author FROM news WHERE id=?').bind(body.id).first();
    if (!x) return reply({}, 404);
    if (x.author !== me && !isOwner(env, user)) return reply({}, 403);
    await db.batch([
      db.prepare('DELETE FROM news_cheer WHERE news_id=?').bind(body.id),
      db.prepare('DELETE FROM news_reply WHERE news_id=?').bind(body.id),
      db.prepare('DELETE FROM news WHERE id=?').bind(body.id)
    ]);
    return reply({ok: true});
  }
  if (body.action === 'unreply') {
    const x = Number.isSafeInteger(body.rid) && await db.prepare('SELECT from_user FROM news_reply WHERE rowid=?').bind(body.rid).first();
    if (!x) return reply({}, 404);
    if (x.from_user !== me && !isOwner(env, user)) return reply({}, 403);
    await db.prepare('DELETE FROM news_reply WHERE rowid=?').bind(body.rid).run();
    return reply({ok: true});
  }
  if (body.action === 'reply') {
    const x = typeof body.id === 'string' && await db.prepare(`SELECT author, kind, created FROM news WHERE id=? AND (channel='link' OR ${VISIBLE})`).bind(body.id, await sectOf(db, me), me, me).first();
    const isAsk = x?.kind === 'ask', pick = isAsk && Number.isInteger(body.pick) && body.pick >= 0 && body.pick <= 9 ? '我選 ' + String.fromCharCode(65 + body.pick) + '。' : '';
    const text = pick + clean(body.text, isAsk ? 300 : 100);
    if (!x || now - x.created > KEEP) return reply({}, 404);
    if (!text) return reply({}, 400);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM news_reply WHERE news_id=? AND from_user=?').bind(body.id, me).first();
    if (n.n >= 20) return reply({}, 429);
    await db.prepare('INSERT INTO news_reply VALUES (?,?,?,?,?)').bind(body.id, me, clean(body.name, 32) || await nameOf(db, me) || '道友', text, now).run();
    if (isAsk && x.author !== me && env.VAPID_JWK) {   // 有人幫忙：通知求助的人
      const job = pushTo(env, x.author, post).catch(() => {});
      if (waitUntil) waitUntil(job); else await job;
    }
    return reply({ok: true});
  }
  if (body.action === 'cheer') {
    const x = typeof body.id === 'string' && await db.prepare(`SELECT author, created FROM news WHERE id=? AND ${VISIBLE}`).bind(body.id, await sectOf(db, me), me, me).first();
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
