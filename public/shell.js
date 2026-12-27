const glyphs = {
 home:'<path d="M1 20 10 4l5.1 9.3L18 9l5 11H1Z M6 11l3 1 2-2 2.6 1 M11 20l4-7"/>',
 filter:'<path d="m5 3 15 15M3 3l4 1 11 11-3 3L4 7z M13 20l7-7M18 18l3 3M4 21l5-5M4 13l7 7M14 8l4-4 3-1-1 4-4 4"/>',
 stats:'<path d="M12 20C5 14 8 8 12 3c4 5 7 11 0 17ZM12 20C6 20 2 16 2 9q3 0 6 3M16 12q3-3 6-3c0 7-4 11-10 11ZM3 20q5 3 9 0 4 3 9 0"/>',
 save:'<path d="M2 8c4 1 7-1 10-5 3 4 6 6 10 5l-3 3H5zM4 14h16M6 11v9m12-9v9m-8 0v-5h4v5M2 21h20M12 1v2"/>',
 moon:'<path d="M21 14A9.2 9.2 0 1 1 10 3a8.5 8.5 0 0 0 11 11Z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
 synced:'<path d="M7 18H6a5 5 0 0 1-.7-10A7 7 0 0 1 19 9a4.5 4.5 0 0 1 0 9h-1M9 15l2.4 2.4L16 12"/>',
 sync:'<path d="M3 10a9 9 0 0 1 16-4l2 3m0-6v6h-6M21 14a9 9 0 0 1-16 4l-2-3m0 6v-6h6"/>',
 sword:'<path d="M8 13 18 3l4-1-1 4-10 10M5 11l8 8M9 15l-6 6M2 20l2 2"/>',
 leaf:'<path d="M4 18C0 4 16 8 20 3c2 12-3 19-14 16M2 22L15 11"/>',
 scroll:'<path d="M6 3h13a2 2 0 0 1 2 2v3h-4M4 17V5a2 2 0 0 1 2-2M17 18V5q0-2 2-2M2 17h12q0 4 2 4H5q-3 0-3-4ZM16 21q2 0 1-4M8 8h5m-5 4h5"/>',
 dun:'<path d="M3 21V10l9-7 9 7v11M7.5 21v-6.5a4.5 4.5 0 0 1 9 0V21M2 21h20M12 7v2"/>',
 stone:'<path d="M7 4h10l4 6-9 11L3 10Z M3 10h18M9 4l3 6 3-6M12 10v11"/>',
 book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2l1.6 2.6 3-.8.8 3 2.6 1.6-1.4 2.6 1.4 2.6-2.6 1.6-.8 3-3-.8L12 22l-1.6-2.6-3 .8-.8-3L4 15.6 5.4 13 4 10.4l2.6-1.6.8-3 3 .8Z"/>'
};
const icon=(id)=>`<svg class="ico" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" viewBox="0 0 24 24" aria-hidden="true">${glyphs[id]}</svg>`;
document.querySelector('#game').innerHTML=`<header><div class="top">
<button class="brand" data-page="home">神峰問道錄<img width="28" height="28" src="/favicon.svg" alt=""></button>
<nav id="nav">${Object.entries({home:'山門',filter:'修煉',dun:'秘境',stats:'觀心',save:'洞府'}).map(([id,name])=>`<button data-page="${id}">${icon(id)}${name}</button>`).join('')}<button data-page="gear" class="gear" aria-label="設定" title="設定">${icon('gear')}<span>設定</span></button></nav>
<div class="tools"><button id="cloud" aria-live="polite" title="同步進度">${icon('sync')}同步中</button><button id="theme" aria-label="切換深淺色">${icon('moon')}</button></div>
</div></header><main id="app" aria-live="polite"><p class="loading">正在開啟修行錄…</p></main><dialog id="zoom"><button id="closeZoom">關閉 ×</button><div id="zoomBody"></div></dialog><div id="msg" role="status"></div>`;
