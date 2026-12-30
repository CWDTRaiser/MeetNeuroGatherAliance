// 站主的回報清單（開發人員區）：只記錄要修正或新增的項目，不對外傳送；由站主自行勾選、複製、貼給開發者。
import {isOwner} from './news.mjs';
export const KINDS = ['fix', 'new'], MAX_ITEMS = 200, MAX_TEXT = 500;
const reply = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
// 保留換行；特殊符號在前端顯示時才轉義
const clean = (v, n) => typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, n) : '';

const made = new WeakSet();
async function schema(db) {
  if (made.has(db)) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, kind TEXT NOT NULL, place TEXT NOT NULL, text TEXT NOT NULL, pick INTEGER NOT NULL DEFAULT 0, copied INTEGER, created INTEGER NOT NULL)').run();
  made.add(db);
}
const list = async (db) => reply({items: ((await db.prepare('SELECT id, kind, place, text, pick, copied, created FROM feedback ORDER BY created, id').all()).results || []).map((x) => ({...x, pick: !!x.pick}))});

export async function feedbackApi(req, env, user, clock = Date.now()) {
  if (!user?.userId) return reply({}, 401);
  if (!isOwner(env, user)) return reply({}, 403);
  if (req.headers.get('x-game') !== 'v1' || (req.headers.get('sec-fetch-site') || 'same-origin') !== 'same-origin') return reply({}, 403);
  const db = env.DB;
  await schema(db);
  if (req.method === 'GET') return list(db);
  if (req.method !== 'POST' || Number(req.headers.get('content-length')) > 16384) return reply({}, 400);
  const b = await req.json().catch(() => null) || {};
  const id = typeof b.id === 'string' && b.id.length <= 64 ? b.id : '';
  if (b.action === 'save') {
    // 有 id 是修改，沒有是新增；內容改過就不再算已複製
    const kind = KINDS.includes(b.kind) ? b.kind : '', place = clean(b.place, 20), text = clean(b.text, MAX_TEXT);
    if (!kind || !place || !text) return reply({}, 400);
    if (id) {
      const r = await db.prepare('UPDATE feedback SET kind=?, place=?, text=?, copied=NULL WHERE id=?').bind(kind, place, text, id).run();
      if (!r.meta.changes) return reply({}, 404);
    } else {
      if ((await db.prepare('SELECT COUNT(*) AS n FROM feedback').first()).n >= MAX_ITEMS) return reply({error: 'full'}, 409);
      await db.prepare('INSERT INTO feedback (id, kind, place, text, created) VALUES (?,?,?,?,?)').bind('fb-' + crypto.randomUUID(), kind, place, text, clock).run();
    }
  } else if (b.action === 'pick') {
    await db.prepare('UPDATE feedback SET pick=? WHERE id=?').bind(b.on ? 1 : 0, id).run();
  } else if (b.action === 'copied') {
    // 複製後取消勾選，避免下一批重複
    const ids = Array.isArray(b.ids) ? b.ids.filter((x) => typeof x === 'string').slice(0, MAX_ITEMS) : [];
    if (!ids.length) return reply({}, 400);
    await db.batch(ids.map((x) => db.prepare('UPDATE feedback SET pick=0, copied=? WHERE id=?').bind(clock, x)));
  } else if (b.action === 'delete') {
    await db.prepare('DELETE FROM feedback WHERE id=?').bind(id).run();
  } else return reply({}, 400);
  return list(db);
}
