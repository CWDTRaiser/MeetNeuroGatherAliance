import {getChatGPTUser} from './chatgpt-auth';
import Game from './game';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams?:Promise<Record<string,string|string[]|undefined>>}){
 const user = await getChatGPTUser();

 // 從求助網址進來的人，登入後回到同一題
 const help = (await searchParams)?.help;
 const back = typeof help === 'string' && /^news-[a-z0-9-]{1,40}$/.test(help) ? '/?help=' + help : '/';
 if (!user) return <main style={{maxWidth:'100%',minHeight:'100svh',display:'grid',placeItems:'center',background:'linear-gradient(#f7efdc55,#f7efdc99),url(/summit.png) center/cover'}}>
   <section style={{width:'min(88vw,390px)',boxSizing:'border-box',padding:'42px 20px',textAlign:'center',background:'#fcf6e8f2',color:'#29271f',border:'1px solid #998568',boxShadow:'0 12px 48px #34231330'}}>
   <div style={{color:'#923621',letterSpacing:5}}>神經專科考題修煉</div>
   <h1 style={{fontSize:'clamp(29px,8vw,42px)',letterSpacing:4,margin:'18px 0'}}>神峰問道錄</h1>
   <p style={{lineHeight:1.9,marginBottom:26}}>每個帳號都有獨立的雲端存檔。<br/>使用同一帳號，即可跨裝置續玩。</p>
   <a href={'/signin-with-chatgpt?return_to=' + encodeURIComponent(back)} target="_top" style={{display:'inline-block',padding:'14px 22px',background:'#892f20',color:'#fff9ed',textDecoration:'none',borderRadius:4}}>使用 ChatGPT 帳號登入</a>
 </section></main>;
 return <Game/>;
}
