// RFC 8292 authenticated, payload-free wake-up. The worker supplies fixed test text.
const enc = new TextEncoder();
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const json64 = obj => b64(enc.encode(JSON.stringify(obj)));
const bytes = str => Uint8Array.from(atob(str.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0));
export function target(raw) {
  if(typeof raw!=='string'||raw.length>2048) return null;
  let u;
  try {u=new URL(raw)} catch {return null}
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash) return null;
  const h=u.hostname;
  if(h==='fcm.googleapis.com' && /^\/((fcm|wp)\/send|wp)\/.+/.test(u.pathname)) return u;
  if((h==='web.push.apple.com'||h.endsWith('.push.apple.com')||h==='updates.push.services.mozilla.com'||h.endsWith('.notify.windows.com')) && u.pathname.length>1) return u;
  return null;
}
export async function send(url,jwk,post=fetch) {
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const token=json64({typ:'JWT',alg:'ES256'})+'.'+json64({aud:url.origin,exp:Math.floor(Date.now()/1000)+3600,sub:'https://mojian-wendao.slopedlavender8.chatgpt.site/'});
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(token));
  const pub=b64([4,...bytes(jwk.x),...bytes(jwk.y)]);
  const res=await post(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),body:new Uint8Array(0),
    headers:{TTL:'120',Urgency:'high',Authorization:'vapid t='+token+'.'+b64(signature)+', k='+pub}});
  return res.status;
}
export async function pushTest(req,env,user,waitUntil) {
  const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
  if(!user?.userId) return reply({},401);
  if(req.headers.get('x-game')!=='v1'||(req.headers.get('sec-fetch-site')||'same-origin')!=='same-origin') return reply({},403);
  const db=env.DB,id=user.userId;
  await db.prepare('CREATE TABLE IF NOT EXISTS push_test (owner TEXT PRIMARY KEY, started INTEGER, status INTEGER)').run();
  if(req.method==='GET') return reply(await db.prepare('SELECT started,status FROM push_test WHERE owner=?').bind(id).first()||{});
  if(req.method!=='POST'||Number(req.headers.get('content-length'))>4096) return reply({},400);
  const url=target((await req.json().catch(()=>null))?.endpoint);
  if(!url) return reply({},400);
  if(!env.VAPID_JWK) return reply({},503);
  const now=Date.now();
  const result=await db.prepare('INSERT INTO push_test VALUES (?,?,0) ON CONFLICT(owner) DO UPDATE SET started=excluded.started,status=0 WHERE push_test.started<=?').bind(id,now,now-30000).run();
  if(!result.meta.changes) return reply({},429);
  waitUntil((async()=>{
    await new Promise(r=>setTimeout(r,15000));
    let status=-1;
    try {status=await send(url,JSON.parse(env.VAPID_JWK))} catch {}
    await db.prepare('UPDATE push_test SET status=? WHERE owner=? AND started=?').bind(status,id,now).run();
  })());
  return reply({started:now},202);
}
