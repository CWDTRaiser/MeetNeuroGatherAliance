const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
function json(body,status=200){ return Response.json(body,{status,headers}); }
const bad=()=>json({error:'invalid'},400);
const read=(db,id)=>db.prepare('SELECT revision, object_key, updated FROM saves WHERE owner=?').bind(id).first();
async function snapshot(env,id){
 for(let attempt=0;attempt<3;attempt++){
   const row=await read(env.DB,id);
   if(!row)return {revision:0,state:null};
   const obj=await env.BUCKET.get(row.object_key);
   if(obj)return {revision:row.revision,updated:row.updated,state:await obj.json()};
 }
 throw new Error('Missing snapshot');
}
const isMap=v=>!!v && typeof v==='object' && !Array.isArray(v);
export async function serve(req,env,user,seed){
 if(!user?.userId)return json({error:'signin'},401);
 const url=new URL(req.url), path=url.pathname, id=user.userId;
 const get=req.method==='GET';
 if(!get && (req.method!=='POST'||req.headers.get('x-game')!=='v1'||(req.headers.has('sec-fetch-site')&&req.headers.get('sec-fetch-site')!=='same-origin'))) return json({error:'forbidden'},403);
 if(path==='/api/bank' && get){
   const entry=await env.BUCKET.get('v1/questions.json');
   if(entry)return new Response(entry.body,{headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
   const data=seed();
   await env.BUCKET.put('v1/questions.json',data);
   return new Response(data,{headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
 }
 if(path==='/api/figure'){
   const n=url.searchParams.get('n');
   if(!/^(0|[1-9]\d{0,2})$/.test(n)||Number(n)>188)return bad();
   const name='p/'+n+'.jpg', key='v1/'+name;
   const imgHeaders={...headers,'Content-Type':'image/jpeg'};
   const cached=await env.BUCKET.get(key);
   if(cached)return new Response(cached.body,{headers:imgHeaders});
   if(get)return new Response(null,{status:204,headers});
   if(+req.headers.get('content-length')>500000)return bad();
   const payload=new Uint8Array(await req.arrayBuffer());
   if(payload.length>500000||payload.length<29)return bad();
   const aes=await crypto.subtle.importKey('raw',Uint8Array.from(atob(env.PLATE_KEY),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
   let bytes;
   try{bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:payload.slice(0,12),additionalData:new TextEncoder().encode(name)},aes,payload.slice(12));}
   catch{return bad()}
   await env.BUCKET.put(key,bytes);
   return new Response(bytes,{headers:imgHeaders});
 }
 if(path!=='/api/save')return json({error:'unknown'},404);
 if(get){
   if(url.searchParams.has('rev')){
     const revision=(await read(env.DB,id))?.revision||0;
     if(String(revision)===url.searchParams.get('rev'))return json({unchanged:true,revision,owner:id});
   }
   return json({...await snapshot(env,id),owner:id,name:user.displayName});
 }
 if(+req.headers.get('content-length')>16000000)return bad();
 const body=await req.json().catch(()=>null);
 if(!body||body.owner!==id)return json({error:'identity'},403);
 const {revision,state}=body;
 if(!Number.isSafeInteger(revision)||revision<0||state?.version!==1||![state.profile,state.marks,state.records,state.events].every(isMap)||!Number.isInteger(state.level)||state.level<0||state.level>8)return bad();
 const prior=await read(env.DB,id);
 if((prior?.revision||0)!==revision)return json(await snapshot(env,id),409);
 const key='saves/'+crypto.randomUUID()+'.json',updated=Date.now();
 await env.BUCKET.put(key,JSON.stringify(state));
 const statement=prior
   ?env.DB.prepare('UPDATE saves SET revision=revision+1, object_key=?, updated=? WHERE owner=? AND revision=?').bind(key,updated,id,revision)
   :env.DB.prepare('INSERT OR IGNORE INTO saves (owner, revision, object_key, updated) VALUES (?,1,?,?)').bind(id,key,updated);
 const result=await statement.run();
 if(!result.meta.changes){await env.BUCKET.delete(key);return json(await snapshot(env,id),409);}
 if(prior)await env.BUCKET.delete(prior.object_key).catch(()=>{});
 return json({revision:revision+1,updated});
}
