export const metadata={title:'神峰問道錄｜神專修煉',description:'私人修行錄 · 神經專科考題練習',manifest:'/manifest.webmanifest',icons:{apple:'/mark-180.png',icon:'/favicon.svg'}};
export const viewport={width:'device-width',initialScale:1,viewportFit:'cover'};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="zh-Hant-TW"><head><link rel="stylesheet" href="/base.css"/><link rel="stylesheet" href="/ink.css"/></head><body>{children}</body></html>
}
