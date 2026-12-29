import {env,waitUntil} from "cloudflare:workers";
import {pushTest} from "../../../lib/push-test.mjs";
import {invasionApi,tickApi,tick} from "../../../lib/invasion.mjs";
import {newsApi} from "../../../lib/news.mjs";
import {boardApi} from "../../../lib/board.mjs";
import {friendsApi} from "../../../lib/friends.mjs";
import {dmApi} from "../../../lib/dm.mjs";
import {gauthApi,sessionUser} from "../../../lib/google-auth.mjs";
import {getChatGPTUser} from "../../chatgpt-auth";
import {serve} from "../../../lib/vault.mjs";
import board from "../../../bank/board.json?raw";
import extra from "../../../bank/extra.json?raw";
import y115 from "../../../bank/y115.json?raw";

export const dynamic="force-dynamic";
async function route(request:Request){
 const chatUser=await getChatGPTUser();
 const path=new URL(request.url).pathname;
 if(path==="/api/gauth") return gauthApi(request,env,chatUser);
 // ChatGPT 登入優先；沒有時改用 Google 登入（存檔在玩家自己的雲端硬碟）
 const user=chatUser||await sessionUser(request,env);
 if(path==="/api/push-test") return pushTest(request,env,user,waitUntil);
 if(path==="/api/invasion-tick") return tickApi(request,env);
 if(path==="/api/invasion") return invasionApi(request,env,user,waitUntil);
 if(path==="/api/news") return newsApi(request,env,user,waitUntil);
 // 心跳（每 60 秒）順便檢查全服異獸入侵是否到時間；沒有 Cron 時靠在線玩家觸發
 if(path==="/api/board"){ if(user&&request.method==="POST") waitUntil(tick(env).catch(()=>{})); return boardApi(request,env,user); }
 if(path==="/api/friends") return friendsApi(request,env,user);
 if(path==="/api/dm") return dmApi(request,env,user,waitUntil);
 try{
  return await serve(request,env,user,()=> '['+board+','+extra+','+y115+']');
 }catch(e){
  // Google 授權被撤銷或過期：請玩家重新登入
  if(user?.userId?.startsWith("g:")&&(e as {status?:number}).status===401) return Response.json({error:"signin"},{status:401,headers:{"Cache-Control":"no-store","Set-Cookie":"sf_sess=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax"}});
  throw e;
 }
}
export {route as GET,route as POST};
