// 異獸入侵：伺服器排程派發。沿用 V13 已實測的無載荷 Web Push（push-test.mjs 的 send / target）。
// 事件先寫入 D1，再推播；通知只是叫醒，SW 與遊戲都從 GET /api/invasion 取回事件。
// 獎懲由遊戲端以事件 ID 冪等套用（Core.apply.invade 拒絕同一 ID），重送、多裝置、重複點擊都不會重複計算。
import {target, send} from './push-test.mjs';

export const MINUTES = 30;              // 須與 public/core.js 的 INVADE.minutes 一致（tests/invasion.mjs 檢查）
export const TZ = 8 * 3600e3;           // 臺灣時間
export const SHIELD_MAX = 9 * 864e5;    // 宗門大陣最多預存 9 天（須與 core.js SHIELD.max 一致）
const MAX_SUBS = 5;                     // 每個帳號最多保存 5 台裝置

const made = new WeakSet();
export async function schema(db) {
  if (made.has(db)) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS inv_pref (owner TEXT PRIMARY KEY, enabled INTEGER NOT NULL, freq INTEGER NOT NULL, next_at INTEGER, updated INTEGER, shield_until INTEGER, since INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS inv_sub (endpoint TEXT PRIMARY KEY, owner TEXT NOT NULL, created INTEGER, last_status INTEGER, fails INTEGER DEFAULT 0)'),
    db.prepare('CREATE INDEX IF NOT EXISTS inv_sub_owner ON inv_sub(owner)'),
    db.prepare('CREATE TABLE IF NOT EXISTS inv_event (id TEXT PRIMARY KEY, owner TEXT NOT NULL, at INTEGER NOT NULL, deadline INTEGER NOT NULL, sent INTEGER DEFAULT 0, delivered INTEGER DEFAULT 0)'),
    db.prepare('CREATE INDEX IF NOT EXISTS inv_event_owner ON inv_event(owner, at)'),
    db.prepare('CREATE TABLE IF NOT EXISTS inv_meta (k TEXT PRIMARY KEY, v INTEGER)')
  ]);
  // 舊表補欄位（宗門大陣）；已有欄位時會失敗，忽略即可
  for (const col of ['shield_until INTEGER', 'since INTEGER']) try { await db.prepare('ALTER TABLE inv_pref ADD COLUMN ' + col).run(); } catch {}
  made.add(db);
}

// ── 全服異獸入侵（2026-12-29 使用者確認）──
// 全服只有一個「下次入侵時間」（inv_meta 的 next）。站主當天第一次開遊戲且尚未排定時，排在 2–26 小時後；
// 站主每答對一題延後 2–5 分鐘（答錯不延後），最多延到排定當下的 48 小時後；23:00–08:00 不派，順延到 08:00 後一小時內。
// 外部 Cron 與玩家的請求（心跳每 60 秒）都會順手 tick，時間到就派給所有開啟異獸入侵、且沒開宗門大陣的玩家。
export const BASE = [2, 26];            // 小時
export const PER = [2, 5];              // 每答對一題延後的分鐘
export const CAP = 48 * 3600e3;         // 延後上限（自排定當下起算）
export const NIGHT = [23, 8];           // 夜間不派
const isOwner = (env, user) => !!user?.email && user.email.trim().toLowerCase() === env.GAME_OWNER_EMAIL?.trim().toLowerCase();
// 夜間保護：落在 23:00–08:00 的時間，改到 08:00 後一小時內
export function dayTime(t, rnd = Math.random) {
  const h = new Date(t + TZ).getUTCHours();
  if (h < NIGHT[0] && h >= NIGHT[1]) return t;
  const day0 = Math.floor((t + TZ) / 864e5) * 864e5 - TZ, morning = day0 + (h >= NIGHT[0] ? 864e5 : 0) + NIGHT[1] * 3600e3;
  return Math.floor(morning + rnd() * 3600e3);
}
async function meta(db, k) { return (await db.prepare('SELECT v FROM inv_meta WHERE k=?').bind(k).first())?.v ?? null; }
async function setMeta(db, k, v) { await db.prepare('INSERT INTO inv_meta VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, v).run(); }
// 站主開遊戲時呼叫：還沒排定就排一次
export async function plan(db, now, rnd = Math.random) {
  if (await meta(db, 'next')) return false;
  const anchor = now, t = dayTime(now + (BASE[0] + rnd() * (BASE[1] - BASE[0])) * 3600e3, rnd);
  await setMeta(db, 'anchor', anchor);
  await setMeta(db, 'next', t);
  return true;
}
// 站主答對 n 題：延後
export async function delay(db, n, rnd = Math.random) {
  const next = await meta(db, 'next'), anchor = await meta(db, 'anchor') || next;
  if (!next || !(n > 0)) return next;
  let add = 0;
  for (let i = 0; i < Math.min(n, 500); i++) add += (PER[0] + rnd() * (PER[1] - PER[0])) * 60e3;
  const t = dayTime(Math.min(next + add, anchor + CAP), rnd);
  // 只在沒被其他請求改動時寫入（避免和派發同時發生）
  await db.prepare('UPDATE inv_meta SET v=? WHERE k=\'next\' AND v=?').bind(t, next).run();
  return t;
}

const reply = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
const newId = () => 'inv-' + Date.now().toString(36) + '-' + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);

// 遊戲與 SW 共用的 API。GET 回傳設定與最近一次入侵；POST {action:on|off|shield|answered}
export async function invasionApi(req, env, user, waitUntil, clock = Date.now()) {
  if (!user?.userId) return reply({}, 401);
  if (req.headers.get('x-game') !== 'v1' || (req.headers.get('sec-fetch-site') || 'same-origin') !== 'same-origin') return reply({}, 403);
  const db = env.DB, owner = user.userId, now = clock, boss = isOwner(env, user);
  await schema(db);
  if (req.method === 'GET') {
    if (boss) await plan(db, now);                                                // 站主開遊戲：還沒排定就排
    if (waitUntil) waitUntil(tick(env, now).catch(() => {}));
    const pref = await db.prepare('SELECT enabled, shield_until, since FROM inv_pref WHERE owner=?').bind(owner).first();
    const subs = await db.prepare('SELECT COUNT(*) AS n FROM inv_sub WHERE owner=?').bind(owner).first();
    // 全服事件（owner='*'）：只給開啟中的玩家，且只算開啟之後、不在大陣期間的
    const ev = pref?.enabled ? await db.prepare('SELECT id, at, deadline FROM inv_event WHERE owner=\'*\' AND at<=? AND at>=? ORDER BY at DESC LIMIT 1').bind(now, pref.since || 0).first() : null;
    const shielded = ev && pref.shield_until && ev.at <= pref.shield_until;
    return reply({enabled: !!pref?.enabled, devices: subs?.n || 0, shield_until: pref?.shield_until || 0, latest: shielded ? null : ev || null, now, minutes: MINUTES, ...boss ? {next: await meta(db, 'next')} : {}});
  }
  if (req.method !== 'POST' || Number(req.headers.get('content-length')) > 4096) return reply({}, 400);
  const body = await req.json().catch(() => null) || {};
  if (body.action === 'answered') {
    // 遊戲回報答對題數；只有站主的會延後全服入侵
    const n = Number.isInteger(body.n) && body.n > 0 && body.n <= 200 ? body.n : 0;
    if (!boss || !n) return reply({ok: true});
    return reply({ok: true, next: await delay(db, n)});
  }
  if (body.action === 'on') {
    const url = target(body.endpoint);
    if (!url) return reply({}, 400);
    if (!env.VAPID_JWK) return reply({}, 503);
    await db.prepare('INSERT INTO inv_sub (endpoint, owner, created, fails) VALUES (?,?,?,0) ON CONFLICT(endpoint) DO UPDATE SET owner=excluded.owner, fails=0').bind(url.href, owner, now).run();
    await db.prepare('DELETE FROM inv_sub WHERE owner=? AND endpoint NOT IN (SELECT endpoint FROM inv_sub WHERE owner=? ORDER BY created DESC LIMIT ?)').bind(owner, owner, MAX_SUBS).run();
    // since：開啟的時間；之前的入侵不追溯
    await db.prepare('INSERT INTO inv_pref (owner, enabled, freq, next_at, updated, since) VALUES (?,1,1,NULL,?,?) ON CONFLICT(owner) DO UPDATE SET since=CASE WHEN inv_pref.enabled=1 THEN inv_pref.since ELSE excluded.since END, enabled=1, updated=excluded.updated').bind(owner, now, now).run();
    return reply({enabled: true});
  }
  if (body.action === 'freq') return reply({ok: true});      // 舊版按鈕：全服共用後不再有個人頻率
  if (body.action === 'shield') {
    // 宗門大陣：遊戲端扣過靈石後告知期限；伺服器只延長、不縮短，期間不派發
    const until = body.until;
    if (!Number.isSafeInteger(until) || until <= now || until > now + SHIELD_MAX + 3600e3) return reply({}, 400);
    await db.prepare('INSERT INTO inv_pref (owner, enabled, freq, next_at, updated, shield_until) VALUES (?,0,1,NULL,?,?) ON CONFLICT(owner) DO UPDATE SET shield_until=MAX(COALESCE(inv_pref.shield_until,0), excluded.shield_until), updated=excluded.updated').bind(owner, now, until).run();
    return reply({shield_until: until});
  }
  if (body.action === 'off') {
    // 關閉：不再收到入侵；若這個帳號也沒開尬廣，才刪除裝置訂閱。已派出的入侵仍照時限結算。
    await db.prepare('UPDATE inv_pref SET enabled=0, next_at=NULL, updated=? WHERE owner=?').bind(now, owner).run();
    let keep = null;
    try { keep = await db.prepare('SELECT 1 AS k FROM news_pref WHERE owner=? AND COALESCE(enabled,1)=1').bind(owner).first(); } catch {}
    if (!keep) await db.prepare('DELETE FROM inv_sub WHERE owner=?').bind(owner).run();
    return reply({enabled: false});
  }
  return reply({}, 400);
}

// 派發：時間到就建立一個全服事件並推播。可由任何請求、Cron 或受保護的 tick 端點呼叫；重複呼叫是安全的。
export async function tick(env, now = Date.now(), post = fetch) {
  // 即使排程中斷後補派，也不得在臺灣夜間發送。保留 next 供早上再檢查。
  const hour = new Date(now + TZ).getUTCHours();
  if (hour >= NIGHT[0] || hour < NIGHT[1]) return {sent: 0, quiet: true};
  const db = env.DB;
  if (!db || !env.VAPID_JWK) return {sent: 0};
  await schema(db);
  const lock = await db.prepare('INSERT INTO inv_meta VALUES (\'tick\', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v WHERE inv_meta.v<=?').bind(now, now - 50e3).run();
  if (!lock.meta.changes) return {sent: 0, skipped: true};
  const next = await meta(db, 'next');
  if (!next || next > now) return {sent: 0};
  // 搶下這次（清掉 next），搶到的才派發；排程與玩家心跳共用同一把鎖
  const claim = await db.prepare('DELETE FROM inv_meta WHERE k=\'next\' AND v=?').bind(next).run();
  if (!claim.meta.changes) return {sent: 0};
  const id = newId();
  await db.prepare('INSERT INTO inv_event (id, owner, at, deadline) VALUES (?,?,?,?)').bind(id, '*', now, now + MINUTES * 60e3).run();
  const subs = (await db.prepare('SELECT s.endpoint, s.fails FROM inv_sub s JOIN inv_pref p ON p.owner=s.owner WHERE p.enabled=1 AND COALESCE(p.shield_until,0)<? LIMIT 500').bind(now).all()).results || [];
  const jwk = JSON.parse(env.VAPID_JWK);
  let ok = 0;
  await Promise.all(subs.map(async (sub) => {
    const url = target(sub.endpoint);
    let status = -1;
    if (url) try { status = await send(url, jwk, post); } catch {}
    if (status >= 200 && status < 300) ok++;
    if (status === 404 || status === 410 || !url) await db.prepare('DELETE FROM inv_sub WHERE endpoint=?').bind(sub.endpoint).run();
    else await db.prepare('UPDATE inv_sub SET last_status=?, fails=? WHERE endpoint=?').bind(status, status >= 200 && status < 300 ? 0 : (sub.fails || 0) + 1, sub.endpoint).run();
  }));
  await db.prepare('UPDATE inv_event SET sent=?, delivered=? WHERE id=?').bind(subs.length, ok, id).run();
  await db.prepare('DELETE FROM inv_event WHERE at<?').bind(now - 30 * 864e5).run();
  return {sent: 1, id, devices: subs.length};
}

// 外部排程器用（例如 Sites 不支援 Cron 時）：需 secret INV_TICK_KEY，且以常數時間比較
export async function tickApi(req, env) {
  const key = env.INV_TICK_KEY, got = req.headers.get('x-tick-key') || '';
  if (!key || req.method !== 'POST' || got.length !== key.length) return reply({}, 403);
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ got.charCodeAt(i);
  if (diff) return reply({}, 403);
  return reply(await tick(env));
}
