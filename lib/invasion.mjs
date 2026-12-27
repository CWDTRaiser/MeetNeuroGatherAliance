// 異獸入侵：伺服器排程派發。沿用 V13 已實測的無載荷 Web Push（push-test.mjs 的 send / target）。
// 事件先寫入 D1，再推播；通知只是叫醒，SW 與遊戲都從 GET /api/invasion 取回事件。
// 獎懲由遊戲端以事件 ID 冪等套用（Core.apply.invade 拒絕同一 ID），重送、多裝置、重複點擊都不會重複計算。
import {target, send} from './push-test.mjs';

export const MINUTES = 30;              // 須與 public/core.js 的 INVADE.minutes 一致（tests/invasion.mjs 檢查）
export const TZ = 8 * 3600e3;           // 臺灣時間
export const WINDOW = [9, 22];          // 只在 09:00–22:00 派發
export const GAP = 2 * 3600e3;          // 兩次入侵至少相隔 2 小時
export const FREQS = [1, 2, 3];         // 每天幾次
export const SHIELD_MAX = 9 * 864e5;    // 宗門大陣最多預存 9 天（須與 core.js SHIELD.max 一致）
const MAX_SUBS = 5;                     // 每個帳號最多保存 5 台裝置

const made = new WeakSet();
export async function schema(db) {
  if (made.has(db)) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS inv_pref (owner TEXT PRIMARY KEY, enabled INTEGER NOT NULL, freq INTEGER NOT NULL, next_at INTEGER, updated INTEGER, shield_until INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS inv_sub (endpoint TEXT PRIMARY KEY, owner TEXT NOT NULL, created INTEGER, last_status INTEGER, fails INTEGER DEFAULT 0)'),
    db.prepare('CREATE INDEX IF NOT EXISTS inv_sub_owner ON inv_sub(owner)'),
    db.prepare('CREATE TABLE IF NOT EXISTS inv_event (id TEXT PRIMARY KEY, owner TEXT NOT NULL, at INTEGER NOT NULL, deadline INTEGER NOT NULL, sent INTEGER DEFAULT 0, delivered INTEGER DEFAULT 0)'),
    db.prepare('CREATE INDEX IF NOT EXISTS inv_event_owner ON inv_event(owner, at)'),
    db.prepare('CREATE TABLE IF NOT EXISTS inv_meta (k TEXT PRIMARY KEY, v INTEGER)')
  ]);
  // 舊表補欄位（宗門大陣）；已有欄位時會失敗，忽略即可
  try { await db.prepare('ALTER TABLE inv_pref ADD COLUMN shield_until INTEGER').run(); } catch {}
  made.add(db);
}

// 下一次入侵時間：把 09–22 時切成 freq 段，每段隨機一點；最早在 now+GAP 之後。
export function nextTime(now, freq, rnd = Math.random, afterDispatch = false) {
  const f = FREQS.includes(freq) ? freq : 1, len = (WINDOW[1] - WINDOW[0]) * 3600e3 / f;
  const day0 = Math.floor((now + TZ) / 864e5) * 864e5 - TZ;    // 臺灣今天 00:00 的 UTC 時刻
  for (let d = 0; d < 4; d++) for (let k = 0; k < f; k++) {
    const start = day0 + d * 864e5 + WINDOW[0] * 3600e3 + k * len;
    if (afterDispatch && start <= now) continue; // 已派發的時段不可重排
    if (start + len <= now + GAP) continue;
    const lo = Math.max(start, now + GAP);
    return Math.floor(lo + rnd() * (start + len - lo));
  }
  return now + 864e5;
}

const reply = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
const newId = () => 'inv-' + Date.now().toString(36) + '-' + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);

// 遊戲與 SW 共用的 API。GET 回傳設定與最近一次入侵；POST {action:on|off|freq}
export async function invasionApi(req, env, user, waitUntil, clock = Date.now()) {
  if (!user?.userId) return reply({}, 401);
  if (req.headers.get('x-game') !== 'v1' || (req.headers.get('sec-fetch-site') || 'same-origin') !== 'same-origin') return reply({}, 403);
  const db = env.DB, owner = user.userId, now = clock;
  await schema(db);
  if (waitUntil && req.method === "GET") waitUntil(tick(env, now).catch(() => {}));      // 有人打開遊戲時順手派發到期的入侵
  if (req.method === 'GET') {
    const pref = await db.prepare('SELECT enabled, freq, shield_until FROM inv_pref WHERE owner=?').bind(owner).first();
    const subs = await db.prepare('SELECT COUNT(*) AS n FROM inv_sub WHERE owner=?').bind(owner).first();
    const ev = await db.prepare('SELECT id, at, deadline FROM inv_event WHERE owner=? AND at<=? ORDER BY at DESC LIMIT 1').bind(owner, now).first();
    return reply({enabled: !!pref?.enabled, freq: pref?.freq || 1, devices: subs?.n || 0, shield_until: pref?.shield_until || 0, latest: ev || null, now, minutes: MINUTES});
  }
  if (req.method !== 'POST' || Number(req.headers.get('content-length')) > 4096) return reply({}, 400);
  const body = await req.json().catch(() => null) || {};
  if (body.action === 'on') {
    const url = target(body.endpoint), freq = FREQS.includes(body.freq) ? body.freq : 1;
    if (!url) return reply({}, 400);
    if (!env.VAPID_JWK) return reply({}, 503);
    await db.prepare('INSERT INTO inv_sub (endpoint, owner, created, fails) VALUES (?,?,?,0) ON CONFLICT(endpoint) DO UPDATE SET owner=excluded.owner, fails=0').bind(url.href, owner, now).run();
    await db.prepare('DELETE FROM inv_sub WHERE owner=? AND endpoint NOT IN (SELECT endpoint FROM inv_sub WHERE owner=? ORDER BY created DESC LIMIT ?)').bind(owner, owner, MAX_SUBS).run();
    const old = await db.prepare('SELECT enabled, next_at FROM inv_pref WHERE owner=?').bind(owner).first();
    const next = old?.enabled && old.next_at > now ? old.next_at : nextTime(now, freq);
    await db.prepare('INSERT INTO inv_pref (owner, enabled, freq, next_at, updated) VALUES (?,1,?,?,?) ON CONFLICT(owner) DO UPDATE SET enabled=1, freq=excluded.freq, next_at=excluded.next_at, updated=excluded.updated').bind(owner, freq, next, now).run();
    return reply({enabled: true, freq});
  }
  if (body.action === 'freq') {
    const freq = FREQS.includes(body.freq) ? body.freq : 0;
    if (!freq) return reply({}, 400);
    await db.prepare('UPDATE inv_pref SET freq=?, next_at=?, updated=? WHERE owner=? AND enabled=1').bind(freq, nextTime(now, freq), now, owner).run();
    return reply({freq});
  }
  if (body.action === 'shield') {
    // 宗門大陣：遊戲端扣過靈石後告知期限；伺服器只延長、不縮短，期間不派發
    const until = body.until;
    if (!Number.isSafeInteger(until) || until <= now || until > now + SHIELD_MAX + 3600e3) return reply({}, 400);
    await db.prepare('INSERT INTO inv_pref (owner, enabled, freq, next_at, updated, shield_until) VALUES (?,0,1,NULL,?,?) ON CONFLICT(owner) DO UPDATE SET shield_until=MAX(COALESCE(inv_pref.shield_until,0), excluded.shield_until), updated=excluded.updated').bind(owner, now, until).run();
    return reply({shield_until: until});
  }
  if (body.action === 'off') {
    // 關閉：停止排程；若這個帳號也沒開尬廣，才刪除裝置訂閱。已派出的入侵仍照時限結算。
    await db.prepare('UPDATE inv_pref SET enabled=0, next_at=NULL, updated=? WHERE owner=?').bind(now, owner).run();
    let keep = null;
    try { keep = await db.prepare('SELECT 1 AS k FROM news_pref WHERE owner=? AND enabled=1').bind(owner).first(); } catch {}
    if (!keep) await db.prepare('DELETE FROM inv_sub WHERE owner=?').bind(owner).run();
    return reply({enabled: false});
  }
  return reply({}, 400);
}

// 派發到期的入侵。可由 Cron Trigger、遊戲 API 請求或受保護的 tick 端點呼叫；重複呼叫是安全的。
export async function tick(env, now = Date.now(), post = fetch) {
  const db = env.DB;
  if (!db || !env.VAPID_JWK) return {sent: 0};
  await schema(db);
  // 同一分鐘只跑一次，避免多個請求同時掃描
  const lock = await db.prepare('INSERT INTO inv_meta VALUES (\'tick\', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v WHERE inv_meta.v<=?').bind(now, now - 50e3).run();
  if (!lock.meta.changes) return {sent: 0, skipped: true};
  const due = (await db.prepare('SELECT owner, freq, next_at, shield_until FROM inv_pref WHERE enabled=1 AND next_at<=? LIMIT 50').bind(now).all()).results || [];
  const jwk = JSON.parse(env.VAPID_JWK);
  let sent = 0;
  for (const p of due) {
    // 先搶下這次排程（next_at 改成下一次），搶到的才派發，保證同一時段只建立一個事件
    const guarded = p.shield_until > now;     // 大陣護山中：不派發，下一次排在大陣結束之後
    const claim = await db.prepare('UPDATE inv_pref SET next_at=? WHERE owner=? AND next_at=? AND enabled=1').bind(nextTime(guarded ? p.shield_until : now, p.freq, Math.random, !guarded && now - p.next_at <= MINUTES * 30e3), p.owner, p.next_at).run();
    if (!claim.meta.changes || guarded) continue;
    // 排程晚了超過時限（例如很久沒有 tick），就不派這次，免得一送出就已失守
    if (now - p.next_at > MINUTES * 60e3 / 2) continue;
    const id = newId();
    await db.prepare('INSERT INTO inv_event (id, owner, at, deadline) VALUES (?,?,?,?)').bind(id, p.owner, now, now + MINUTES * 60e3).run();
    const subs = (await db.prepare('SELECT endpoint, fails FROM inv_sub WHERE owner=?').bind(p.owner).all()).results || [];
    let ok = 0;
    for (const sub of subs) {
      const url = target(sub.endpoint);
      let status = -1;
      if (url) try { status = await send(url, jwk, post); } catch {}
      if (status >= 200 && status < 300) ok++;
      if (status === 404 || status === 410 || !url) await db.prepare('DELETE FROM inv_sub WHERE endpoint=?').bind(sub.endpoint).run();
      else await db.prepare('UPDATE inv_sub SET last_status=?, fails=? WHERE endpoint=?').bind(status, status >= 200 && status < 300 ? 0 : (sub.fails || 0) + 1, sub.endpoint).run();
    }
    await db.prepare('UPDATE inv_event SET sent=?, delivered=? WHERE id=?').bind(subs.length, ok, id).run();
    // 一個裝置都沒有了，就停掉排程，避免默默累積扣分
    if (!subs.length) await db.prepare('UPDATE inv_pref SET enabled=0, next_at=NULL WHERE owner=?').bind(p.owner).run();
    sent++;
  }
  await db.prepare('DELETE FROM inv_event WHERE at<?').bind(now - 30 * 864e5).run();
  return {sent};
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
