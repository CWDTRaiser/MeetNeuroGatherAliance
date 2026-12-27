// 神峰問道錄 service worker：通知點擊、日後伺服器推播
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
// 伺服器推播（Web Push）：payload 為 {title, body, url}；無載荷時顯示伺服器測試
self.addEventListener("push", (e) => {
  let d = {};
  // 無載荷推播只是叫醒：向伺服器問有沒有進行中的異獸入侵；沒有（或問不到）就當作伺服器測試
  if (!e.data) { e.waitUntil(wake()); return; }
  try { d = e.data?.json() || {}; } catch { d = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "神峰問道錄", { body: d.body || "", tag: d.tag || "news", renotify: true, icon: "/favicon.svg", badge: "/favicon.svg", data: { url: d.url || "/" } }));
});
async function wake() {
  let ev = null;
  try {
    const r = await fetch("/api/invasion", { headers: { "x-game": "v1" }, cache: "no-store", credentials: "same-origin" });
    if (r.ok) { const d = await r.json(), x = d.latest; if (x && typeof x.id === "string" && /^inv-[a-z0-9-]{1,40}$/.test(x.id) && x.deadline > (d.now || Date.now())) ev = x; }
  } catch {}
  if (!ev) {
    // 同門尬廣：別人剛發布的突破公告
    try {
      const r = await fetch("/api/news?wake=1", { headers: { "x-game": "v1" }, cache: "no-store", credentials: "same-origin" });
      const x = r.ok ? (await r.json()).latest : null;
      if (x && typeof x.id === "string" && /^news-[a-z0-9-]{1,40}$/.test(x.id) && Number.isInteger(x.level)) {
        let tpl = {};
        try { tpl = await (await fetch("/news.json")).json(); } catch {}
        const name = String(x.name || "道友").slice(0, 32), pro = x.pronoun === "他" ? "他" : "她";
        const body = (tpl[x.level] || "{name}突破境界了！").replaceAll("{name}", name).replaceAll("{pronoun}", pro);
        return self.registration.showNotification("🎉 同門尬廣", { body, tag: "news-" + x.id, renotify: true, icon: "/mark-192.png", badge: "/favicon.svg", data: { url: "/?news=" + x.id } });
      }
    } catch {}
  }
  if (ev) return self.registration.showNotification("⚠ 異獸入侵山門！", { body: `宗門緊急任務：${Math.max(1, Math.round((ev.deadline - Date.now()) / 6e4))} 分鐘內答 3 題擊退異獸，否則損失靈氣。`, tag: "invade-" + ev.id, renotify: true, requireInteraction: true, icon: "/mark-192.png", badge: "/favicon.svg", data: { url: "/?invade=" + ev.id } });
  return self.registration.showNotification("神峰問道錄｜伺服器推播", { body: "山門傳訊已送達。這是測試，無須迎戰。", tag: "server-test", icon: "/mark-192.png", data: { url: "/" } });
}
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/", self.location.origin).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of list) {
      if (new URL(c.url).origin !== self.location.origin) continue;
      await c.focus();
      if (url.includes("invade=")) c.postMessage({ type: "invade" });
      if (url.includes("news=")) c.postMessage({ type: "news" });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
