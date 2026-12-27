// 神峰問道錄 service worker：通知點擊、日後伺服器推播
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
// 伺服器推播（Web Push）：payload 為 {title, body, url}；無載荷時顯示伺服器測試
self.addEventListener("push", (e) => {
  let d = {};
  if (!e.data) { e.waitUntil(self.registration.showNotification("神峰問道錄｜伺服器推播", {body:"山門傳訊已送達。這是測試，無須迎戰。",tag:"server-test",icon:"/mark-192.png",data:{url:"/"}})); return; }
  try { d = e.data?.json() || {}; } catch { d = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "神峰問道錄", { body: d.body || "", tag: d.tag || "news", renotify: true, icon: "/favicon.svg", badge: "/favicon.svg", data: { url: d.url || "/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/", self.location.origin).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of list) {
      if (new URL(c.url).origin !== self.location.origin) continue;
      await c.focus();
      if (url.includes("invade=")) c.postMessage({ type: "invade" });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
