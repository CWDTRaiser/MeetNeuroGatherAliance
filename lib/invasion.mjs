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
    db.prepare('CREATE TABLE IF NOT EXISTS inv_meta (k TEXT PRIMARY KEY, v INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS inv_text (k TEXT PRIMARY KEY, v TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS inv_wake (slot INTEGER PRIMARY KEY, ticket TEXT NOT NULL, expires INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS inv_day (date TEXT PRIMARY KEY, n INTEGER NOT NULL, p INTEGER NOT NULL, hit INTEGER NOT NULL, at INTEGER, created INTEGER NOT NULL)')
  ]);
  await db.prepare("CREATE TRIGGER IF NOT EXISTS inv_schedule_once AFTER INSERT ON inv_day WHEN NEW.hit=1 BEGIN INSERT OR IGNORE INTO inv_meta(k,v) VALUES ('next',NEW.at); END").run();
  // 舊表補欄位（宗門大陣）；已有欄位時會失敗，忽略即可
  for (const col of ['shield_until INTEGER', 'since INTEGER']) try { await db.prepare('ALTER TABLE inv_pref ADD COLUMN ' + col).run(); } catch {}
  // V27 已排場次保留在原臺灣日期，超出新時段才移到最近邊界。
  await db.prepare("UPDATE inv_meta SET v=v-((v+28800000)%86400000)+min(79200000,max(32400000,(v+28800000)%86400000)) WHERE k='next' AND (v+28800000)%86400000 NOT BETWEEN 32400000 AND 79200000").run();
  made.add(db);
}

// ── 全服異獸入侵：每日結算（2026-12-30 使用者確認）──
// Sites 本身的排程每天臺灣 23:59 呼叫結算（不用外部每分鐘排程）：從站主的雲端存檔算當天答對題數，
// 機率 max(10, 80 − 答對)%；抽中就在隔天 09:00–22:00 隨機一分鐘入侵，最多一場。同一天只結算一次，重試讀回原結果、不重抽。
// 派發：Sites 白天的排程或玩家的入侵狀態請求順手 tick，時間到就派給開啟異獸入侵、且沒開宗門大陣的玩家。
import {snapshot} from './vault.mjs';
export const ODDS = {top: 80, per: 1, floor: 10};
export const WINDOW = [9, 22];          // 隔天入侵時段（含 22:00）

export const odds = (n) => Math.max(ODDS.floor, ODDS.top - ODDS.per * n);
const isOwner = (env, user) => !!user?.email && user.email.trim().toLowerCase() === env.GAME_OWNER_EMAIL?.trim().toLowerCase();
const tw = (t) => new Date(t + TZ).toISOString().slice(0, 10);
async function meta(db, k) { return (await db.prepare('SELECT v FROM inv_meta WHERE k=?').bind(k).first())?.v ?? null; }
async function day(db, date) { return await db.prepare('SELECT date, n, p, hit, at, created FROM inv_day WHERE date=?').bind(date).first(); }
// 結算期：臺灣 23:59 之後算當天，之前算前一天（漏跑時隔天補結算）
export const period = (now) => { const t = now + TZ, d = new Date(t); return d.getUTCHours() === 23 && d.getUTCMinutes() === 59 ? tw(now) : tw(now - 864e5); };
// 站主某天的答對題數；讀不到存檔時丟錯，不當作 0 題
export async function correctOn(env, date) {
  const owner = (await env.DB.prepare('SELECT v FROM inv_text WHERE k=\'owner\'').first())?.v;
  if (!owner) throw new Error('owner unknown');
  const {state} = await snapshot(env, owner);
  if (!state) throw new Error('no save');
  let n = 0;
  for (const e of Object.values(state.events || {})) if (e && e.date === date && e.correct) n++;
  return n;
}
export async function settle(env, now = Date.now(), rnd = Math.random, count = correctOn) {
  const db = env.DB;
  await schema(db);
  const date = period(now), old = await day(db, date);
  if (old) return {...old, again: true, effectiveNext: await meta(db,'next')};
  const n = await count(env, date), p = odds(n), hit = rnd() * 100 < p ? 1 : 0;
  // 隔天 09:00–22:00（含兩端）隨機一分鐘
  const next0 = Date.parse(date + 'T00:00:00Z') - TZ + 864e5, at = hit ? next0 + WINDOW[0] * 3600e3 + Math.floor(rnd() * ((WINDOW[1] - WINDOW[0]) * 60 + 1)) * 60e3 : null;
  // 同日只有第一個結果可寫入。使用資料庫內的勝出結果安排 next，禁止重抽或覆寫既有場次。
  const start = next0 + WINDOW[0] * 3600e3;
  await db.batch([
    db.prepare("DELETE FROM inv_meta WHERE k='next' AND v<?").bind(start),
    db.prepare("INSERT OR IGNORE INTO inv_day(date,n,p,hit,at,created) VALUES(?,?,?,?,?,?)").bind(date,n,p,hit,at,now)
  ]);
  return {...await day(db,date), effectiveNext: await meta(db,'next')};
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
    // 記下站主的帳號，結算時讀他的雲端存檔
    if (boss) await db.prepare('INSERT INTO inv_text VALUES (\'owner\', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(owner).run();
    if (waitUntil) waitUntil(tick(env, now).catch(() => {}));
    const pref = await db.prepare('SELECT enabled, shield_until, since FROM inv_pref WHERE owner=?').bind(owner).first();
    const subs = await db.prepare('SELECT COUNT(*) AS n FROM inv_sub WHERE owner=?').bind(owner).first();
    // 全服事件（owner='*'）：只給開啟中的玩家，且只算開啟之後、不在大陣期間的
    const ev = pref?.enabled ? await db.prepare('SELECT id, at, deadline FROM inv_event WHERE owner=\'*\' AND at<=? AND at>=? ORDER BY at DESC LIMIT 1').bind(now, pref.since || 0).first() : null;
    const shielded = ev && pref.shield_until && ev.at <= pref.shield_until;
    return reply({enabled: !!pref?.enabled, devices: subs?.n || 0, shield_until: pref?.shield_until || 0, latest: shielded ? null : ev || null, now, minutes: MINUTES, ...boss ? {next: await meta(db, 'next'), last: await db.prepare('SELECT date, n, p, hit, at FROM inv_day ORDER BY date DESC LIMIT 1').first(), odds: ODDS} : {}});
  }
  if (req.method !== 'POST' || Number(req.headers.get('content-length')) > 4096) return reply({}, 400);
  const body = await req.json().catch(() => null) || {};
  if (body.action === 'answered') return reply({ok: true});   // 舊版：答題數改由結算時從雲端存檔計算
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

// 派發：時間到就建立一個全服事件並推播。可由任何請求或受保護的排程端點呼叫；重複呼叫是安全的。
export async function tick(env, now = Date.now(), post = fetch) {
  // 只派發臺灣當日場次，含 22:00 這一分鐘。
  const minute = Math.floor(((now + TZ) % 864e5) / 60000);
  if (minute < WINDOW[0]*60 || minute > WINDOW[1]*60) return {sent: 0, quiet: true};
  const db = env.DB;
  if (!db || !env.VAPID_JWK) return {sent: 0};
  await schema(db);
  const next = await meta(db, 'next');
  if (!next || next > now || tw(next)!==tw(now)) return {sent: 0, skipped: true};
  const lock = await db.prepare('INSERT INTO inv_meta VALUES (\'tick\', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v WHERE inv_meta.v<=?').bind(now, now - 50e3).run();
  if (!lock.meta.changes) return {sent: 0, skipped: true};

  // 搶下這次（清掉 next），搶到的才派發；排程與玩家狀態請求共用同一把鎖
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

// Sites 排程用：需 secret INV_TICK_KEY，且以常數時間比較。POST {action:'settle'} 結算；其他（或空白）只檢查派發
export async function tickApi(req, env) {
  const key = env.INV_TICK_KEY, got = req.headers.get('x-tick-key') || '';
  if (!key || req.method !== 'POST' || got.length !== key.length) return reply({}, 403);
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ got.charCodeAt(i);
  if (diff) return reply({}, 403);
  const body = await req.json().catch(() => ({})) || {};
  if (body.action === 'settle') {
    try { return reply(await settle(env)); } catch (e) { return reply({error: 'unavailable', detail: String(e.message || e).slice(0, 60)}, 503); }
  }
  return reply(await tick(env));
}

// 無人值守：公開請求只建立一張短效票，不回傳票值。只有 Sites 管理端能讀 DB.inv_wake。
// 票僅用一次，放 POST JSON、不進 URL 或日誌。不得接受外部指定的日期、抽籤結果或目標玩家。
export async function wakeApi(req, env, now=Date.now()) {
  if (req.method!=='POST' || req.headers.get('content-type')!=='application/json' ||
      Number(req.headers.get('content-length'))>1024) return reply({},403);
  const b=await req.json().catch(()=>null);
  if (!b || !['prepare','check','settle','dispatch'].includes(b.action)) return reply({},400);
  const db=env.DB;
  await schema(db);
  if (b.action==='prepare') {
    const slot=await db.prepare('SELECT expires FROM inv_wake WHERE slot=1').first();
    if (!slot || slot.expires<=now) await db.prepare('INSERT INTO inv_wake VALUES(1,?,?) ON CONFLICT(slot) DO UPDATE SET ticket=excluded.ticket,expires=excluded.expires WHERE inv_wake.expires<=?').bind(crypto.randomUUID(),now+180000,now).run();
    return reply({ready:true});
  }
  if (typeof b.ticket!=='string' || b.ticket.length!==36) return reply({},403);
  const used=await db.prepare('DELETE FROM inv_wake WHERE slot=1 AND ticket=? AND expires>?').bind(b.ticket,now).run();
  if (!used.meta.changes) return reply({},403);
  const effectiveNext=await meta(db,'next');
  if (b.action==='check') return reply({ready:true,effectiveNext,ownerReady:!!(await db.prepare("SELECT 1 FROM inv_text WHERE k='owner'").first())});
  if (b.action==='dispatch') {
    if (!Number.isSafeInteger(b.at) || b.at!==effectiveNext || now<b.at) return reply({sent:0,stale:true});
    return reply(await tick(env,now));
  }
  try {
    const result=await settle(env,now);
    return reply({date:result.date,effectiveNext:result.effectiveNext});
  } catch {
    return reply({error:'save unavailable',effectiveNext},503);
  }
}
