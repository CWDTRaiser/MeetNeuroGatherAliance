"use client";
import {useEffect} from "react";
export default function Game(){
 useEffect(()=>{
   if(document.getElementById("game-script"))return;
   for(const name of ["core","shell","app"]){
     const script=document.createElement("script");
     script.src="/"+name+".js";
     script.async=false;
     script.id=name==="app"?"game-script":"src-"+name;
     script.onerror=()=>{const el=document.getElementById('game');if(el)el.innerHTML='<p>載入失敗，請重新整理。</p>'};
     document.body.append(script);
   }
 },[]);
 return <div id="game"><p style={{textAlign:"center",padding:"20vh 0"}}>正在開啟修行錄…</p></div>
}
