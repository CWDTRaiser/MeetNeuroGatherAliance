import {env,waitUntil} from "cloudflare:workers";
import {pushTest} from "../../../lib/push-test.mjs";
import {invasionApi,tickApi} from "../../../lib/invasion.mjs";
import {newsApi} from "../../../lib/news.mjs";
import {getChatGPTUser} from "../../chatgpt-auth";
import {serve} from "../../../lib/vault.mjs";
import board from "../../../bank/board.json?raw";
import extra from "../../../bank/extra.json?raw";
import y115 from "../../../bank/y115.json?raw";

export const dynamic="force-dynamic";
async function route(request:Request){
 const user=await getChatGPTUser();
 const path=new URL(request.url).pathname;
 if(path==="/api/push-test") return pushTest(request,env,user,waitUntil);
 if(path==="/api/invasion-tick") return tickApi(request,env);
 if(path==="/api/invasion") return invasionApi(request,env,user,waitUntil);
 if(path==="/api/news") return newsApi(request,env,user,waitUntil);
 return serve(request,env,user,()=> '['+board+','+extra+','+y115+']');
}
export {route as GET,route as POST};
