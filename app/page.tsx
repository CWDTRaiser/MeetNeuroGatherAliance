import {getChatGPTUser} from './chatgpt-auth';
import Game from './game';
export const dynamic='force-dynamic';
export default async function Page(){
 const user = await getChatGPTUser();
 if (!user) return <main><section className="panel">
   <h2>神峰問道錄</h2>
   <p>目前無法確認你的網站擁有者身分。請在瀏覽器登入建立本站的 ChatGPT 帳號，再開啟遊戲。</p>
   <a href="/" target="_top">重新開啟山門</a>
 </section></main>;
 return <Game/>;
}
