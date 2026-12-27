import {env,waitUntil} from "cloudflare:workers";
import {pushTest} from "../../../lib/push-test.mjs";
import {getChatGPTUser} from "../../chatgpt-auth";
import {serve} from "../../../lib/vault.mjs";
import board from "../../../bank/board.json?raw";
import extra from "../../../bank/extra.json?raw";
import y115 from "../../../bank/y115.json?raw";

export const dynamic="force-dynamic";
async function route(request:Request){
 const user=await getChatGPTUser();
 if(new URL(request.url).pathname==="/api/push-test") return pushTest(request,env,user,waitUntil);
 return serve(request,env,user,()=> '['+board+','+extra+','+y115+']');
}
export {route as GET,route as POST};
