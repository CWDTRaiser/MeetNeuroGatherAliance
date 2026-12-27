// Google 帳號登入，存檔放在玩家自己的 Google 雲端硬碟（drive.appdata：只能存取本遊戲自己的隱藏資料夾，屬非敏感權限）。
// 流程：瀏覽器用 Google Identity Services 的授權碼彈窗 → POST /api/gauth {code} → 伺服器換 token、驗 id_token
// → 檢查名單 → 加密保存 refresh token → 發 HttpOnly 簽章 cookie。之後 vault 以這個身分把存檔寫進玩家的雲端硬碟。
// 需要的 secrets：GOOGLE_CLIENT_ID、GOOGLE_CLIENT_SECRET、SESSION_KEY（32 bytes base64）。名單：GAME_OWNER_EMAIL ＋ D1 g_players。
const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - s.length % 4) % 4)), (c) => c.charCodeAt(0));
const reply = (data, status = 200, extra = {}) => Response.json(data, {status, headers: {'Cache-Control': 'no-store', ...extra}});
export const COOKIE = 'sf_sess', SCOPE = 'openid email profile https://www.googleapis.com/auth/drive.appdata';
const DAYS = 30;

const made = new WeakSet();
async function schema(db) {
  if (made.has(db)) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS g_players (email TEXT PRIMARY KEY, added INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS g_tokens (sub TEXT PRIMARY KEY, email TEXT, name TEXT, refresh TEXT NOT NULL, updated INTEGER)')
  ]);
  made.add(db);
}
const keyCache = new Map();
async function keys(env) {
  if (!env.SESSION_KEY) throw Error('SESSION_KEY missing');
  if (keyCache.has(env.SESSION_KEY)) return keyCache.get(env.SESSION_KEY);
  const raw = Uint8Array.from(atob(env.SESSION_KEY), (c) => c.charCodeAt(0));
  const base = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
  const derive = (info, alg, use) => crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc.encode(info)}, base, alg, false, use);
  const k = {mac: await derive('sf-session-mac', {name: 'HMAC', hash: 'SHA-256', length: 256}, ['sign', 'verify']), aes: await derive('sf-refresh-aes', {name: 'AES-GCM', length: 256}, ['encrypt', 'decrypt'])};
  keyCache.set(env.SESSION_KEY, k);
  return k;
}
export async function seal(env, text) {
  const {aes} = await keys(env), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, aes, enc.encode(text));
  return b64u(iv) + '.' + b64u(ct);
}
export async function unseal(env, box) {
  const {aes} = await keys(env), [iv, ct] = box.split('.');
  return dec.decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64u(iv)}, aes, unb64u(ct)));
}
export async function sign(env, payload) {
  const {mac} = await keys(env), body = b64u(enc.encode(JSON.stringify(payload)));
  return body + '.' + b64u(await crypto.subtle.sign('HMAC', mac, enc.encode(body)));
}
async function verify(env, token) {
  const [body, sig] = (token || '').split('.');
  if (!body || !sig) return null;
  const {mac} = await keys(env);
  if (!await crypto.subtle.verify('HMAC', mac, unb64u(sig), enc.encode(body))) return null;
  const p = JSON.parse(dec.decode(unb64u(body)));
  return p.exp > Date.now() ? p : null;
}
const cookieOf = (req) => (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
export async function allowed(env, email) {
  const e = (email || '').trim().toLowerCase();
  if (!e) return false;
  if (e === env.GAME_OWNER_EMAIL?.trim().toLowerCase()) return true;
  await schema(env.DB);
  return !!await env.DB.prepare('SELECT 1 AS k FROM g_players WHERE email=?').bind(e).first();
}

// route.ts 用：ChatGPT 身分不存在時，改用 Google 登入 cookie。userId 以 g: 開頭，vault 會把存檔寫到該玩家的雲端硬碟。
export async function sessionUser(req, env) {
  if (!env.SESSION_KEY || !env.GOOGLE_CLIENT_ID) return null;
  try {
    const p = await verify(env, cookieOf(req));
    if (!p || !await allowed(env, p.email)) return null;
    return {userId: 'g:' + p.sub, displayName: p.name || p.email, email: p.email, fullName: p.name || null, google: true};
  } catch { return null; }
}

// 以 refresh token 取得存取權杖（同一個 isolate 內快取到過期前 1 分鐘）
const tokenCache = new Map();
export async function driveToken(env, sub, post = fetch) {
  const hit = tokenCache.get(sub);
  if (hit && hit.exp > Date.now() + 60e3) return hit.token;
  await schema(env.DB);
  const row = await env.DB.prepare('SELECT refresh FROM g_tokens WHERE sub=?').bind(sub).first();
  if (!row) throw Object.assign(Error('no refresh token'), {status: 401});
  const r = await post('https://oauth2.googleapis.com/token', {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams({client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: await unseal(env, row.refresh), grant_type: 'refresh_token'})});
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw Object.assign(Error('refresh failed'), {status: r.status === 400 ? 401 : 502});
  tokenCache.set(sub, {token: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1e3});
  return d.access_token;
}

export async function gauthApi(req, env, chatUser, post = fetch) {
  const configured = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.SESSION_KEY);
  const db = env.DB;
  if (req.method === 'GET') {
    const me = await sessionUser(req, env);
    const owner = chatUser?.email && chatUser.email === env.GAME_OWNER_EMAIL?.trim().toLowerCase() || me?.email === env.GAME_OWNER_EMAIL?.trim().toLowerCase();
    let players;
    if (owner && configured) { await schema(db); players = ((await db.prepare('SELECT email FROM g_players ORDER BY added').all()).results || []).map((r) => r.email); }
    return reply({configured, clientId: configured ? env.GOOGLE_CLIENT_ID : null, scope: SCOPE, google: me ? {email: me.email, name: me.displayName} : null, owner: !!owner, players});
  }
  if (req.method !== 'POST' || req.headers.get('x-game') !== 'v1' || (req.headers.get('sec-fetch-site') || 'same-origin') !== 'same-origin' || Number(req.headers.get('content-length')) > 8192) return reply({}, 403);
  if (!configured) return reply({error: 'not configured'}, 503);
  const body = await req.json().catch(() => null) || {};
  if (body.action === 'logout') return reply({ok: true}, 200, {'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`});
  if (body.action === 'add' || body.action === 'remove') {
    // 只有擁有者（ChatGPT 擁有者或用 GAME_OWNER_EMAIL 的 Google 帳號）能管理名單
    const me = await sessionUser(req, env), ownerEmail = env.GAME_OWNER_EMAIL?.trim().toLowerCase();
    if (!ownerEmail || (chatUser?.email !== ownerEmail && me?.email !== ownerEmail)) return reply({}, 403);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!/^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,}$/.test(email)) return reply({}, 400);
    await schema(db);
    if (body.action === 'add') await db.prepare('INSERT OR IGNORE INTO g_players VALUES (?,?)').bind(email, Date.now()).run();
    else await db.prepare('DELETE FROM g_players WHERE email=?').bind(email).run();
    return reply({ok: true});
  }
  if (typeof body.code !== 'string' || body.code.length > 1024) return reply({}, 400);
  // 授權碼（GIS 彈窗模式，redirect_uri 固定為 postmessage）換 token；id_token 直接來自 Google 的 TLS 回應
  const r = await post('https://oauth2.googleapis.com/token', {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams({code: body.code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: 'postmessage', grant_type: 'authorization_code'})});
  const t = await r.json().catch(() => ({}));
  if (!r.ok || !t.id_token) return reply({error: 'exchange'}, 401);
  let claims;
  try { claims = JSON.parse(dec.decode(unb64u(t.id_token.split('.')[1]))); } catch { return reply({error: 'token'}, 401); }
  if (claims.aud !== env.GOOGLE_CLIENT_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) || claims.exp * 1e3 < Date.now() || !claims.email_verified || !claims.sub) return reply({error: 'token'}, 401);
  if (!String(t.scope || '').includes('drive.appdata')) return reply({error: 'scope'}, 400);
  const email = claims.email.toLowerCase();
  if (!await allowed(env, email)) return reply({error: 'not invited', email}, 403);
  await schema(db);
  const old = await db.prepare('SELECT refresh FROM g_tokens WHERE sub=?').bind(claims.sub).first();
  if (!t.refresh_token && !old) return reply({error: 'consent'}, 409);   // 需重新同意（prompt=consent）才拿得到 refresh token
  if (t.refresh_token) await db.prepare('INSERT INTO g_tokens VALUES (?,?,?,?,?) ON CONFLICT(sub) DO UPDATE SET email=excluded.email, name=excluded.name, refresh=excluded.refresh, updated=excluded.updated').bind(claims.sub, email, claims.name || '', await seal(env, t.refresh_token), Date.now()).run();
  if (t.access_token) tokenCache.set(claims.sub, {token: t.access_token, exp: Date.now() + (t.expires_in || 3600) * 1e3});
  const cookie = await sign(env, {sub: claims.sub, email, name: claims.name || '', exp: Date.now() + DAYS * 864e5});
  return reply({ok: true, email}, 200, {'Set-Cookie': `${COOKIE}=${cookie}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`});
}
