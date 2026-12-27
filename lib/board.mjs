// 神道榜：玩家名片（自行回報的境界與外觀）與上線狀態。預設上榜、預設公開狀態；可在洞府關閉。
const reply = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
const clean = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n) : '';
const part = (v) => typeof v === 'string' && /^[a-z0-9_-]{0,40}$/i.test(v) ? v : '';
export const STATUS = ['online', 'ret', 'quiz', 'dun', 'trib', 'inv'];   // 上線中、閉關中、修煉中、秘境中、渡劫中、抵禦異獸
export const FRESH = 150e3;                                             // 2.5 分鐘內有心跳才算在線

const made = new WeakSet();
export async function schema(db) {
  if (made.has(db)) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS cards (owner TEXT PRIMARY KEY, card TEXT NOT NULL, listed INTEGER NOT NULL DEFAULT 1, show_status INTEGER NOT NULL DEFAULT 1, status TEXT, beat INTEGER, level INTEGER, xp INTEGER, updated INTEGER)').run();
  made.add(db);
}
export function cardOf(b) {
  const a = b?.avatar || {};
  const level = Number.isInteger(b?.level) && b.level >= 0 && b.level <= 8 ? b.level : 0, xp = Number.isSafeInteger(b?.xp) && b.xp >= 0 ? b.xp : 0;
  const name = clean(b?.name, 32);
  if (!name) return null;
  return {name, title: clean(b.title, 24), level, xp, stage: clean(b.stage, 12), root: clean(b.root, 12), sign: clean(b.sign, 60),
    avatar: {dir: typeof a.dir === 'string' && /^avatar\/[a-z0-9_-]{1,30}$/i.test(a.dir) ? a.dir : '', pet: part(a.pet), robe: part(a.robe), hair: part(a.hair), gear: part(a.gear)}};
}

export async function boardApi(req, env, user, clock = Date.now()) {
  if (!user?.userId) return reply({}, 401);
  if (req.headers.get('x-game') !== 'v1' || (req.headers.get('sec-fetch-site') || 'same-origin') !== 'same-origin') return reply({}, 403);
  const db = env.DB, me = user.userId, now = clock;
  await schema(db);
  if (req.method === 'GET') {
    const rows = (await db.prepare('SELECT owner, card, listed, show_status, status, beat FROM cards WHERE listed=1 OR owner=? ORDER BY level DESC, xp DESC LIMIT 200').bind(me).all()).results || [];
    const mine = rows.find((r) => r.owner === me);
    const cards = rows.filter((r) => r.listed).map((r) => ({...JSON.parse(r.card), mine: r.owner === me,
      status: r.show_status && r.beat > now - FRESH && STATUS.includes(r.status) ? r.status : 'offline'}));
    return reply({cards, me: mine ? {listed: !!mine.listed, showStatus: !!mine.show_status} : {listed: true, showStatus: true}, now});
  }
  if (req.method !== 'POST' || Number(req.headers.get('content-length')) > 8192) return reply({}, 400);
  const body = await req.json().catch(() => null) || {};
  if (body.action === 'card') {
    const c = cardOf(body.card);
    if (!c) return reply({}, 400);
    const listed = body.listed === false ? 0 : 1, show = body.showStatus === false ? 0 : 1;
    await db.prepare('INSERT INTO cards (owner, card, listed, show_status, level, xp, updated) VALUES (?,?,?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET card=excluded.card, listed=excluded.listed, show_status=excluded.show_status, level=excluded.level, xp=excluded.xp, updated=excluded.updated')
      .bind(me, JSON.stringify(c), listed, show, c.level, c.xp, now).run();
    return reply({ok: true});
  }
  if (body.action === 'beat') {
    if (!STATUS.includes(body.status)) return reply({}, 400);
    await db.prepare('UPDATE cards SET status=?, beat=? WHERE owner=?').bind(body.status, now, me).run();
    return reply({ok: true});
  }
  return reply({}, 400);
}
// 給尬廣用：取玩家名片上的道號
export async function nameOf(db, owner) {
  try { await schema(db); const r = await db.prepare('SELECT card FROM cards WHERE owner=?').bind(owner).first(); return r ? JSON.parse(r.card).name : ''; } catch { return ''; }
}
