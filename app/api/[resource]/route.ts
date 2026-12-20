import {env} from "cloudflare:workers";
import {getChatGPTUser} from "../../chatgpt-auth";
import {serve} from "../../../lib/vault.mjs";
import board from "../../../bank/board.json?raw";
import extra from "../../../bank/extra.json?raw";

export const dynamic="force-dynamic";
async function route(request:Request){
 const user=await getChatGPTUser();
 return serve(request,env,user,()=> '['+board+','+extra+']');
}
export {route as GET,route as POST};
