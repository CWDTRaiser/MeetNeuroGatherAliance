"use strict";
const { C, cats } = Core, app = document.querySelector("#app");
let bank = [], s = Core.fresh(), page = "home", session = null, ending = null, f = { cats: [], sources: ["board"], y: "", t: "", range: "new" };
const E = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const btn = (label, action, cls = "") => `<button class="${cls}" data-action="${action}">${label}</button>`;
const panel = (x) => `<section class="panel">${x}</section>`;
const bar = (v) => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div>`;
function theme() {
  document.documentElement.dataset.theme = s.theme;
  document.querySelector("#theme").innerHTML = icon(s.theme === "dark" ? "sun" : "moon");
}
let lastPage = "home";
function go(p) {
  if (page !== "chuan") lastPage = page;
  page = p;
  render();
  window.scrollTo(0, 0);
}
function options(items, current, action) {
  return `<div class="chips">${items.map(([v, l]) => btn(E(l), `${action}:${v}`, Array.isArray(current) ? current.includes(v) ? "active" : "" : current === v ? "active" : "")).join("")}</div>`;
}
function sketch() {
  let n = s.level;
  return `<svg viewBox="0 0 180 220" aria-label="${E(s.profile.look)}劍客"><circle cx="90" cy="78" r="61" fill="none" stroke="currentColor" opacity=".12" stroke-width="${n + 1}"/><path d="M5 200L48 154 78 180 120 125 175 200Z" fill="currentColor" opacity=".09"/><path d="M25 211L151 42" stroke="${n > 2 ? "#a23e32" : "currentColor"}" stroke-width="4"/><path d="M137 55l23-25-7 32z" fill="currentColor"/><path d="M63 93Q90 72 116 93L142 184 111 176 115 208H66L70 175 38 185Z" fill="${s.profile.look === "朱衣" ? "#a23e32" : s.profile.look === "白衣" ? "#a3a69e" : "#414944"}" stroke="currentColor" stroke-width="2"/><path d="M69 95L92 132 111 95M75 136L108 136" fill="none" stroke="#e7dcc4" stroke-width="4"/><circle cx="90" cy="69" r="21" fill="#d7b99a" stroke="#343630"/><path d="M66 67Q59 36 90 38Q121 36 114 67L101 55 79 61Z" fill="#343630"/><path d="M82 37L78 22 102 22 98 39Z" fill="currentColor"/>${Array.from({ length: n }, (_, i) => `<circle cx="${90 + 70 * Math.cos(i * 2 * Math.PI / Math.max(n, 1))}" cy="${95 + 70 * Math.sin(i * 2 * Math.PI / Math.max(n, 1))}" r="3" fill="#a23e32"/>`).join("")}${s.profile.pet === "墨鶴" ? '<path d="M130 158q25-30 40 0l-20-5-15 15z" fill="currentColor"/>' : ""}</svg>`;
}
// 洞府立繪：依 public/avatar/manifest.json 疊圖；清單沒載到時退回原本的線稿
let WARDROBE = null;
// 山門背景（public/bg.json 可增加，GPT 交新圖時只要加一筆）與神道榜頭像圖示
let BGS = [{ id: "summit", name: "雲巔（預設）", src: "/summit.png", pos: "center 44%" }];
const ICONS = [["i1", "靈狐"], ["i2", "仙鶴"], ["i3", "古劍"], ["i4", "丹爐"], ["i5", "蓮花"], ["i6", "玉璽"]];
const LAYERS = [["robe", "衣袍"], ["hair", "髮型"], ["gear", "法寶"], ["pet", "靈寵"]];
const LEGACY = { "墨衣": "ink", "白衣": "white", "朱衣": "red", "墨鶴": "crane", "無": "" };
function piece(kind, id) {
  return WARDROBE?.[kind]?.find((x) => x.id === id);
}
function canWear(kind, x) {
  return !!x && (x.price ? !!s.owned?.[kind + ":" + x.id] : s.level >= x.level);
}
function outfit() {
  const p = s.profile, first = (kind) => WARDROBE?.[kind]?.[0]?.id || "";
  const want = { robe: LEGACY[p.look] ?? p.look, hair: p.hair, gear: p.gear, pet: LEGACY[p.pet] ?? p.pet };
  const o = {};
  for (const [kind] of LAYERS) {
    const x = piece(kind, want[kind]);
    o[kind] = canWear(kind, x) ? x.id : kind === "pet" ? "" : first(kind);
  }
  return o;
}
// 立繪套組：manifest.sets 列出各性別、畫風的資料夾；沒有 sets 時只有目前的古典男版
function avatarSets() {
  return WARDROBE?.sets?.length ? WARDROBE.sets : [{ id: "cute-f", name: "可愛・女", gender: "f", style: "cute", dir: "avatar/cute-f" }];
}
function avatarSet() {
  const sets = avatarSets(), g = s.profile.gender, st = s.profile.style;
  return sets.find((x) => x.gender === g && x.style === st) || sets.find((x) => x.style === st) || sets.find((x) => x.gender === g) || sets.find((x) => x.style === "cute") || sets[0];
}
function avatar() {
  if (!WARDROBE) return sketch();
  const o = outfit(), dir = avatarSet().dir.replace(/[^a-z0-9/_-]/gi, ""), src = (k, id) => `/${dir}/${k}_${id}.png`;
  const layers = [o.pet && src("pet", o.pet), `/${dir}/body.png`, src("robe", o.robe), src("hair", o.hair), o.gear && src("gear", o.gear)].filter(Boolean);
  const label = [piece("robe", o.robe)?.name, piece("pet", o.pet)?.name].filter(Boolean).join("、");
  return `<div class="figure" role="img" aria-label="${E(label)}">${layers.map((u) => `<img src="${u}" alt="" loading="lazy" decoding="async">`).join("")}</div>`;
}
function wardrobe() {
  if (!WARDROBE) return `<div class="label">衣裝</div>${options([["墨衣", "墨衣"], ...s.level >= 1 ? [["白衣", "白衣"]] : [], ...s.level >= 3 ? [["朱衣", "朱衣"]] : []], s.profile.look, "look")}<div class="label">靈獸</div>${options([["無", "無"], ...s.level >= 2 ? [["墨鶴", "墨鶴"]] : []], s.profile.pet, "pet")}`;
  const o = outfit(), sets = avatarSets(), cur = avatarSet();
  const genders = [...new Set(sets.map((x) => x.gender))], styles = [...new Set(sets.map((x) => x.style))];
  const look = (genders.length > 1 ? `<div class="label">性別</div><div class="chips">${genders.map((g) => btn({ m: "男", f: "女" }[g] || g, "figset:gender:" + g, cur.gender === g ? "active" : "")).join("")}</div>` : "") + (styles.length > 1 ? `<div class="label">畫風</div><div class="chips">${styles.map((x) => btn({ cute: "可愛", classic: "古典" }[x] || x, "figset:style:" + x, cur.style === x ? "active" : "")).join("")}</div>` : "");
  return look + LAYERS.map(([kind, title]) => `<div class="label">${title}</div><div class="chips wardrobe">${kind === "pet" ? btn("無", "wear:pet:", o.pet ? "" : "active") : ""}${WARDROBE[kind].map((x) => {
    if (canWear(kind, x)) return btn(E(x.name), `wear:${kind}:${x.id}`, o[kind] === x.id ? "active" : "");
    if (x.price) return btn(`${E(x.name)} · ${x.price} 靈石`, `unlock:${kind}:${x.id}`, "locked");
    return `<button class="locked" disabled>${E(x.name)} · ${C.names[x.level]}</button>`;
  }).join("")}</div>`).join("");
}
function home() {
  const x = Core.xp(s), n = s.level, next = C.levels[n + 1], done = Object.keys(s.records).length, today = Object.values(s.events).filter((e) => e.date === Core.day()).length, wrong = Object.values(s.records).filter((r) => r.lastCorrect === false).length, due = Object.values(s.records).filter((r) => r.lastCorrect && Core.due(r)).length, canResume = resumable(), percent = done / bank.length * 100;
  const bg = BGS.find((x) => x.id === s.profile.bg) || BGS[0];
  return `<section class="landscape"><div class="scene" style="--scene:url('${E(bg.src)}');--scene-pos:${E(bg.pos || "center")}${bg.size ? ";--scene-size:" + E(bg.size) : ""}${bg.mpos ? ";--scene-mpos:" + E(bg.mpos) : ""}"></div><div class="wrap">
 <div class="heroText"><div class="identity"><b>${E(s.profile.name)}</b><span class="seal user-text">${E(Core.sectTitle(s))}</span></div>${titleName() ? `<div class="feat-line"><span class="feat-title">${E(titleName())}</span></div>` : ""}
 <div class="realm">${C.names[n]}<span>境</span></div>
 <div class="root">${icon("leaf")}${s.profile.root ? E(cats[s.profile.root]) + "靈根" : "未立靈根"}</div>
 <div class="xp"><div><b>${Core.stage(s, x).label}</b><span>靈氣 <strong>${x.toLocaleString()}</strong>${next ? " / " + next.toLocaleString() : ""}</span></div>
 ${bar(next ? (x - C.levels[n]) / (next - C.levels[n]) * 100 : 100)}
 <div class="distance">${next ? x >= next ? ((s.tribDay === Core.day(new Date()) ? "今日已渡過雷劫，明日可再渡" : "靈氣已滿，可突破至" + C.names[n + 1] + "境") + (Core.xpRoom(s) ? "" : `<br>已達上限 ${Core.xpCap(n).toLocaleString()}，突破後才會再增加`)) : "距" + C.names[n + 1] + "境尚需 " + (next - x).toLocaleString() + " 靈氣" : "已達飛升"}</div></div>
 <div class="heroBtns">${next && x >= next ? (s.tribDay === Core.day(new Date()) ? `<button class="paint" disabled>今日已渡劫</button>` : btn("渡劫突破", "trib", "paint")) : ""}${btn(icon("sword") + (canResume ? "繼續修煉" : "開始修煉"), canResume ? "go:" + resumePage() : "go:filter", next && x >= next ? "secondary" : "paint")}</div>
 </div></div></section>
 <div class="wrap dashboard">${invBanner()}<h2><i></i>今日修行<span></span><time>${Core.day().replaceAll("-", " · ")}</time></h2>
 <div class="overview"><section class="ledger">
 <div><span>${icon("scroll")}今日答題</span><div class="digits">${today}<small>題</small></div></div>
 <div><span>${icon("book")}題庫探索</span><div class="digits">${done}<small>/ ${bank.length.toLocaleString()}</small></div>${bar(percent)}</div></section>
 ${[["wrong", "心魔", wrong, "重練錯題"], ["due", "溫故", due, "到期複習"]].map(([k, name, num, label]) => `<button data-action="quick:${k}" class="quick ${k}"><div class="art"></div><div><b>${name}</b><div class="digits">${num}<small>題</small></div><span>${label}</span></div></button>`).join("")}
 </div>
 ${todayPanel()}
 <h2 class="ways-h"><i></i>修行法門<span></span><time>${icon("stone")} 靈石 ${(s.wallet || 0).toLocaleString()}</time></h2>
 <div class="overview ways">${wayCards([["ret", "閉關", "最長 " + (s.retreat?.best || 0) + " 題", "連續作答，靈氣漸增"], ["go:dun", "秘境", Object.values(s.clears || {}).reduce((a, b) => a + b, 0) + " 次通關", "選門探索，各科題目"], ["go:job", "職業", jobLine(), "靈植・煉丹・符籙・鑄器"]])}</div>
 </div>`;
}
function wayCards(list) {
  return list.map(([k, name, num, label]) => `<button data-action="${k}" class="quick way ${k.replace("go:", "").replace("shop", "save")}"><div><b>${name}</b><div class="sub">${num}</div><span>${label}</span></div></button>`).join("");
}
// 神峰：宗門、神道榜、坊市
function peak() {
  return `<h2 class="sys-h">神峰</h2><div class="overview ways peak">${wayCards([["go:sect", "宗門", s.sect?.id ? `<span class="user-text">${E(Core.sectInfo(s).name)}</span>` : "尚未拜入", s.sect?.id ? Core.RANKS[s.sect.rank].name + "・貢獻 " + s.sect.contrib : "接任務、換貢獻"], ["go:board", "神道榜", s.profile.listed === false ? "你目前不登榜" : boardState ? boardState.cards.length + " 位道友上榜" : "同門排行", "境界、名片與動態"], ["go:shop", "坊市", "靈石 " + (s.wallet || 0).toLocaleString(), "以靈石換符籙丹藥"]])}</div>`;
}
function resumable() {
  return session && (session.mode === "dun" || session.items[session.i]);
}
function resumePage() {
  return session?.mode === "dun" && !session.items[session.i] ? "dun" : "quiz";
}
// 指定主題：題目的 tp 由 scripts/tag_topics.py 依題幹與詳解標題標註（多選＝任一符合）
const TOPIC_GROUPS = [
  ["疾病", [["mg", "MG／肌無力症候群"], ["gbs", "GBS／CIDP"], ["lgs", "Lennox–Gastaut（LGS）"]]],
  ["主題", [["channel", "離子通道病"], ["metamyo", "代謝性肌病"], ["ataxia", "後天性運動失調"]]],
  ["題目形式", [["eeg", "腦波題"], ["img", "影像題"]]],
];
function topicChips() {
  const sel = f.tp || [], n = (k) => bank.filter((q) => q.tp?.includes(k) && f.sources.includes(q.k)).length;
  const my = (s.topics || []).map((t) => { const hit = Core.kwTest(t.kw, t.deep); return btn(`<span class="user-text">${E(t.name)}</span><small>${bank.filter((q) => f.sources.includes(q.k) && hit(q)).length}</small>`, "mytopic:" + t.id, f.my?.includes(t.id) ? "active" : ""); }).join("");
  return `<div class="label">主題（未選＝不限，可多選）</div>${my ? `<div class="topic-g"><small>我的主題</small><div class="chips">${my}</div></div>` : ""}${TOPIC_GROUPS.map(([g, list]) => `<div class="topic-g"><small>${g}</small><div class="chips">${list.map(([k, name]) => btn(`${name}<small>${n(k)}</small>`, "topic:" + k, sel.includes(k) ? "active" : "")).join("")}</div></div>`).join("")}`;
}
// 關鍵字檢索：邊打邊更新題數，不重畫整頁；可存成「我的主題」
function kwBox() {
  return `<div class="label">關鍵字</div><input id="kw" type="search" maxlength="${Core.TOPIC.kw}" value="${E(f.kw || "")}" placeholder="例如：CADASIL、MG, myasthenia" autocomplete="off" aria-label="關鍵字"><p class="muted kw-tip">空格＝都要有；逗號或頓號＝任一即可。搜尋題目、選項與詳解標題。</p><label class="check"><input id="kwdeep" type="checkbox" ${f.deep ? "checked" : ""}> 連詳解內文一起找</label><div id="kwinfo">${kwInfo()}</div>`;
}
function kwInfo() {
  const hit = Core.kwTest(f.kw, f.deep);
  if (!hit) return "";
  const list = bank.filter(hit);
  if (!list.length) return `<p class="notice">題庫裡找不到。可以換個寫法，或勾選「連詳解內文一起找」；題目多半是英文。</p>`;
  return `<div class="kw-hit"><p>整個題庫找到 <b>${list.length}</b> 題</p><details><summary>看看找到哪些題</summary>${list.slice(0, 20).map((q) => `<p><span class="muted">${E(q.src)}</span><br>${E(q.q.slice(0, 90))}${q.q.length > 90 ? "…" : ""}</p>`).join("")}${list.length > 20 ? `<p class="muted">只列前 20 題。</p>` : ""}</details><div class="row kw-save"><input id="kwname" type="text" maxlength="${Core.TOPIC.name}" value="${E(String(f.kw).trim().slice(0, Core.TOPIC.name))}" aria-label="主題名稱">${btn("存成主題", "topicsave", "primary")}</div></div>`;
}
function kwSet() {
  f.kw = document.querySelector("#kw").value.slice(0, Core.TOPIC.kw);
  f.deep = document.querySelector("#kwdeep").checked;
  document.querySelector("#kwinfo").innerHTML = kwInfo();
  countRefresh();
}
globalThis.document?.addEventListener?.("input", (e) => { if (ready && page === "filter" && (e.target?.id === "kw" || e.target?.id === "kwdeep")) kwSet(); });
// 指定題號範圍：選定年度與題型後出現，例如 115 年 A 第 5–18 題；有範圍時依題號順序出題
function numRange() {
  if (!f.y || !f.t) return `<div class="label">題號範圍</div><p class="muted">先選年度與題型，就能指定第幾題到第幾題。</p>`;
  const max = Math.max(0, ...bank.filter((q) => q.k === "board" && q.y === +f.y && q.t === f.t).map(Core.qnum));
  if (!max) return "";
  return `<div class="label">題號範圍 · ${E(f.y)} 年 ${f.t === "AII" ? "AⅡ" : E(f.t)}（共 ${max} 題）</div><div class="row num-range"><span>第</span><input id="qfrom" type="number" inputmode="numeric" min="1" max="${max}" value="${f.from || ""}" placeholder="1"><span>題到第</span><input id="qto" type="number" inputmode="numeric" min="1" max="${max}" value="${f.to || ""}" placeholder="${max}"><span>題</span>${f.from || f.to ? btn("清除", "numclear") : ""}</div>`;
}
function countLine(count, ret) {
  return `<p id="fcount" class="muted" style="margin-top:14px">符合 ${count} 題${!count ? "；請調整篩選。" : ""}</p><button id="fstart" class="primary full" data-action="start" ${count ? "" : "disabled"}>${ret ? "開始閉關" : "開始"} · ${ret ? Math.min(count, 200) : count} 題</button>`;
}
function numSet() {
  const max = Math.max(0, ...bank.filter((q) => q.k === "board" && q.y === +f.y && q.t === f.t).map(Core.qnum));
  const clamp = (x) => { const n = Math.round(+x); return n >= 1 ? Math.min(n, max) : ""; };
  let a = clamp(document.querySelector("#qfrom")?.value), b = clamp(document.querySelector("#qto")?.value);
  if (a && b && a > b) [a, b] = [b, a];
  const switched = (a || b) && !f.from && !f.to && f.range === "new";
  if (switched) f.range = "all";   // 指定題號通常是要做那幾題，不只沒做過的
  f.from = a; f.to = b;
  // 不整頁重繪（會搶走另一個輸入框的焦點），只更新題數與開始按鈕
  if (switched) document.querySelectorAll('[data-action^="range:"]').forEach((el) => el.classList.toggle("active", el.dataset.action === "range:all"));
  countRefresh();
}
function countRefresh() {
  const box = document.querySelector("#fcount");
  if (box) { const tmp = document.createElement("div"); tmp.innerHTML = countLine(Core.filter(bank, s, f).length, UI.mode === "ret"); box.nextElementSibling?.remove(); box.replaceWith(...tmp.children); }
}
globalThis.document?.addEventListener?.("input", (e) => { if (ready && page === "filter" && (e.target?.id === "qfrom" || e.target?.id === "qto")) numSet(); });
function filters() {
  let count = Core.filter(bank, s, f).length;
  const ret = UI.mode === "ret", job = UI.mode === "job";
  return panel(`<h2>選擇修煉</h2><div class="label">修煉方式</div><div class="chips">${btn("一般修煉", "trainmode:normal", ret || job ? "" : "active")}${btn("閉關", "trainmode:ret", ret ? "active" : "")}${btn("職業", "trainmode:job", job ? "active" : "")}</div>${ret ? `<p class="muted">閉關：連續作答（對錯都算），靈氣加成隨連續題數提高，最多 200 題；離開超過 15 分鐘重新計算。傳音浮球閉關中隱藏。</p>` : ""}${job ? `<div class="chips">${Object.entries(Core.JOBS).map(([k, x]) => btn(x.name, "jobpick:" + k, jobOf() === k ? "active" : "")).join("")}</div><p class="muted">${E(jobStatus(jobOf()))}。靈氣照常計算；答對推進職業，答錯不退職業進度。</p>` : ""}${resumable() ? btn("繼續" + modeName() + (session.items[session.i] ? " · 第 " + (session.i + 1) + " 題" : ""), "go:" + resumePage(), "full") : ""}<div class="label">題源</div>${options([["board", "神專考古"], ["past", "兒專"]], f.sources, "source")}${kwBox()}<div class="label">科別（未選＝全部）</div>${options(Object.entries(cats), f.cats, "cat")}${topicChips()}<div class="label">範圍</div>${options([["new", "沒做過"], ["due", "到期複習"], ["wrong", "錯題"], ["star", "珍藏"], ["doubt", "存疑"], ["all", "全部"]], f.range, "range")}<div class="label">年度 · 僅神專</div>${options([["", "不限"], ...Array.from({ length: 6 }, (_, i) => [String(110 + i), String(110 + i)])], f.y, "year")}<div class="label">題型 · 僅神專</div>${options([["", "不限"], ["A", "A"], ["AII", "AⅡ"], ["C", "C"], ["K", "K"]], f.t, "type")}${numRange()}${countLine(count, ret)}`);
}
// 詳解 HTML 只留安全標籤：段落、粗體、清單、表格、https 連結
function richText(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html"), ok = new Set(["P", "STRONG", "EM", "UL", "OL", "LI", "BR", "A", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD"]);
  const walk = (n) => [...n.childNodes].map((c) => {
    if (c.nodeType === 3) return E(c.textContent);
    if (c.nodeType !== 1) return "";
    const t = c.tagName, inner = walk(c);
    if (!ok.has(t)) return inner;
    if (t === "A") { const h = c.getAttribute("href") || ""; return h.startsWith("https://") ? `<a href="${E(h)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : inner; }
    const cls = c.getAttribute("class");
    // 四欄以上的表在手機上左右滑，不把字擠成一直行
    if (t === "TABLE") { const n = c.querySelector("tr")?.children.length || 0; return `<div class="tw"><table${n > 3 ? ` class="wide${n > 4 ? " w5" : ""}"` : ""}>${inner}</table></div>`; }
    return `<${t.toLowerCase()}${cls === "caution" || cls === "srcline" ? ` class="${cls}"` : ""}>${inner}</${t.toLowerCase()}>`;
  }).join("");
  return walk(doc.body.firstChild);
}
// ── 上一題／下一題：答案依題號存在 session.results，可回看已答、先跳過未答 ──
const answers = () => (session.results ||= {});
const answered = (q) => !!q && !!answers()[q.id];
function view(i) {
  session.i = i;
  session.cut = null;
  session.result = answers()[session.items[i]?.id] || null;
}
function nextIndex() {
  const n = session.items.length;
  if (session.i + 1 < n) return session.i + 1;
  const j = session.items.findIndex((q) => !answered(q));
  return j < 0 ? n : j;
}
function skipIndex() {
  const n = session.items.length;
  for (let k = 1; k < n; k++) { const j = (session.i + k) % n; if (!answered(session.items[j])) return j; }
  return -1;
}
function navRow(a) {
  const prev = session.i > 0 ? btn("‹ 上一題", "prev") : "", reviewing = session.mode === "dun" && session.back !== undefined;
  const skip = !a && session.mode !== "dun" && session.mode !== "trib" && skipIndex() >= 0 ? btn("先寫下一題 ›", "skip") : "";   // 渡劫不能跳題（縮地符仍可用）
  const back = reviewing ? btn(session.back >= session.items.length ? "回到選門" : "回到目前這題", "backnow") : "";
  return prev || skip || back ? `<div class="row qnav">${prev}${back}${skip}</div>` : "";
}
function quiz() {
  let q = session?.items[session.i];
  if (!q) return panel(`<h2>修行告一段落</h2><p>本次完成 ${Object.keys(session?.results || {}).length} 題。</p>${btn("返回山門", "go:home", "primary full")}`);
  let a = session.result, m = s.marks[q.id] || {}, cut = session.cut || [];
  return `${modeBar()}<div class="row"><span class="seal">${E(q.src)}</span><span class="muted">${session.mode === "dun" ? "" : session.i + 1 + " / " + session.items.length}</span></div>${navRow(a)}${panel(`<p class="muted">${E(cats[q.c])} · ${["", "易", "中", "難"][q.d]}</p><div class="question">${E(q.q)}</div>${(q.f || []).map((p, i) => `<button class="fig" data-action="zoom:${i}"><img data-plate="${E(p)}" alt="考題附圖 ${i + 1}" loading="lazy">點擊放大</button>`).join("")}${q.o.map((o, i) => !a && cut.includes(i) ? "" : `<button class="option ${a && i === q.a ? "right" : a && i === a.choice ? "bad" : ""}" data-action="answer:${i}" ${a ? "disabled" : ""}>${String.fromCharCode(65 + i)}. ${E(o)}${a && i === q.a ? " ✓ 正解" : a && i === a.choice ? " ✗ 答錯" : ""}</button>`).join("")}`)}${a ? panel(`<h3>${a.correct ? "✓ 答對" : "✗ 答錯"} · 靈氣 ${a.delta >= 0 ? "+" : ""}${a.delta}</h3>${a.shield ? `<div class="heart-saved"><img src="/ink/heart.png" alt=""><div><b>護心丹生效</b><span>抵銷了這次錯誤：${session.mode === "trib" ? "不扣渡劫護體" : session.mode === "dun" ? "不扣秘境護體" : "不扣靈氣"}</span></div></div>` : ""}${outcome(a)}<p>正解：${String.fromCharCode(65 + q.a)}. ${E(q.o[q.a])}</p>${explain(q)}`) : ""}${a ? noteBox(q) : tools() + `<div id="askbox">${askBox(q)}</div>`}<div class="row">${btn(m.star ? "★ 已珍藏" : "☆ 珍藏", "mark:star", m.star ? "active" : "")}${btn(m.doubt ? "已存疑" : "存疑", "mark:doubt", m.doubt ? "active" : "")}</div><div class="sticky">${session.mode ? btn("暫離", "go:home") + btn(quitName(), "quit") : btn("退出", "go:filter")}${a ? btn(session.mode === "dun" && session.back !== undefined ? "下一題" : nextName(), "next", "primary") : '<span class="muted">選擇答案即提交</span>'}</div>`;
}
// 出處與詳解：作答後與珍藏清單共用
function explain(q) {
  return `<div class="label">出處</div><p>${E(q.r || "題庫未提供")}</p>${q.u?.startsWith("https://") ? `<p><a href="${E(q.u)}" target="_blank" rel="noopener noreferrer">${q.k === "board" ? "查看官方原卷" : "查看題庫參考連結"}</a></p>` : ""}<div class="label">詳解</div>${q.xh ? `<p class="notice">Claude 撰寫；部分已對照教科書，見文末頁碼</p><div class="xh">${richText(q.xh)}</div>` : q.e ? `<p class="notice">${q.k === "past" ? "AI 產生，未經核對" : "題庫附註，非官方詳解；來源尚未核對"}</p><p class="question">${E(q.e)}</p>` : "<p>學會沒有附詳解</p>"}`;
}
// 觀心四個分頁
const VIEW = { heart: "心魔與心法", fav: "珍藏", cat: "各科統計", day: "日期統計" };
let viewTab = "heart", daySpan = 14;
function stats() {
  return `<div class="ch-tabs view-tabs" role="tablist">${Object.entries(VIEW).map(([k, n]) => `<button type="button" role="tab" aria-selected="${viewTab === k}" data-action="view:${k}" class="${viewTab === k ? "active" : ""}">${n}</button>`).join("")}</div>` + { heart: heartTab, fav: favs, cat: catTab, day: dayTab }[viewTab]();
}
function heartTab() {
  const wrongN = Object.values(s.records).filter((r) => r.lastCorrect === false).length;
  return panel(`<h2>煉化心魔</h2><p class="muted">最近一次答錯的題目就是心魔。寫下不懂的地方，整理成講義後化為心法。</p>${btn("煉化心魔 · " + wrongN + " 題", "go:mind", "primary full")}`) + topicPanel() + manualList();
}
function catTab() {
  let groups = Object.entries(cats).map(([k, l]) => {
    let all = bank.filter((q) => q.c === k), r = all.map((q) => s.records[q.id]).filter(Boolean), p = r.length ? Math.round(r.filter((x) => x.lastCorrect).length / r.length * 100) : null;
    return { k, l, n: all.length, done: r.length, p };
  });
  let weak = groups.filter((g) => g.p !== null && g.p < 90).sort((a, b) => a.p - b.p)[0];
  return panel(`<h2>各科掌握度</h2><p class="muted">以最近一次作答計算；未作答不計入正確率。</p>${weak ? btn("補強 " + weak.l, "weak:" + weak.k, "primary full") : ""}${groups.map((g) => `<div class="stat"><strong>${g.l}</strong> · ${g.p === null ? "尚未作答" : g.p + "%"} <span class="muted">${g.done}/${g.n}</span>${bar(g.p || 0)}</div>`).join("")}`) + panel(`<h3>年度首次正確率</h3>${[110, 111, 112, 113, 114, 115].map((y) => {
    let r = bank.filter((q) => q.y === y).map((q) => s.records[q.id]).filter(Boolean);
    return `<p>${y} 年 · ${r.length ? Math.round(r.filter((x) => x.first).length / r.length * 100) + "%" : "尚未作答"}（${r.length}/${bank.filter((q) => q.y === y).length}）</p>`;
  }).join("")}`);
}
function dayTab() {
  const by = {}, today = Core.day();
  for (const e of Object.values(s.events)) { const d = by[e.date] ||= { n: 0, ok: 0 }; d.n++; if (e.correct ?? e.delta > 0) d.ok++; }
  const span = (n) => Array.from({ length: n }, (_, i) => Core.add(today, -i)), sum = (days) => days.reduce((a, d) => ({ n: a.n + (by[d]?.n || 0), ok: a.ok + (by[d]?.ok || 0) }), { n: 0, ok: 0 });
  const rate = (x) => x.n ? Math.round(x.ok / x.n * 100) + "%" : "—", days = span(daySpan), top = Math.max(10, ...days.map((d) => by[d]?.n || 0));
  return panel(`<h2>日期答題統計</h2><div class="day-sum">${[["今天", sum([today])], ["近 7 天", sum(span(7))], ["累計", sum(Object.keys(by))]].map(([l, x]) => `<div><span class="muted">${l}</span><b>${x.n.toLocaleString()} 題</b><span class="muted">答對 ${rate(x)}</span></div>`).join("")}</div><p class="muted">共有 ${Object.keys(by).length} 天作答。</p><div class="chips">${[14, 30].map((n) => btn(`近 ${n} 天`, "dayspan:" + n, daySpan === n ? "active" : "")).join("")}</div>${days.map((d) => `<div class="day-row"><span>${d.slice(5)}</span>${bar((by[d]?.n || 0) / top * 100)}<span>${by[d]?.n || 0} 題</span><span class="muted">${by[d] ? rate(by[d]) : ""}</span></div>`).join("")}`);
}
// 我的主題：練習，或匯出題單請 Claude 寫成心法
let topicOpen = "", topicDrop = "";
const topicOf = (id) => (s.topics || []).find((t) => t.id === id);
const topicQs = (t) => bank.filter(Core.kwTest(t.kw, t.deep));
function topicPanel() {
  const list = s.topics || [];
  return panel(`<h2>我的主題</h2><p class="muted">在「選擇修煉」用關鍵字找題目，按「存成主題」就會出現在這裡。</p>${list.map((t) => {
    const qs = topicQs(t), done = qs.filter((q) => s.records[q.id]).length;
    return `<div class="my-topic"><b class="user-text">${E(t.name)}</b><p class="muted"><span class="user-text">${E(t.kw)}</span>${t.deep ? "（含詳解內文）" : ""} · 做過 ${done} / ${qs.length} 題</p><div class="row">${qs.length ? btn("練習", "topicgo:" + t.id, "primary") + btn("做成講義", "topicopen:" + t.id) : ""}${btn(topicDrop === t.id ? "確定刪除" : "刪除", "topicdel:" + t.id)}</div>${topicOpen === t.id ? `<div class="slot-info"><p>把題單交給 Claude，寫好的講義會在更新後出現在下方「內功心法」。</p><div class="row">${btn("上傳到 GitHub", "topicgit:" + t.id, "primary")}${btn("下載題單", "topicfile:" + t.id)}${btn("複製文字", "topiccopy:" + t.id)}</div><p class="muted">上傳會開啟 GitHub 新增檔案頁，按 Commit 才會存入；GitHub 上的內容是公開的。</p></div>` : ""}</div>`;
  }).join("")}${btn("用關鍵字找題目", "go:filter", "full")}`);
}
function topicExport(kind, t) {
  const qs = topicQs(t), head = `# 心法題單：${t.name}\n\n- 關鍵字：${t.kw}${t.deep ? "（含詳解內文）" : ""}\n- 日期：${Core.day()}；共 ${qs.length} 題\n- 請 Claude 依這些題目與教科書寫成一篇複習講義，放進內功心法。\n\n`;
  const full = head + qs.map((q) => `- ${q.id}（${q.src}）${(q.lb || q.q.slice(0, 80)).replace(/\s+/g, " ")}`).join("\n") + "\n";
  sheetExport(kind, full, `心法題單_${Core.day()}_${t.name.replace(/[^\p{L}\p{N}_-]/gu, "") || "topic"}.md`, "心法題單/", head + "題號：" + qs.map((q) => q.id).join(" ") + "\n");
}
// 洞府三個分頁都先畫好，切換時只換顯示，角色頁還沒儲存的字不會不見
const CAVE = { char: "角色", friend: "好友", bag: "介子空間" };
let cave = "char";
function caveTabs() {
  const n = friendsState?.incoming?.length;
  return `<div class="ch-tabs cave-tabs" role="tablist">${Object.entries(CAVE).map(([k, name]) => `<button type="button" role="tab" aria-selected="${cave === k}" data-action="cave:${k}" class="${cave === k ? "active" : ""}">${name}${k === "friend" && n ? `<i>${n}</i>` : ""}</button>`).join("")}</div>`;
}
function caveOpen(k) {
  cave = CAVE[k] ? k : "char";
  if (page !== "save") return go("save");
  document.querySelector(".cave-tabs").outerHTML = caveTabs();
  for (const x of Object.keys(CAVE)) document.querySelector("#cave-" + x).hidden = x !== cave;
}
function settings() {
  document.querySelector("#cave-char")?.remove();   // 重畫時名片預覽以存檔為準，不讀舊表單
  const part = (k, html) => `<div id="cave-${k}" role="tabpanel" aria-label="${CAVE[k]}" ${cave === k ? "" : "hidden"}>${html}</div>`;
  return caveTabs() + part("bag", bagPanel()) + part("friend", friendsPanel()) + part("char", charPanel());
}
function charPanel() {
  return panel(`<h2>角色</h2><div class="avatar">${avatar()}</div><div id="card-preview">${cardPreview()}</div><label>道號<input id="name" type="text" maxlength="32" value="${E(s.profile.name)}"></label><label>本命靈根 <select id="root"><option value="">未選擇</option>${Object.entries(cats).map(([k, l]) => `<option value="${k}" ${s.profile.root === k ? "selected" : ""}>${l}</option>`).join("")}</select></label><div class="label">神道榜頭像</div><div class="icon-pick">${[["char", ""], ...ICONS].map(([id, n]) => `<button type="button" data-action="pickicon:${id}" class="${(s.profile.icon || "char") === id ? "active" : ""}" aria-label="${id === "char" ? "角色立繪" : n}">${id === "char" ? `<span class="card-fig">${cardFigure(myCard().avatar.dir ? { ...myCard().avatar, icon: "" } : {})}</span>` : `<img src="/ink/card/${id}.png" alt="">`}<small>${id === "char" ? "角色" : n}</small></button>`).join("")}</div><div class="label">山門背景</div><div class="bg-pick">${BGS.map((b) => `<button type="button" data-action="pickbg:${b.id}" class="${(s.profile.bg || BGS[0].id) === b.id ? "active" : ""}"><img src="${E(b.src)}" alt="" loading="lazy"><small>${E(b.name)}</small></button>`).join("")}</div><label>簽名檔<input id="sign" type="text" maxlength="60" value="${E(s.profile.sign || "")}" placeholder="一句話，顯示在神道榜名片上"></label><div class="card-opts"><label class="check"><input id="listed" type="checkbox" ${s.profile.listed !== false ? "checked" : ""}> 登上神道榜</label><label class="check"><input id="showst" type="checkbox" ${s.profile.showStatus !== false ? "checked" : ""}> 顯示上線狀態（關閉時別人看到「離線中」）</label></div>${btn(`成就與稱號 · ${Core.achievements(s).filter((a) => a.done).length}${titleName() ? "（佩戴：" + E(titleName()) + "）" : ""}`, "go:feats", "full")}${wardrobe()}<p class="muted">${WARDROBE ? "造型隨境界解鎖，部分可在此以靈石購得。" : "白衣：煉氣；墨鶴：築基；朱衣：金丹。"}</p>${btn("儲存角色", "profile", "primary full")}`);
}

// ── 合併版新增：閉關、天劫、秘境、坊市 ──
const DOOR = { beast: ["妖獸", "一般題，答錯損一點護體"], fierce: ["兇獸", "偏難，靈氣 ×1.5"], chest: ["寶箱", "不必作答，得靈石或道具"], spring: ["靈泉", "恢復一點護體"], odd: ["奇遇", "可能是寶物，也可能是心魔題"], boss: ["守關大妖", "連答對 " + Core.DUN.boss + " 題，靈氣 ×2"] };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const dunOf = (id) => Core.duns.find((d) => d.id === id);
function modeName() {
  return { trib: "渡劫", ret: "閉關", dun: "探索秘境", inv: "抵禦異獸", job: Core.JOBS[session?.meta?.job]?.verb }[session?.mode] || "修煉";
}
function quitName() {
  return { trib: "放棄渡劫", ret: "出關", dun: "離開秘境", inv: "撤離", job: "收工" }[session.mode];
}
function nextName() {
  const m = session.meta || {};
  if (session.mode === "trib" && (m.ok >= m.need || m.bad >= m.lives)) return "看結果";
  if (session.mode === "inv") return invHits() >= Core.INVADE.need || invLeft() <= 0 ? "看戰果" : "下一題";
  if (session.mode === "dun") return m.hp <= 0 ? "看結果" : m.cur === "boss" && m.boss < Core.DUN.boss ? "再戰大妖" : "繼續前進";
  return "下一題";
}
function hearts(n, max) {
  return `<span class="hearts" aria-label="護體 ${n}/${max}">${"◆".repeat(Math.max(0, n))}<i>${"◇".repeat(Math.max(0, max - n))}</i></span>`;
}
function modeBar() {
  const m = session.meta || {};
  if (session.mode === "trib") return `<div class="mode trib"><b>天劫 · ${C.names[m.to]}境</b><span>答對 ${m.ok} / ${m.need}</span>${hearts(m.lives - m.bad, m.lives)}</div>`;
  if (session.mode === "ret") {
    const n = Core.retreatCount(s), lv = Core.retreatLevel(n);
    return `<div class="mode ret"><b>閉關 · 連續 ${n} 題</b><span>靈氣 ×${(1 + lv * C.ret.add).toFixed(1)}</span><span class="muted">${lv < C.ret.max ? "再 " + (C.ret.every - n % C.ret.every) + " 題升一重" : "已達最高重"}</span></div>`;
  }
  if (session.mode === "inv") return `<div class="mode inv"><b>異獸入侵山門</b><span>已應戰 ${invHits()} / ${Core.INVADE.need}</span><span class="inv-clock">${clock(invLeft())}</span></div>`;
  if (session.mode === "job") return `<div class="mode job"><b>${E(Core.JOBS[m.job].verb)} · ${E(Core.JOBS[m.job].name)} Lv.${Core.jobLv(Core.jobs(s)[m.job].xp)}</b><span>${E(jobStatus(m.job))}</span></div>`;
  if (session.mode === "dun") return `<div class="mode dun"><b>${E(dunOf(m.id)?.name)} · 第 ${m.floor + 1} 層</b><span>${m.cur ? DOOR[m.cur][0] : ""}</span>${hearts(m.hp, Core.DUN.hp)}</div>`;
  return "";
}
function outcome(a) {
  const m = session.meta || {}, out = [];
  if (a.capped) out.push("靈氣已達這個境界的上限，突破後才會再增加");
  if (session.mode === "ret" && a.rl) out.push("閉關第 " + a.rl + " 重加成");
  if (session.mode === "job" && a.correct) out.push({ plant: "靈田澆灌 +1", dan: "丹爐添火 +1", fu: "符力 +1", forge: "鍛造 +1" }[m.job]);
  if (session.mode === "trib") out.push(m.ok >= m.need ? "雷劫已散，可以突破" : m.bad >= m.lives ? "護體已破，這次渡劫失敗" : "還需答對 " + (m.need - m.ok) + " 題");
  if (session.mode === "dun" && m.hp <= 0) out.push("護體耗盡，只能退出秘境");
  return out.length ? `<p class="notice">${out.join("；")}</p>` : "";
}
function tools() {
  const b = Core.bag(s), m = session.meta || {}, list = [["eye", "天眼符"], ["shift", "縮地符"], ["heart", "護心丹"], ["qi", "聚靈丹"], ["compass", "探幽盤"], ["stormgem", "引雷晶"]].filter(([k]) => b[k] > 0 && !(k === "eye" && session.cut) && (k !== "compass" || Core.dunFork(session) >= 0) && (k !== "stormgem" || session.mode === "trib" && !m.storm));
  const buff = Core.buffs(s);
  const on = [buff.heart ? "🛡 護心丹生效中：下一次答錯會被抵銷" : "", buff.qi ? "聚靈丹剩 " + buff.qi + " 次" : "", m.stormOn ? "⚡ 引雷晶：這題答對多 " + Core.BOOST.storm + " 靈氣" : ""].filter(Boolean).join("　");
  return list.length || on ? `<div class="row tools-row">${list.map(([k, n]) => btn(n + " ×" + b[k], "use:" + k)).join("")}${on ? `<span class="muted">${on}</span>` : ""}</div>` : "";
}
function shop() {
  const b = Core.bag(s), buff = Core.buffs(s);
  return panel(`<div class="page-head"><h2>坊市</h2>${btn("看我的道具", "cave:bag")}</div><h3>靈石 ${(s.wallet || 0).toLocaleString()}</h3><p class="muted">首次答對一題得 ${C.stones.first} 靈石，之後每次答對得 ${C.stones.again}；渡劫、秘境通關另有獎勵。</p><div class="goods">${Object.entries(Core.items).filter(([, it]) => !it.craft).map(([k, it]) => `<div class="good"><b>${it.name}</b><span class="muted">${it.text}</span><span>持有 ${b[k] || 0}</span><div class="row">${btn(it.price + " 靈石購買", "buy:" + k, "")}${(k === "heart" || k === "qi") && b[k] > 0 ? btn("服用", "use:" + k) : ""}${k === "merit" && b[k] > 0 && s.sect?.id && s.merit !== s.sect.id ? btn("使用", "use:merit") : ""}${(k === "dew" || k === "ember") && b[k] > 0 ? btn("去職業頁用", "go:job") : ""}</div></div>`).join("")}</div>${buff.heart || buff.qi || s.merit && s.merit === s.sect?.id ? `<p class="notice">${buff.heart ? "護心丹生效中。" : ""}${buff.qi ? "聚靈丹剩 " + buff.qi + " 次。" : ""}${s.merit && s.merit === s.sect?.id ? "同門帖生效中：下次宗門任務 +" + Core.BOOST.merit + " 貢獻。" : ""}</p>` : ""}`);
}
// 介子空間（洞府的道具欄）：每種道具有幾個，點一下看用途
const BAG_HOW = { eye: "作答時使用。", shift: "作答時使用。", heart: "可在這裡服用，或作答時使用。", qi: "可在這裡服用，或作答時使用。", dew: "到職業頁，對一株生長中的靈植使用。", ember: "到職業頁，投入丹爐。", merit: "可在這裡使用，要先拜入宗門。", compass: "秘境作答前使用。退回的題目不算答錯；面對守關大妖時不能用。", stormgem: "渡劫作答時使用。", aid: "在閉關或秘境作答時按「向道友求助」使用。其他時候求助不用符。", ward: "渡劫時自動使用；坊市不賣，由符籙師畫成。" };
let bagPick = "";
function bagPanel() {
  const b = Core.bag(s), it = Core.items[bagPick], n = b[bagPick] || 0;
  const act = !it ? "" : n && ["heart", "qi", "merit"].includes(bagPick) ? btn(bagPick === "merit" ? "使用" : "服用", "use:" + bagPick, "primary") : n && (bagPick === "dew" || bagPick === "ember") ? btn("去職業頁", "go:job") : !n && !it.craft ? btn(`去坊市買 · ${it.price} 靈石`, "go:shop") : "";
  return `<section class="panel" id="bag"><div class="page-head"><h2>介子空間</h2>${btn("去坊市", "go:shop")}</div><p class="muted">共 ${Object.keys(Core.items).reduce((a, k) => a + (b[k] || 0), 0)} 件，點道具看用途。</p><div class="bag">${Object.entries(Core.items).map(([k, x]) => `<button data-action="bagpick:${k}" class="slot${b[k] ? "" : " none"}${k === bagPick ? " active" : ""}" aria-label="${x.name}，持有 ${b[k] || 0}"><img src="/ink/${k === "ward" ? "fu/ward" : k}.png" alt=""><span>${x.name}</span><strong>${b[k] || 0}</strong></button>`).join("")}</div>${it ? `<div class="slot-info"><p><b>${it.name}</b>　持有 ${n}</p><p>${it.text}</p><p class="muted">${BAG_HOW[bagPick] || ""}</p>${act}</div>` : ""}</section>`;
}
// 只換道具欄，不重畫整頁，免得洗掉洞府表單裡還沒儲存的字
function bagRefresh() {
  const el = page === "save" && document.querySelector("#bag");
  if (!el) return false;
  el.outerHTML = bagPanel();
  return true;
}
// ── 珍藏與存疑（觀心頁進入）──
const FAV = { star: "珍藏", doubt: "存疑" }, FAV_STEP = 30;
let fav = { tab: "star", cat: "", open: "", max: FAV_STEP };
const favAll = (k) => bank.filter((q) => s.marks[q.id]?.[k]);
const favList = () => bank.filter((q) => (s.marks[q.id]?.[fav.tab] || q.id === fav.open) && (!fav.cat || q.c === fav.cat));
function favs() {
  const all = favAll(fav.tab), list = favList(), ready = list.filter((q) => s.marks[q.id]?.[fav.tab]).length;
  const chips = Object.keys(cats).filter((c) => c === fav.cat || all.some((q) => q.c === c));
  const row = (q) => {
    const on = fav.open === q.id, m = s.marks[q.id] || {};
    return `<article class="fav${on ? " open" : ""}"><button data-action="favopen:${E(q.id)}" aria-expanded="${on}"><span class="muted">${E(q.src)} · ${E(cats[q.c])} · ${["", "易", "中", "難"][q.d]}</span><span class="stem">${E(q.q)}</span></button>${on ? `${(q.f || []).map((p, i) => `<button class="fig" data-action="zoom:${i}"><img data-plate="${E(p)}" alt="考題附圖 ${i + 1}" loading="lazy">點擊放大</button>`).join("")}${q.o.map((o, i) => `<div class="fav-opt${i === q.a ? " right" : ""}">${letter(i)}. ${E(o)}${i === q.a ? " ✓ 正解" : ""}</div>`).join("")}${explain(q)}<div class="row fav-act">${Object.entries(FAV).map(([k, n]) => btn(m[k] ? "取消" + n : "加入" + n, `favmark:${k}:${E(q.id)}`)).join("")}</div>` : ""}</article>`;
  };
  return panel(`<h2>珍藏與存疑</h2><div class="chips">${Object.entries(FAV).map(([k, n]) => btn(`${n} ${favAll(k).length}`, "favtab:" + k, fav.tab === k ? "active" : "")).join("")}</div>${chips.length ? `<div class="label">科別</div><div class="chips">${btn("全部", "favcat:", fav.cat ? "" : "active")}${chips.map((c) => btn(cats[c], "favcat:" + c, fav.cat === c ? "active" : "")).join("")}</div>` : ""}<p></p>${ready ? btn(`練習這 ${ready} 題`, "favgo", "primary full") : `<p class="muted">這裡沒有題目。作答時按「${FAV[fav.tab]}」，題目就會收進來。</p>`}`) + (list.length ? panel(list.slice(0, fav.max).map(row).join("") + (list.length > fav.max ? btn(`再看 ${Math.min(FAV_STEP, list.length - fav.max)} 題`, "favmore", "full") : "")) : "");
}
// ── 職業：靈植、煉丹、符籙、鑄器（圖由 GPT 畫，檔案還沒到時先顯示表情符號） ──
const CUSTOM = [["團子", "🍡"], ["大福", "🍥"], ["糕點", "🍰"], ["茶飲", "🧋"], ["麵", "🍜"], ["飯糰", "🍙"], ["圓餅", "🍕"], ["遊戲", "🎮"], ["書", "📖"], ["電影", "🎬"], ["旅行", "🧳"], ["禮物", "🎁"]];
const JOBPIC = { plant: ["/ink/job/plant.png", "🌱"], dan: ["/ink/job/dan.png", "🔥"], fu: ["/ink/job/fu.png", "📜"], forge: ["/ink/job/qi.png", "🔨"] };
const RELICPIC = { jade: "💠", bell: "🔔", mirror: "🪞", sword: "🗡️" };
const pic = (src, alt, cls = "") => `<img class="ph ${cls}" src="${E(src)}" alt="" data-alt="${E(alt)}" loading="lazy">`;
const cpic = (n) => pic(`/ink/custom/c${String(n).padStart(2, "0")}.png`, CUSTOM[n - 1]?.[1] || "🎁", "ci");
globalThis.document?.addEventListener?.("error", (e) => {
  const t = e.target;
  if (!t?.matches?.("img.ph")) return;
  const sp = document.createElement("span");
  sp.className = t.className.replace(/\bph\b/, "ph-alt");
  sp.textContent = t.dataset.alt || "";
  t.replaceWith(sp);
}, true);
let arm = "";   // 需要按兩次確認的動作
const jobOf = () => Core.JOBS[UI.job] ? UI.job : "plant";
function jobStatus(k) {
  const j = Core.jobs(s)[k];
  if (k === "plant") {
    const grow = j.plots.filter((p) => p && p.got < p.need).length, ripe = j.plots.filter((p) => p && p.got >= p.need).length;
    return grow ? `澆灌 ${grow} 株靈植${ripe ? `，${ripe} 株可採收` : ""}` : ripe ? `${ripe} 株靈植可採收` : "靈田沒有生長中的靈植，答對只累積經驗";
  }
  if (k === "dan") {
    const p = j.pot;
    if (!p) return "丹爐空著，答對只累積經驗";
    const name = p.rec === "custom" ? p.name : Core.items[p.rec].name;
    return p.ok >= p.need ? `${name}火候已足，可以開爐（成丹率 ${Core.danRate(s)}%）` : `${name} 火候 ${p.ok} / ${p.need}・成丹率 ${Core.danRate(s)}%`;
  }
  return k === "fu" ? `符力 ${j.pts}` : `鍛造 ${j.pts}`;
}
function jobLine() {
  if (!s.jobs) return "尚未入門";
  const open = (s.vouchers || []).filter((v) => !v.used).length, top = Object.keys(Core.JOBS).sort((a, b) => s.jobs[b]?.xp - s.jobs[a]?.xp)[0];
  return `${Core.JOBS[top].name} Lv.${Core.jobLv(s.jobs[top]?.xp || 0)}${open ? `・兌換券 ${open}` : ""}`;
}
const radios = (name) => +(document.querySelector(`input[name="${name}"]:checked`)?.value || 0);
const iconPick = (name) => `<div class="ipick">${CUSTOM.map((c, i) => `<label title="${c[0]}"><input type="radio" name="${name}" value="${i + 1}" ${i ? "" : "checked"}>${cpic(i + 1)}</label>`).join("")}</div>`;
const needPick = (name) => `<div class="chips">${Core.JOB.grow.map((n, i) => `<label class="pickchip"><input type="radio" name="${name}" value="${n}" ${i ? "" : "checked"}>答對 ${n} 題</label>`).join("")}</div>`;
function plantHall(j) {
  const open = Core.plotsOpen(s);
  return `<div class="plots">${j.plots.map((p, i) => {
    if (i >= open) return `<div class="plot locked">${pic("/ink/plant/empty.png", "🟫", "pst")}<b>荒地</b><span class="muted">靈植師 Lv.2 開墾</span></div>`;
    if (!p) return `<div class="plot jobform">${pic("/ink/plant/empty.png", "🟫", "pst")}<b>空地</b><input id="pn${i}" maxlength="12" placeholder="作物（例：千年草莓大福）">${iconPick("pi" + i)}${needPick("pg" + i)}${btn("種下", "jplant:" + i, "primary")}</div>`;
    const done = p.got >= p.need, st = done ? 4 : 1 + Math.min(2, Math.floor(p.got / p.need * 3));
    return `<div class="plot ${done ? "ripe" : ""}">${pic("/ink/plant/stage" + st + ".png", ["", "🌱", "🌿", "🪴", "✨"][st], "pst")}<b>${cpic(p.icon)} ${E(p.name)}</b><span>${done ? "可以採收了" : `澆灌 ${p.got} / ${p.need}`}</span>${bar(p.got / p.need * 100)}<div class="row">${done ? btn("採收", "jharvest:" + i, "primary") : ""}${!done && !p.dew && Core.bag(s).dew > 0 ? btn("甘霖露 +" + Core.BOOST.dew, "jwater:" + i) : ""}${btn(arm === "u" + i ? "確定剷除？" : "剷除", "juproot:" + i)}</div>${p.dew ? '<small class="muted">已用過甘霖露</small>' : ""}</div>`;
  }).join("")}</div><p class="muted">作物自己取名，收成得到兌換券，現實中犒賞自己。答對一題，所有生長中的靈植各澆灌一次。</p>`;
}
function danHall(j, lv) {
  const p = j.pot, last = j.last ? `<p class="notice">上一爐 ${E(j.last.name)}：${j.last.ok ? "成丹！" : "炸爐了，得 " + Core.JOB.fail + " 靈石安慰"}（成丹率 ${j.last.rate}%）</p>` : "";
  if (p) {
    const name = p.rec === "custom" ? p.name : Core.items[p.rec].name;
    return `${last}<div class="pot">${pic("/ink/dan/furnace.png", "🔥", "pst")}<div><b>正在煉：${E(name)}</b><span>火候 ${p.ok} / ${p.need}・這爐答對 ${p.ok}、答錯 ${p.bad}</span>${bar(p.ok / p.need * 100)}<span>成丹率 <strong>${Core.danRate(s)}%</strong>：這爐的答對率${lv > 1 ? "＋煉丹師加成 " + 5 * (lv - 1) + "%" : ""}</span></div></div><div class="row">${p.ok >= p.need ? btn("開爐", "jpour", "primary") : ""}${!p.ember && Core.bag(s).ember > 0 ? btn("投赤焰丹 +" + Core.BOOST.ember + "%", "jstoke") : ""}${btn(arm === "q" ? "確定棄爐？" : "棄爐", "jquench")}</div>${p.ember ? '<p class="muted">已投入赤焰丹：成丹率 +' + Core.BOOST.ember + "%</p>" : ""}`;
  }
  return `${last}<p>選一張丹方起爐。火候滿了開爐，成丹率看這一爐答對的比例。</p><div class="jcards">${Object.entries(Core.JOB.pills).map(([k, n]) => `<div class="jcard">${pic("/ink/" + k + ".png", "💊", "ci")}<b>${Core.items[k].name}</b><span class="muted">火候 ${n} 題・遊戲道具</span>${btn("起爐", "jbrew:" + k)}</div>`).join("")}<div class="jcard jobform wide">${pic("/ink/dan/pill-done.png", "💊", "ci")}<b>自訂丹</b><span class="muted">現實獎勵，成丹得兌換券</span><input id="dn" maxlength="12" placeholder="丹名（例：披薩丹）">${iconPick("di")}${needPick("dg")}${btn("起爐", "jbrew:custom")}</div></div>`;
}
function fuHall(j) {
  const b = Core.bag(s);
  return `<p>符力 <strong>${j.pts}</strong>　畫好的符直接放進行囊。</p><div class="jcards">${Object.entries(Core.JOB.fu).map(([k, c]) => `<div class="jcard">${pic(k === "ward" ? "/ink/fu/ward.png" : "/ink/" + k + ".png", "📜", "ci")}<b>${Core.items[k].name}</b><span class="muted">${E(Core.items[k].text)}</span><span>持有 ${b[k] || 0}</span>${btn(c + " 符力畫符", "jdraw:" + k, j.pts >= c ? "primary" : "")}</div>`).join("")}</div>`;
}
function forgeHall(j) {
  return `<p>鍛造 <strong>${j.pts}</strong>　法器可以收藏，也能在坊市換靈石。</p><div class="jcards">${Object.entries(Core.JOB.relics).map(([k, r]) => `<div class="jcard">${pic("/ink/qi/" + k + ".png", RELICPIC[k], "ci")}<b>${r.name}</b><span class="muted">鍛造 ${r.cost}・賣 ${Core.relicPrice(s, k)} 靈石</span><span>持有 ${j.relics[k] || 0}</span><div class="row">${btn("鑄造", "jsmith:" + k, j.pts >= r.cost ? "primary" : "")}${j.relics[k] ? btn("賣出", "jsell:" + k) : ""}</div></div>`).join("")}</div><div class="label">鑄道具（放進行囊）</div><div class="jcards">${Object.entries(Core.JOB.cast).map(([k, c]) => `<div class="jcard">${pic("/ink/" + k + ".png", "🧭", "ci")}<b>${Core.items[k].name}</b><span class="muted">${E(Core.items[k].text)}</span><span>持有 ${Core.bag(s)[k] || 0}</span>${btn(c + " 鍛造", "jcast:" + k, j.pts >= c ? "primary" : "")}</div>`).join("")}</div>`;
}
function vouchersPanel() {
  const v = s.vouchers || [], open = v.filter((x) => !x.used), used = v.length - open.length;
  if (!v.length) return "";
  return panel(`<h3>兌換券 · ${open.length} 張</h3><p class="muted">現實中的犒賞，兌現後就收起來；只能自己用，不能交易。</p>${open.map((x) => `<div class="voucher">${cpic(x.icon)}<div><b>${E(x.name)}</b><small class="muted">${x.from === "plant" ? "靈田收成" : "丹房成丹"}・${E(Core.day(new Date(x.at)))}</small></div>${btn(arm === "r" + x.id ? "確定兌現？" : "兌現", "jredeem:" + x.id)}</div>`).join("")}${used ? `<p class="muted">已兌現 ${used} 張</p>` : ""}`);
}
function jobPage() {
  const J = Core.jobs(s), tab = Core.JOBS[UI.jobTab] ? UI.jobTab : "plant", x = Core.JOBS[tab], j = J[tab], lv = Core.jobLv(j.xp), lo = Core.JOB.lv[lv - 1], hi = Core.JOB.lv[lv];
  const tabs = `<div class="job-tabs">${Object.entries(Core.JOBS).map(([k, y]) => `<button class="job-tab ${k === tab ? "active" : ""}" data-action="jtab:${k}">${pic(JOBPIC[k][0], JOBPIC[k][1], "jh")}<b>${y.name}</b><small>Lv.${Core.jobLv(J[k].xp)}</small></button>`).join("")}</div>`;
  const head = `<h3>${x.hall} · ${x.name} Lv.${lv}</h3><p class="muted">${x.text}。職業經驗 ${j.xp}${hi ? " / " + hi : "（已滿級）"}</p>${bar(hi ? (j.xp - lo) / (hi - lo) * 100 : 100)}`;
  const body = { plant: plantHall, dan: danHall, fu: fuHall, forge: forgeHall }[tab](j, lv);
  return `<h2 class="sys-h">職業</h2><p class="muted">選一個工坊答題，範圍和修煉一樣可選。靈氣照常計算，答對推進職業；答錯不退職業進度。</p>${tabs}${panel(head + body)}${btn("開工答題 · " + x.verb, "jgo:" + tab, "primary full")}${vouchersPanel()}`;
}
function jobDo(type, op, msg) {
  if (!Core.apply[type](s, op)) return toast("現在做不到");
  save(type, op);
  arm = "";
  render();
  if (msg) toast(msg);
}
function armed(k) {
  if (arm === k) return true;
  arm = k;
  render();
  return false;
}
function dungeons() {
  const m = session?.mode === "dun" ? session.meta : null;
  if (m && !session.items[session.i]) {
    const d = dunOf(m.id);
    return `${modeBar()}${panel(`<h2>${E(d.name)} · 第 ${m.floor + 1} / ${Core.DUN.floors} 層</h2><p class="muted">${m.shut === undefined ? "選一道門前進。" : "探幽盤帶你退回分歧，改選另一道門。"}</p><div class="doors">${m.doors.map((k, i) => `<button class="door ${k}" data-action="door:${i}" ${i === m.shut ? "disabled" : ""}><b>${DOOR[k][0]}</b><span>${i === m.shut ? "剛才退回的路，不能再選" : DOOR[k][1]}</span></button>`).join("")}</div>${m.log?.length ? `<div class="label">一路所得</div><p>${m.log.map(E).join("、")}</p>` : ""}`)}${session.items.length ? `<div class="row qnav">${btn("‹ 回看上一題", "prev")}</div>` : ""}<div class="sticky">${btn("暫離", "go:home")}${btn("離開秘境", "quit")}</div>`;
  }
  return panel(`<h2>秘境</h2><p class="muted">每個秘境 ${Core.DUN.floors} 層，最後一層是守關大妖。護體 ${Core.DUN.hp} 點，耗盡就得退出；已得的靈氣不會失去。</p><div class="duns">${Core.duns.map((d) => {
    const lock = s.level < d.level, n = Core.dunPool(bank, d).length, c = s.clears?.[d.id] || 0;
    return `<button class="dunCard ${lock ? "locked" : ""}" data-action="enter:${d.id}" ${lock || !n ? "disabled" : ""}><b>${E(d.name)}</b><span>${d.y ? d.y + " 年全卷" : d.cats.length ? d.cats.map((k) => cats[k]).join("、") : "全科"} · ${n} 題</span><span class="muted">${lock ? C.names[d.level] + "境開放" : c ? "已通關 " + c + " 次" : "尚未通關"}</span></button>`;
  }).join("")}</div>`);
}
function end() {
  if (!ending) return home();
  return panel(`<h2>${E(ending.title)}</h2>${ending.lines.map((l) => `<p>${E(l)}</p>`).join("")}${btn("返回山門", "go:home", "primary full")}`);
}
function optFor() {
  if (session.mode === "trib" && session.meta.stormOn) { session.meta.stormOn = 0; return { storm: true }; }
  if (session.mode === "trib") return { safe: true };
  if (session.mode === "ret") return { retreat: true, fast: Date.now() - (session.shown || 0) < C.ret.fast };
  if (session.mode === "inv") return { inv: session.meta.id };
  if (session.mode === "dun") return { mul: { fierce: 1.5, boss: 2 }[session.meta.cur] || 1 };
  if (session.mode === "job") return { job: session.meta.job };
  return {};
}
function begin(mode, items, meta) {
  session = { items, i: 0, result: null, mode, meta };
  save("start");
  go(mode === "dun" ? "dun" : "quiz");
}
function finish(title, lines) {
  session = null;
  ending = { title, lines };
  save("step");
  go("end");
}
function dunQuestion(kind) {
  const m = session.meta, d = dunOf(m.id), used = new Set([...session.items.map((q) => q.id), m.skip]);   // skip：探幽盤退掉的那題，這場不再出現
  let pool = Core.dunPool(bank, d).filter((q) => !used.has(q.id));
  if (kind === "odd") {
    const wrong = pool.filter((q) => s.records[q.id]?.lastCorrect === false);
    if (wrong.length) pool = wrong;
  }
  const lv = Math.min(8, s.level + (kind === "fierce" || kind === "boss" ? 2 : 0));
  return Core.order(pool, s, lv)[0];
}
function addLoot(m, stones, item) {
  Core.apply.loot(s, { item, stones });
  m.log = [...(m.log || []), ...(stones ? [stones + " 靈石"] : []), ...(item ? [Core.items[item].name] : [])].slice(-12);
  save("loot", { item, stones });
}
function advance() {
  const m = session.meta;
  m.floor++;
  delete m.shut;
  m.cur = "";
  m.doors = Core.rollDoors(m.floor);
  save("step");
  go("dun");
}
function openDoor(k) {
  const m = session.meta, kind = m.doors[k];
  if (!kind || k === m.shut) return;
  if (kind === "spring") {
    m.hp = Math.min(Core.DUN.hp, m.hp + 1);
    toast("靈泉回復一點護體");
    return advance();
  }
  if (kind === "chest" || kind === "odd" && Math.random() < 0.5) {
    const item = Math.random() < 0.3 ? pick(Core.drops) : "", stones = item ? 0 : 15 + Math.floor(Math.random() * 26);
    addLoot(m, stones, item);
    toast("得到 " + (item ? Core.items[item].name : stones + " 靈石"));
    return advance();
  }
  const q = dunQuestion(kind);
  if (!q) {
    toast("此處題目已盡");
    return advance();
  }
  m.cur = kind;
  session.items.push(q);
  session.result = null;
  save("step");
  go("quiz");
}
function afterAnswer(res) {
  const m = session.meta;
  if (session.mode === "trib") {
    if (res.correct) m.ok++;
    else if (!res.shield) m.bad++;
  } else if (session.mode === "dun") {
    if (res.correct && m.cur === "boss") m.boss++;
    if (!res.correct && !res.shield) m.hp--;
  }
}
function nextStep() {
  const m = session.meta;
  if (session.mode === "inv") {
    const v = s.invasion;
    if (v?.id === m.id && v.status === "active" && invHits() >= Core.INVADE.need) {
      Core.apply.repel(s, { id: m.id });
      save("repel", { id: m.id });
      const w = v.reward, k = v.ok?.length || 0;
      return finish("擊退異獸", [`山門守住了，答對 ${k} / ${Core.INVADE.need} 題。`, k ? `宗門賞賜：${w.qi} 靈氣、${w.stones} 靈石${v.loot.length ? "、" + v.loot.map((x) => Core.items[x].name).join("、") : ""}。` : "這次沒有答對，宗門沒有賞賜。", k < Core.INVADE.need ? `全對可得 ${Core.INVADE.qi} 靈氣、${Core.INVADE.stones} 靈石與 ${Core.INVADE.items} 件道具。` : ""].filter(Boolean));
    }
    if (invLeft() <= 0) { invExpire(); return finish("山門失守", ["時限已過，損失 " + Core.INVADE.penalty + " 靈氣（不會跌出目前境界）。"]); }
    return false;
  }
  if (session.mode === "trib") {
    if (m.ok >= m.need) {
      const stones = C.stones.trib[m.to - 1] || 0;
      Core.apply.loot(s, { stones });
      save("loot", { stones });
      if (s.level + 1 === m.to && Core.xp(s) >= C.levels[m.to]) {
        s.level = m.to;
        save("upgrade");
      }
      return finish("突破成功", ["踏入" + C.names[m.to] + "境。", "天劫賞賜 " + stones + " 靈石。", ...(m.to >= 2 && !(s.posted || []).includes(m.to) ? ["回到山門可以發布尬廣，讓同門道友收到你突破的通知。"] : [])]);
    }
    if (m.bad >= m.lives || session.items.every(answered)) return finish("渡劫未成", ["答對 " + m.ok + " / " + m.need + " 題。靈氣沒有損失，準備好了可以再渡一次。"]);
    return false;
  }
  if (session.mode === "dun") {
    session.i++;
    session.result = null;
    const d = dunOf(m.id);
    if (m.hp <= 0) return finish("退出" + d.name, ["止步第 " + (m.floor + 1) + " 層。", m.log?.length ? "帶回：" + m.log.join("、") : "這趟沒有帶回寶物。"]);
    if (m.cur === "boss") {
      if (m.boss >= Core.DUN.boss) {
        const first = !s.clears?.[d.id], stones = first ? C.stones.clear : C.stones.reclear;
        Core.apply.clear(s, { id: d.id });
        save("clear", { id: d.id });
        addLoot(m, stones, "");
        return finish(d.name + "通關", [(first ? "首次通關，" : "") + "得 " + stones + " 靈石。", "一路所得：" + m.log.join("、")]);
      }
      const q = dunQuestion("boss");
      if (!q) return finish(d.name + "題目已盡", ["這個秘境的題目都做過了。"]);
      session.items.push(q);
      save("next");
      return go("quiz");
    }
    return advance();
  }
  return false;
}
// 探幽盤：放棄眼前這題（不算作答），回到同一層的分歧，原本那道門封住，只能改走別的
function useCompass() {
  const m = session?.meta, k = Core.dunFork(session);
  if (k < 0) return toast(m?.compass ? "探幽盤每場秘境只能用一次" : "探幽盤只能在秘境中、作答前用；守關大妖沒有別的路");
  if (!Core.apply.use(s, { item: "compass" })) return toast("現在不能用");
  const [q] = session.items.splice(session.i, 1);
  Object.assign(m, { compass: 1, shut: k, skip: q.id, cur: "" });
  session.cut = null;
  save("use", { item: "compass" });
  go("dun");
  toast("已退回分歧，改選另一道門");
}
function useItem(k) {
  const m = session?.meta || {};
  if (k === "compass") return useCompass();
  if (k === "stormgem" && !Core.xpRoom(s)) return toast("靈氣已達上限，現在用引雷晶不會增加靈氣");
  if (k === "stormgem" && !(session?.mode === "trib" && !m.storm)) return toast("引雷晶只能在渡劫中用，每場一次");
  if (!Core.apply.use(s, { item: k })) return toast(k === "merit" ? (s.sect?.id ? "同門帖已生效，不能疊加" : "要先拜入宗門") : "現在不能用");
  if (k === "stormgem") { m.storm = 1; m.stormOn = 1; }
  if (k === "eye" && session?.items[session.i]) {
    const q = session.items[session.i], wrong = q.o.map((_, i) => i).filter((i) => i !== q.a);
    session.cut = wrong.sort(() => Math.random() - 0.5).slice(0, Math.min(2, wrong.length - 1));
  }
  if (k === "shift" && session?.items[session.i]) {
    const [q] = session.items.splice(session.i, 1);
    if (session.mode === "dun") {
      const r = dunQuestion(session.meta.cur);
      session.items.splice(session.i, 0, r || q);
    } else session.items.push(q);
    session.cut = null;
  }
  save("use", { item: k });
  if (!bagRefresh()) render();
  toast("已使用" + Core.items[k].name);
}
// ── 煉化心魔：匯出錯題與「我不懂的地方」；內功心法：Claude 寫的複習講義 ──
const REPO = "CWDTRaiser/meetneurogatheraliance";
let XINFA = null, manualOpen = "";
const letter = (i) => String.fromCharCode(65 + i);
function noteBox(q) {
  const note = s.marks[q.id]?.note || "";
  return panel(`<div class="label">我不懂的地方（會匯出到心魔卷）</div><textarea class="note" data-qid="${E(q.id)}" maxlength="600" rows="3" placeholder="例如：分不清 AMAN 和 AIDP 的抗體">${E(note)}</textarea>${btn("記下", "note:" + q.id)}`);
}
function demons() {
  return Object.entries(s.records).filter(([id, r]) => r.lastCorrect === false && bankMap.has(id)).map(([id, r]) => ({ q: bankMap.get(id), r, note: s.marks[id]?.note || "" })).sort((x, y) => (y.r.last || "").localeCompare(x.r.last || ""));
}
function mind() {
  const list = demons();
  if (!list.length) return panel(`<h2>煉化心魔</h2><p>目前沒有心魔。最近一次答錯的題目會出現在這裡。</p>${btn("← 心魔與心法", "view:heart", "full")}`);
  return panel(`${btn("← 心魔與心法", "view:heart")}<h2>煉化心魔 · ${list.length} 題</h2><p class="muted">最近一次答錯的題目、你選的選項與正解。寫下不懂的地方，再匯出成「心魔卷」交給 Claude，整理成內功心法。</p><div class="row wrap">${btn("上傳到 GitHub", "mindgit", "primary")}${btn("下載心魔卷", "mindfile")}${btn("複製文字", "mindcopy")}</div><p class="muted">上傳會開啟 GitHub 新增檔案頁（存到 心魔/ 資料夾），按 Commit 才會存入；GitHub 上的內容是公開的。</p>`) + list.map(({ q, r, note }) => panel(`<p class="muted">${E(q.src)} · ${E(cats[q.c])} · 錯 ${r.wrong} 次</p><div class="question clamp">${E(q.q)}</div><p class="bad-pick">我選：${r.pick !== undefined && q.o[r.pick] !== undefined ? letter(r.pick) + ". " + E(q.o[r.pick]) : "（舊紀錄未記錄）"}</p><p class="good-pick">正解：${letter(q.a)}. ${E(q.o[q.a])}</p>${q.lb ? `<p class="muted">一句話：${E(q.lb)}</p>` : ""}<textarea class="note" data-qid="${E(q.id)}" maxlength="600" rows="2" placeholder="我不懂的地方">${E(note)}</textarea>${btn("記下", "note:" + q.id)}`)).join("");
}
function mindText() {
  const list = demons(), d = Core.day();
  return `# 心魔卷 ${d}\n\n玩家：${s.profile.name}｜境界：${C.names[s.level]}｜共 ${list.length} 題\n\n` + list.map(({ q, r, note }) => `## ${q.id}（${q.src}）\n\n- 科別：${cats[q.c]}；難度：${["", "易", "中", "難"][q.d]}；錯 ${r.wrong} 次；最近 ${(r.last || "").slice(0, 10)}\n- 題目：${q.q.replace(/\s+/g, " ").slice(0, 160)}${q.q.length > 160 ? "…" : ""}\n- 我選：${r.pick !== undefined && q.o[r.pick] !== undefined ? letter(r.pick) + ". " + q.o[r.pick] : "未記錄"}\n- 正解：${letter(q.a)}. ${q.o[q.a]}\n- 我不懂：${note || "（未填）"}\n`).join("\n");
}
function mindExport(kind) {
  sheetExport({ mindcopy: "copy", mindfile: "file", mindgit: "git" }[kind], mindText(), `心魔卷_${Core.day()}_${s.profile.name.replace(/[^\p{L}\p{N}_-]/gu, "") || "player"}.md`, "心魔/");
}
// 複製、下載或開啟 GitHub 新增檔案頁；網址太長時改用精簡版，再不行就下載
function sheetExport(kind, text, name, dir, short) {
  if (kind === "copy") return navigator.clipboard?.writeText(text).then(() => toast("已複製"), () => toast("無法複製，請改用下載"));
  if (kind === "file") {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" })), link = document.createElement("a");
    link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 2e3); return;
  }
  const url = [text, short].filter(Boolean).map((x) => `https://github.com/${REPO}/new/main?filename=${encodeURIComponent(dir + name)}&value=${encodeURIComponent(x)}`).find((u) => u.length <= 7e3);
  if (!url) { toast(`內容太長，改為下載；請到 GitHub 的 ${dir} 上傳檔案`); return sheetExport("file", text, name, dir); }
  open(url, "_blank", "noopener");
}
function manuals() {
  const x = XINFA?.find((m) => m.id === manualOpen);
  if (x) {
    const n = (x.qids || []).filter((id) => bankMap.has(id)).length;
    return panel(`${btn("← 心法目錄", "manual:")}<h2>${E(x.title)}</h2><p class="muted">${E(x.date || "")}${x.source ? " · " + E(x.source) : ""}</p><div class="xh">${richText(x.html)}</div>${n ? btn("修煉相關題目 · " + n, "manualquiz:" + x.id, "primary full") : ""}`);
  }
  return stats();
}
function manualList() {
  if (!XINFA) return panel(`<h2>內功心法</h2><p>尚未載入心法。</p>`);
  return panel(`<h2>內功心法 · ${XINFA.length} 篇</h2><p class="muted">Claude 依考題與教科書整理的複習講義；心魔卷交給 Claude 後會長出新的心法。</p>${XINFA.map((m) => `<button class="xinfa-item" data-action="manual:${E(m.id)}"><b>${E(m.title)}</b><span class="muted">${E(m.date || "")} · ${(m.qids || []).length} 題</span></button>`).join("")}`);
}
// ── 每日功課與宗門 ──
function taskRow(kind, t, st, date) {
  const [have, need] = Core.progress(t.need, st), done = s.done?.[`${date}:${kind}:${t.id}`], reward = kind === "daily" ? (t.reward.stones ? t.reward.stones + " 靈石" : Core.items[t.reward.item].name) : "貢獻 " + Core.contribOf(s, t);
  return `<div class="task ${done ? "done" : ""}"><div><b>${E(t.text)}</b><span class="muted">${Math.min(have, need)} / ${need} · ${reward}</span>${bar(Math.min(100, have / need * 100))}</div>${done ? `<span class="muted">已領</span>` : btn("領取", `claim:${kind}:${t.id}`, have >= need ? "primary" : "")}</div>`;
}
// ── 神道榜：名片與上線狀態 ──
let boardState = null, cardSent = "";
const STATUS_NAME = { online: "上線中", ret: "閉關中", quiz: "修煉中", dun: "秘境中", trib: "渡劫中", inv: "抵禦異獸", offline: "離線中" };
async function boardApi(body) {
  const opt = body ? { method: "POST", headers: { "x-game": "v1", "Content-Type": "application/json" }, body: JSON.stringify(body) } : { headers: { "x-game": "v1" }, cache: "no-store" };
  const r = await fetch("/api/board", opt);
  if (!r.ok) throw Error("board " + r.status);
  return r.json();
}
function myCard() {
  const o = WARDROBE ? outfit() : {}, set = WARDROBE ? avatarSet() : null;
  return { name: s.profile.name, title: titleName() || Core.sectTitle(s), level: s.level, xp: Core.xp(s), stage: Core.stage(s).label, root: s.profile.root ? cats[s.profile.root] : "", sign: s.profile.sign || "", sect: s.sect?.id ? (s.sect.id === "custom" ? "c:" + (s.sect.custom?.name || "").slice(0, 24) : s.sect.id) : "", sectName: s.sect?.id ? Core.sectInfo(s)?.name || "" : "", avatar: s.profile.icon && s.profile.icon !== "char" ? { icon: s.profile.icon } : set ? { dir: set.dir, pet: o.pet || "", robe: o.robe || "", hair: o.hair || "", gear: o.gear || "" } : {} };
}
async function cardPush(force) {
  const body = { action: "card", card: myCard(), listed: s.profile.listed !== false, showStatus: s.profile.showStatus !== false }, text = JSON.stringify(body);
  if (!force && text === cardSent) return;
  try { await boardApi(body); cardSent = text; } catch {}
}
function myStatus() {
  if (page === "quiz" && session) return { ret: "ret", trib: "trib", dun: "dun", inv: "inv" }[session.mode] || "quiz";
  if (page === "dun") return "dun";
  return "online";
}
async function beat() {
  if (!ready || document.hidden) return;
  await cardPush(false);
  try { await boardApi({ action: "beat", status: myStatus() }); } catch {}
}
setInterval(beat, 6e4);
setInterval(() => { if (ready && !document.hidden) newsSync(); }, 6e4);
let boardTried = 0;
async function boardSync() {
  boardTried = Date.now();
  try { boardState = await boardApi(); } catch {}
  if (page === "board" || page === "home") render();
}
function cardFigure(a) {
  if (a?.icon && /^i[1-6]$/.test(a.icon)) return `<div class="card-fig icon"><img src="/ink/card/${a.icon}.png" alt="" loading="lazy"></div>`;
  if (!a?.dir) return '<div class="card-fig blank"></div>';
  const src = (k, id) => `/${a.dir}/${k}_${id}.png`;
  const layers = [a.pet && src("pet", a.pet), `/${a.dir}/body.png`, a.robe && src("robe", a.robe), a.hair && src("hair", a.hair), a.gear && src("gear", a.gear)].filter(Boolean);
  return `<div class="card-fig">${layers.map((u) => `<img src="${E(u)}" alt="" loading="lazy" decoding="async">`).join("")}</div>`;
}
// ── 好友：道友碼互加、接受、解除 ──
let friendsState = null, friendsTried = 0;
async function friendsSync() {
  friendsTried = Date.now();
  try {
    let r = await fetch("/api/friends", { headers: { "x-game": "v1" }, cache: "no-store" });
    if (r.status === 409) { await cardPush(true); r = await fetch("/api/friends", { headers: { "x-game": "v1" }, cache: "no-store" }); }
    if (r.ok) friendsState = await r.json();
  } catch {}
  const box = page === "save" && document.querySelector("#cave-friend");
  if (box) { box.innerHTML = friendsPanel(); document.querySelector(".cave-tabs").outerHTML = caveTabs(); }   // 只換好友頁，保留角色頁的草稿
  else if (page === "chuan") render(); else bubbleRender();
}
async function friendAct(action, code) {
  if (!code) return toast("先輸入道友碼");
  try {
    const r = await fetch("/api/friends", { method: "POST", headers: { "x-game": "v1", "Content-Type": "application/json" }, body: JSON.stringify({ action, code }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return toast({ notfound: "找不到這個道友碼", self: "不能加自己", full: "好友已達上限", norequest: "對方沒有邀請你" }[d.error] || "操作失敗");
    toast(d.friends ? "已成為好友" : d.requested ? "已送出好友邀請" : { decline: "已拒絕", remove: "已解除好友", cancel: "已取消邀請" }[action] || "完成");
  } catch { return toast("操作失敗，請確認網路"); }
  await friendsSync();
  if (page === "board") boardSync();
}
function friendsPanel() {
  const f = friendsState;
  // 讀取失敗時不要每次重繪都重試（會無限重繪），30 秒後才再試
  if (!f) { if (Date.now() - friendsTried > 3e4) friendsSync(); return panel(`<h3>好友</h3><p class="muted">${friendsTried ? "暫時讀不到好友資料（離線或伺服器未部署）。" : "讀取中…"}</p>`); }
  const row = (x, acts) => `<div class="row friend-row"><div><b class="user-text">${E(x.name)}</b> <span class="muted">${E(x.stage || "")}</span></div><div class="row">${acts}</div></div>`;
  const inc = f.incoming.map((x) => row(x, btn("接受", "faccept:" + x.code, "primary") + btn("拒絕", "fdecline:" + x.code))).join("");
  const out = f.outgoing.map((x) => row(x, `<span class="muted">等待回應</span>${btn("取消", "fcancel:" + x.code)}`)).join("");
  const list = f.friends.map((x) => row(x, btn("解除", "fremove:" + x.code))).join("");
  return panel(`<h3>好友</h3><p>我的道友碼 <b class="fcode">${E(f.code)}</b></p><p class="muted">把道友碼給朋友，或輸入對方的道友碼送出邀請；也可以在神道榜按「加好友」。好友之間可以用好友傳音。</p><div class="row"><input id="fcode" type="text" maxlength="6" placeholder="輸入道友碼" autocomplete="off" autocapitalize="characters">${btn("加好友", "fadd", "primary")}</div>${inc ? `<div class="label">好友邀請</div>${inc}` : ""}${out ? `<div class="label">已送出的邀請</div>${out}` : ""}<div class="label">好友 · ${f.friends.length}</div>${list || '<p class="muted">還沒有好友。</p>'}`);
}
function cardRow(c, rank) {
  return `<div class="card-row${c.mine ? " mine" : ""}"><span class="rank">${rank}</span>${cardFigure(c.avatar)}<div class="card-body"><div class="card-top"><b class="user-text">${E(c.name)}</b>${c.friend ? '<span class="fr-tag">好友</span>' : ""}<span class="status ${E(c.status)}">${STATUS_NAME[c.status] || "離線中"}</span></div><div class="card-sub"><span class="seal">${E(c.title || "散修")}</span> ${E(c.stage || C.names[c.level] || "")}${c.root ? ` · <span class="user-text">${E(c.root)}靈根</span>` : ""}</div>${c.sign ? `<p class="card-sign user-text">${E(c.sign)}</p>` : ""}${!c.mine && !c.friend && c.code ? (c.asked ? '<span class="muted card-add">已邀請</span>' : btn("加好友", "fadd:" + c.code, "card-add")) : ""}</div></div>`;
}
// 洞府的名片預覽：和神道榜用同一個畫法，邊打字邊更新
function cardPreview() {
  const el = (id) => document.querySelector(id), on = (id, v) => el(id) ? el(id).checked : v !== false;
  const root = el("#root") ? el("#root").value : s.profile.root, listed = on("#listed", s.profile.listed);
  const c = { ...myCard(), mine: true, name: el("#name") ? el("#name").value.trim() || "無名劍客" : s.profile.name, sign: el("#sign") ? el("#sign").value.replace(/[\u0000-\u001f<>]/g, "").trim() : s.profile.sign, root: root ? cats[root] : "", status: on("#showst", s.profile.showStatus) ? "online" : "offline" };
  return `<div class="label">神道榜名片預覽</div><div class="preview${listed ? "" : " off"}">${cardRow(c, "榜")}</div><p class="muted">${listed ? "別人在神道榜看到的樣子。文字修改後要按「儲存角色」。" : "目前設定不登榜，別人看不到這張名片。"}</p>`;
}
globalThis.document?.addEventListener?.("input", (e) => { if (ready && page === "save" && ["name", "root", "sign", "listed", "showst"].includes(e.target?.id)) document.querySelector("#card-preview").innerHTML = cardPreview(); });
function board() {
  const b = boardState;
  if (!b) { if (Date.now() - boardTried > 3e4) boardSync(); return panel(`<h2>神道榜</h2><p class="muted">讀取中…（離線時無法查看）</p>`); }
  const rows = b.cards.map((c, i) => cardRow(c, i + 1)).join("");
  const listed = s.profile.listed !== false;
  return `<h2 class="sys-h">神道榜</h2><p class="muted">同門道友的境界與動態（自行回報）。</p>${panel(`<div class="row tog"><span>${listed ? "我的名片會登上神道榜" : "我不登榜，別人看不到我的名片"}</span>${btn(listed ? "改為不登榜" : "登上神道榜", "boardlist:" + (listed ? 0 : 1), listed ? "" : "primary")}</div>${btn("編輯與預覽我的名片", "cave:char", "full")}`)}${panel(rows || '<p class="muted">還沒有人上榜。</p>')}`;
}
// ── 尬廣（突破公告）──
let newsState = null, newsTpl = null, newsAuto = false;
async function newsApi(body, q = "") {
  const opt = body ? { method: "POST", headers: { "x-game": "v1", "Content-Type": "application/json" }, body: JSON.stringify(body) } : { headers: { "x-game": "v1" }, cache: "no-store" };
  const r = await fetch("/api/news" + q, opt);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error("news " + r.status), { status: r.status, data: d });
  return d;
}
const newsText = (x) => (newsTpl?.[x.level] || "{name}踏入" + C.names[x.level] + "境！").replaceAll("{name}", x.name).replaceAll("{pronoun}", x.pronoun);
async function newsSync() {
  try {
    if (!newsTpl) newsTpl = await fetch("/news.json").then((r) => r.json()).catch(() => ({}));
    const d = await newsApi();
    newsState = d;
    for (const lv of d.posted || []) if (Core.apply.posted(s, { level: lv })) save("posted", { level: lv });
    for (const x of d.items || []) {
      if (isRealm(x) && x.mine && Core.apply.cheered(s, { id: x.id, n: x.cheers })) { save("cheered", { id: x.id, n: x.cheers }); toast(`${x.cheers} 位道友恭喜你`); }
      if (isRealm(x) && !x.mine && x.cheered && !s.cheer?.gave?.[x.id]) { const at = Date.now(); if (Core.apply.cheer(s, { id: x.id, at })) save("cheer", { id: x.id, at }); }   // 在通知上按的恭喜
    }
    dmSync();
    if (d.enabled && !newsAuto && globalThis.Notification?.permission === "granted") { newsAuto = true; newsTurn(true, true); }   // 預設開啟：已授權通知就自動登記這台裝置
  } catch {}
  if (page === "home" || (page === "gear" && !fbTyping()) || page === "chuan") render(); else bubbleRender();
}
async function newsPublish() {
  const level = s.level;
  try {
    await newsApi({ action: "publish", level, name: s.profile.name, pronoun: s.profile.gender === "m" ? "他" : "她" });
    toast("尬廣已發布，同門道友會收到通知");
  } catch (e) { if (e.status !== 409) return toast("發布失敗，請確認網路後再試"); }
  if (Core.apply.posted(s, { level })) save("posted", { level });
  newsSync();
}
async function newsCheer(id) {
  try {
    await newsApi({ action: "cheer", id, name: s.profile.name });
    const at = Date.now(), before = s.wallet || 0, x = newsState?.items?.find((n) => n.id === id);
    if (x?.kind === "msg") toast("已按讚");
    else if (Core.apply.cheer(s, { id, at })) { save("cheer", { id, at }); toast(s.wallet > before ? `恭喜送出，得 ${Core.CHEER.give} 靈石` : "恭喜送出（今日賞賜已滿）"); }
  } catch { toast("恭喜失敗，請稍後再試"); }
  newsSync();
}
async function newsFocus(id, reply) {
  await newsSync();
  const x = id && newsState?.items?.find((y) => y.id === id);
  if (x) { UI.tab = x.channel === "link" || x.kind === "ask" && x.mine ? "friend" : x.channel || "world"; UI.dmWith = ""; }
  go("chuan");
  if (!id) return;
  setTimeout(() => { document.querySelector("#n-" + CSS.escape(id))?.scrollIntoView({ block: "center" }); if (reply) document.querySelector("#r-" + CSS.escape(id))?.focus(); }, 300);
}
// 傳音、回覆、私訊的輸入框按 Enter 直接送出
globalThis.document?.addEventListener?.("keydown", (e) => {
  const id = e.target?.id || "";
  if (e.key !== "Enter" || e.isComposing || !ready) return;
  if (id === "dm-text") { e.preventDefault(); dmSend(); }
  else if (id.startsWith("say-")) { e.preventDefault(); newsSay(id.slice(4)); }
  else if (id.startsWith("r-")) { e.preventDefault(); newsReply(id.slice(2)); }
});
async function dmFocus(code) {
  go("chuan");
  await dmOpen(code);
}
async function newsReply(id) {
  const el = document.querySelector("#r-" + CSS.escape(id)), text = el?.value.trim();
  if (!text) return;
  try { await newsApi({ action: "reply", id, text, name: s.profile.name }); toast("已回覆"); } catch { return toast("回覆失敗，請稍後再試"); }
  newsSync();
}
async function newsMessage() {
  const el = document.querySelector("#bc-text"), text = el?.value.trim();
  if (!text) return toast("先輸入要傳音的內容");
  try { await newsApi({ action: "message", text, name: s.profile.name }); el.value = ""; toast("傳音已送出，開啟通知的道友會收到"); } catch (e) { toast(e.status === 403 ? "只有站主可以傳音" : "傳音失敗"); }
  newsSync();
}
// ── 回報清單（開發人員區，只有站主）：累積要修正或新增的項目，勾選確定要改的再複製貼給 Claude／GPT ──
const FB_PLACES = ["山門", "神峰", "修煉", "閉關／秘境", "洞府", "坊市", "宗門", "神道榜", "傳音", "觀心", "職業", "系統", "其他"];
const FB_KIND = { fix: "修正", new: "新增" };
let fbItems = null, fbTried = 0, fbBusy = false, fbCopyText = "", fbDraft = { id: "", kind: "fix", place: FB_PLACES[0], text: "" };
async function fbApi(body) {
  const r = await fetch("/api/feedback", body ? { method: "POST", headers: { "x-game": "v1", "Content-Type": "application/json" }, body: JSON.stringify(body) } : { headers: { "x-game": "v1" }, cache: "no-store" });
  if (!r.ok) throw Object.assign(Error("feedback " + r.status), { status: r.status });
  fbItems = (await r.json()).items;
}
const fbTyping = () => document.activeElement?.id === "fb-text";
async function fbSync() {
  fbTried = Date.now();
  try { await fbApi(); } catch { return; }
  if (page === "gear" && !fbTyping()) render();
}
async function fbDo(body) {
  if (fbBusy) return false;
  fbBusy = true;
  try { await fbApi(body); return true; } catch (e) { toast(e.status === 409 ? "清單已滿 200 項，請先刪除舊的" : "沒有存到，請確認網路後再試"); return false; } finally { fbBusy = false; }
}
const fbText = (items) => `# 神峰問道錄 回報（${items.length} 項）${Core.day()}\n\n` + items.map((x, i) => `${i + 1}. 【${FB_KIND[x.kind]}】${x.place}：${x.text.replace(/\n/g, "\n   ")}`).join("\n");
function fbReset() { fbDraft = { ...fbDraft, id: "", text: "" }; }
async function fbAction(a, v) {
  if (a === "fbkind") fbDraft.kind = v;
  else if (a === "fbcancel") fbReset();
  else if (a === "fbedit") {
    const x = fbItems?.find((i) => i.id === v);
    if (!x) return;
    fbDraft = { id: x.id, kind: x.kind, place: x.place, text: x.text };
    render();
    document.querySelector("#fb-form")?.scrollIntoView({ block: "start" });
    return;
  } else if (a === "fbsave") {
    if (!fbDraft.text.trim()) return toast("先輸入內容");
    if (!await fbDo({ action: "save", ...fbDraft })) return;
    toast(fbDraft.id ? "已修改" : "已加入清單");
    fbReset();
  } else if (a === "fbdel") {
    if (!confirm("刪除這一項？")) return;
    if (!await fbDo({ action: "delete", id: v })) return;
    if (fbDraft.id === v) fbReset();
  } else if (a === "fbcopy") {
    const items = (fbItems || []).filter((x) => x.pick);
    if (!items.length) return toast("先勾選確定要改的項目");
    // iPhone 要在點擊當下就寫入剪貼簿，所以先複製再回報伺服器
    try { await navigator.clipboard.writeText(fbText(items)); } catch { fbCopyText = fbText(items); render(); return toast("無法自動複製，請長按下方文字複製"); }
    fbCopyText = "";
    toast(`已複製 ${items.length} 項，可以貼給 Claude 或 GPT`);
    await fbDo({ action: "copied", ids: items.map((x) => x.id) });
  }
  if (page === "gear") render();
}
document.addEventListener("input", (e) => {
  if (e.target?.id !== "fb-text") return;
  fbDraft.text = e.target.value;
  const n = document.querySelector("#fb-count");
  if (n) n.textContent = fbDraft.text.length + "／500";
});
document.addEventListener("change", async (e) => {
  if (e.target?.id === "fb-place") fbDraft.place = e.target.value;
  const id = e.target?.dataset?.fbpick;
  if (!id) return;
  await fbDo({ action: "pick", id, on: e.target.checked });
  if (page === "gear" && !fbTyping()) render();
});
function feedbackPanel() {
  if (!newsState?.owner) return "";
  if (!fbItems && Date.now() - fbTried > 3e4) fbSync();
  const d = fbDraft, day = (t) => new Date(t).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric" }), n = (fbItems || []).filter((x) => x.pick).length;
  const form = `<div id="fb-form"><h3>${d.id ? "修改這一項" : "回報清單"}</h3>${d.id ? "" : '<p class="muted">想到就先記。勾選確定要改的項目，再一次複製貼給 Claude 或 GPT。只有你看得到。</p>'}${options([["fix", "要修正"], ["new", "想新增"]], d.kind, "fbkind")}<label>在哪個畫面<select id="fb-place">${FB_PLACES.map((x) => `<option${x === d.place ? " selected" : ""}>${x}</option>`).join("")}</select></label><label for="fb-text">內容<span class="muted" id="fb-count">${d.text.length}／500</span></label><textarea class="note" id="fb-text" rows="4" maxlength="500" placeholder="例如：手機上按送出後，鍵盤沒有收起來">${E(d.text)}</textarea><div class="row">${btn(d.id ? "儲存修改" : "加入清單", "fbsave", "primary")}${d.id ? btn("取消", "fbcancel") : ""}</div></div>`;
  const rows = !fbItems ? '<p class="muted">讀取中…（離線時無法查看）</p>' : fbItems.length ? `<ul class="fb-list">${fbItems.map((x) => `<li><label><input type="checkbox" data-fbpick="${E(x.id)}"${x.pick ? " checked" : ""}><span><b class="fb-${E(x.kind)}">${FB_KIND[x.kind] || ""}</b> ${E(x.place)}：<span class="user-text">${E(x.text)}</span></span></label><div class="fb-meta"><span>${day(x.created)} 記下${x.copied ? `　${day(x.copied)} 已複製` : ""}</span>${btn("修改", "fbedit:" + E(x.id))}${btn("刪除", "fbdel:" + E(x.id))}</div></li>`).join("")}</ul>${btn(n ? `複製勾選的 ${n} 項` : "勾選後可一次複製", "fbcopy", "primary full")}` : '<p class="muted">還沒有項目。</p>';
  return panel(form + rows + (fbCopyText ? `<textarea class="note" rows="6" readonly>${E(fbCopyText)}</textarea>` : ""));
}
// 全服異獸：站主答對的題數回報伺服器，延後下次入侵（只有站主的會算）
function invNextLine() {
  if (!newsState?.owner) return "";
  const t = invPref?.next, last = invPref?.last, o = invPref?.odds || { top: 80, per: 1, floor: 10 }, n = Core.dayStats(s, Core.day()).ok, p = Math.max(o.floor, o.top - o.per * n);
  const when = (x) => new Date(x).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return panel(`<h3>全服異獸入侵（站主）</h3><p>今天已答對 <strong>${n}</strong> 題 → 今晚 23:59 結算，明天入侵機率 <strong>${p}%</strong>（這台裝置的數字；結算以雲端存檔為準）</p><p>${t ? `已排定：${when(t)}` : "目前沒有排定的入侵。"}</p>${last ? `<p class="muted">上次結算 ${E(last.date)}：答對 ${last.n} 題、機率 ${last.p}%，${last.hit ? "抽中，抽選時間 " + when(last.at) : "沒抽中"}。</p>` : ""}<p class="muted">只有你看得到。機率 = ${o.top}% − 每答對一題 ${o.per}%，最低 ${o.floor}%；抽中在隔天 09:00–22:00 隨機一分鐘。</p>`);
}
function broadcastPanel() {
  if (!newsState?.owner) return "";
  return panel(`<h3>神峰傳音（尬廣訊息）</h3><p class="muted">輸入訊息後送出，所有開啟尬廣通知的道友會立刻收到推播，通知上可以按讚或回覆。訊息也會出現在山門的同門尬廣。</p><textarea id="bc-text" maxlength="120" rows="3" placeholder="神道榜現世！現在立刻開啟神道榜爭鋒模式！"></textarea>${btn("傳音給所有道友", "broadcast", "primary full")}`);
}
// ── 傳音浮球：像聊天泡泡一樣浮在左下角，可拖曳，拖到下方中央的 ✕ 收起；有新訊息會再出現 ──
const UI = (() => { let v = {}; try { v = JSON.parse(localStorage.getItem("sf-ui") || "{}"); } catch {} return v; })();
const uiSave = () => { try { localStorage.setItem("sf-ui", JSON.stringify(UI)); } catch {} };
const bubbleOn = () => UI.bubble !== false;          // 預設開啟（使用者 2027-01-01 決定）
const dotOn = () => UI.dot === true;                 // 紅點預設關閉
let bubbleOpen = false;
// ── 向道友求助：把題目傳給好友，對方選答案並留言；不影響對方的作答紀錄 ──
let ask = { qid: "", open: false, to: [], text: "", busy: false }, help = null;
const askLocked = () => Core.ASK_LOCK.includes(session?.mode);
const askFree = (q) => !askLocked() || !!session.meta?.aid?.includes(q.id);   // 這題已用過求援符
const ASK_CH = { world: "世界頻", sect: "宗門頻", link: "分享連結" };
const isRealm = (x) => (x.kind || "realm") === "realm";
// 我的求助：私訊與傳音頻道、分享連結合在一起看
function askAll() {
  const all = new Map(), put = (qid, created, names, replies) => { const x = all.get(qid) || { qid, created, names: [], replies: [] }; x.created = Math.max(x.created, created); x.names.push(...names); x.replies.push(...replies); all.set(qid, x); };
  for (const x of dmState?.asks?.mine || []) put(x.qid, x.created, x.names, x.replies);
  for (const x of newsState?.items || []) if (x.kind === "ask" && x.mine) put(x.qid, x.created, [ASK_CH[x.channel] || ""], x.replies || []);
  return [...all.values()].map((x) => ({ ...x, names: [...new Set(x.names)], replies: x.replies.sort((a, b) => a.created - b.created) })).sort((a, b) => b.created - a.created);
}
const askMine = (id) => askAll().find((x) => x.qid === id);
function askBox(q) {
  const sent = askMine(q.id), n = Core.bag(s).aid, free = askFree(q), open = ask.open && ask.qid === q.id, pay = free ? "" : `（用一張求援符）`;
  const got = sent ? `<div class="ask-got"><b>${sent.replies.length ? "道友的看法" : "已傳到 " + sent.names.map((x) => `<span class="user-text">${E(x)}</span>`).join("、")}</b>${sent.replies.map((r) => `<p><b class="user-text">${E(r.name)}</b>：<span class="user-text">${E(r.text)}</span></p>`).join("")}${sent.replies.length ? "" : `<p class="muted">還沒有回覆${!session.mode || session.mode === "job" ? "，可以先寫別題，之後從傳音的「私訊」回來" : ""}。</p>`}${btn("看有沒有新回覆", "askcheck")}</div>` : "";
  const share = ask.share?.qid === q.id ? sharePanel(ask.share) : "";
  if (!open) return got + share + (free || n ? `<div class="row tools-row">${btn((sent ? "再問其他道友" : "向道友求助") + (free ? "" : `（求援符 ×${n}）`), "askopen")}</div>` : sent ? "" : `<p class="muted ask-tip">${modeName()}中與外界隔絕，要有求援符才能求助。坊市可買，符籙師也能畫。</p>`);
  const fs = friendsState?.friends || [], chip = (k, name) => btn(name, "askto:" + k, ask.to.includes(k) ? "active" : "");
  return got + `<div class="ask-form"><b>傳到哪裡？（可多選）</b><div class="chips">${chip("world", "世界頻")}${s.sect?.id ? chip("sect", "宗門頻") : ""}</div><small class="muted">私訊好友（最多 5 位）</small>${fs.length ? `<div class="chips">${fs.map((x) => chip(x.code, `<span class="user-text">${E(x.name)}</span>`)).join("")}</div>` : `<p class="muted">${friendsState ? "還沒有好友，可到洞府的「好友」加。" : "讀取好友中…"}</p>`}<input id="asktext" type="text" maxlength="100" placeholder="哪裡不懂？（可不填）" value="${E(ask.text)}" aria-label="哪裡不懂"><div class="row">${btn("取消", "askopen")}${btn("送出求助" + pay, "asksend", "primary")}</div><div class="ask-out"><span class="muted">或傳給遊戲外的朋友</span>${btn("分享到 LINE、Messenger…" + pay, "asklink", "full")}</div></div>`;
}
// 分享到遊戲外：附上題目文字，沒有帳號的人也能直接看題回覆；開連結可在遊戲裡作答回傳
function shareText(q, text) {
  const cut = (x, n) => { x = String(x).replace(/\s+/g, " ").trim(); return x.length > n ? x.slice(0, n) + "…" : x; };
  return `【神峰問道錄】${text || "這題我不會，請幫我看看。"}\n\n${q.src}\n${cut(q.q, 700)}\n${q.o.map((o, i) => letter(i) + ". " + cut(o, 160)).join("\n")}${q.f?.length ? "\n（這題有附圖，請開連結看）" : ""}`;
}
function sharePanel(x) {
  const full = x.text + "\n\n開連結幫忙作答：\n" + x.url;
  return `<div class="ask-form share"><b>分享這一題</b><p class="muted">對方可以直接在聊天裡回你；也可以開連結，登入遊戲後作答，回覆會出現在這一題下面。</p><div class="row">${navigator.share ? btn("選擇 App 分享", "asknative", "primary") : ""}<a class="btn-link" href="https://line.me/R/share?text=${encodeURIComponent(full)}" target="_blank" rel="noopener noreferrer">LINE</a>${btn("複製文字與連結", "askcopy")}${btn("關閉", "askshut")}</div></div>`;
}
function askRefresh() {
  const el = page === "quiz" && document.querySelector("#askbox"), q = session?.items[session.i];
  if (!el || !q || document.activeElement?.id === "asktext") return;
  const text = document.querySelector("#asktext");
  if (text) ask.text = text.value;
  el.innerHTML = askBox(q);
}
// 確認能不能送：回傳目前題目與是否免費
function askReady() {
  const q = session?.items[session.i];
  if (!q || session.result || ask.busy) return null;
  ask.text = document.querySelector("#asktext")?.value.trim() || ask.text;
  const free = askFree(q);
  if (!free && !(Core.bag(s).aid > 0)) { toast("沒有求援符"); return null; }
  return { q, free, run: session };
}
// 伺服器收下、而且真的有傳出去才消耗求援符
function askPaid({ q, free, run }) {
  if (free || session !== run || !Core.apply.use(s, { item: "aid" })) return;
  (run.meta.aid ||= []).push(q.id);
  save("use", { item: "aid" });
}
const askFail = (e) => e?.data?.error === "slow" ? "傳太快了，稍等一下" : e?.data?.error === "notfriend" ? "對方已不是好友" : e?.data?.error === "nosect" ? "先拜入宗門" : "送不出去，請確認網路";
async function askSend() {
  const go = askReady();
  if (!go) return;
  if (!ask.to.length) return toast("先選要傳到哪裡");
  ask.busy = true;
  const codes = ask.to.filter((x) => !ASK_CH[x]), sent = [];
  let dup = 0, err = null;
  try {
    if (codes.length) { const d = await dmFetch("", { action: "ask", codes, qid: go.q.id, text: ask.text }); sent.push(...d.sent); dup += codes.length - d.sent.length; }
  } catch (e) { err = e; }
  for (const ch of ask.to.filter((x) => ASK_CH[x])) {
    try { const d = await newsApi({ action: "ask", channel: ch, qid: go.q.id, text: ask.text, name: s.profile.name }); d.dup ? dup++ : sent.push(ASK_CH[ch]); } catch (e) { err = e; }
  }
  ask.busy = false;
  if (sent.length) askPaid(go);
  if (!sent.length && !dup) return toast(askFail(err));
  ask = { qid: "", open: false, to: [], text: "", busy: false };
  document.activeElement?.blur?.();
  toast(sent.length ? "已傳到 " + sent.join("、") + (err ? "；其他沒有送出" : "") : "今天已經在那裡問過這一題");
  await askPull();
}
async function askLink() {
  const go = askReady();
  if (!go) return;
  ask.busy = true;
  let d;
  try { d = await newsApi({ action: "ask", channel: "link", qid: go.q.id, text: ask.text, name: s.profile.name }); } catch (e) { return toast(askFail(e)); } finally { ask.busy = false; }
  askPaid(go);   // 閉關、秘境裡就算連結是今天稍早建的，拿出來用也要一張符
  // openExternalBrowser：讓 LINE 用手機的瀏覽器開，避免內建瀏覽器不能登入
  ask = { qid: "", open: false, to: [], text: "", busy: false, share: { qid: go.q.id, text: shareText(go.q, ask.text), url: `${location.origin}/?help=${d.id}&openExternalBrowser=1` } };
  document.activeElement?.blur?.();
  askRefresh();
  askPull();
}
// 取回私訊與傳音兩邊的回覆，不重跑整個同步
async function askPull() {
  try { newsState = await newsApi(); } catch {}
  await dmSync();
  askRefresh();
}
// 幫忙頁：選好才看得到正解與詳解，不計入自己的紀錄
function helpFind(id) {
  const x = dmState?.asks?.incoming?.find((m) => m.id === id);
  if (x) return { ...x };
  const m = dmThread?.messages?.find((y) => y.id === id && y.kind === "ask" && !y.mine);
  return m && { id, qid: m.qid, text: m.text, done: m.done, name: dmThread.peer.name, code: dmThread.peer.code };
}
function helpPage() {
  if (!help) return chuan();
  const q = bankMap.get(help.qid), on = help.pick !== undefined, head = `<div class="page-head"><h2><span class="user-text">${E(help.name)}</span> 求助</h2>${help.code ? btn("← 私訊", "dmback:" + help.code) : btn("← 傳音", "go:chuan")}</div><p class="user-text">「${E(help.text)}」</p>`;
  if (!q) return panel(head + '<p class="notice">你的題庫裡沒有這一題，重新整理遊戲後再試。</p>');
  return panel(`${head}<p class="muted">${E(q.src)} · ${E(cats[q.c])}</p><div class="question">${E(q.q)}</div>${(q.f || []).map((p, i) => `<button class="fig" data-action="zoom:${i}"><img data-plate="${E(p)}" alt="考題附圖 ${i + 1}" loading="lazy">點擊放大</button>`).join("")}${q.o.map((o, i) => `<button class="option ${on && i === q.a ? "right" : on && i === help.pick ? "bad" : ""}" data-action="helppick:${i}" ${on ? "disabled" : ""}>${letter(i)}. ${E(o)}${on && i === q.a ? " ✓ 正解" : on && i === help.pick ? " 你選的" : ""}</button>`).join("")}<p class="muted">${on ? "你的選擇會一起傳給對方。" : "先選你認為的答案，再看正解與詳解。不影響你自己的紀錄與靈氣。"}</p>`) + (on ? panel(`${help.done ? '<p class="notice">這題已經回覆過了。</p>' : `<div class="label">跟對方說說怎麼想</div><textarea id="helptext" class="note" maxlength="300" rows="3" placeholder="例如：關鍵在於…（可不填）"></textarea>${btn("傳給 " + E(help.name), "helpsend", "primary full")}${help.channel === "link" ? btn("複製回覆，貼回聊天", "helpcopy", "full") : ""}`}${explain(q)}`) : "");
}
async function helpSend() {
  if (!help || help.pick === undefined || help.busy) return;
  help.busy = true;
  const { code } = help, text = document.querySelector("#helptext")?.value.trim() || "";
  try { if (code) await dmFetch("", { action: "help", id: help.id, pick: help.pick, text }); else await newsApi({ action: "reply", id: help.id, pick: help.pick, text, name: s.profile.name }); toast("已傳給對方，謝謝你幫忙"); }
  catch (e) { help.busy = false; if (e.data?.error !== "done") return toast(e.status === 404 ? "對方已收回求助，或已不是好友" : "傳送失敗，請稍後再試"); toast("這題已經回覆過了"); }
  help = null;
  if (code) dmFocus(code); else newsFocus();
}
// 分享網址 /?help=… 或頻道裡的求助
async function helpLink(id) {
  let x;
  try { x = await newsApi(null, "?ask=" + encodeURIComponent(id)); } catch (e) { toast("這則求助已過期或被收回"); return; }
  if (x.mine) { await newsSync(); return bankMap.has(x.qid) ? askGo(x.qid) : undefined; }
  help = { id: x.id, qid: x.qid, name: x.name, text: x.text, channel: x.channel };
  bubbleOpen = false;
  go("help");
}
// 從私訊回到求助的題目：接在目前的修煉裡，不洗掉進行中的秘境或閉關
function askGo(id) {
  const q = bankMap.get(id);
  if (!q) return;
  const at = resumable() ? session.items.findIndex((x) => x.id === id) : -1;
  if (at >= 0 && (at === session.i || !session.mode || session.mode === "ret" || session.mode === "job")) { if (at !== session.i) view(at); }
  else if (resumable() && session.mode) return toast("先完成目前的" + modeName());
  else if (resumable()) { session.items.splice(session.i, 0, q); view(session.i); }
  else session = { items: [q], i: 0, result: null };
  save("next");
  go("quiz");
}
function askLists() {
  const a = dmState?.asks, short = (q) => E(q.q.slice(0, 60)) + (q.q.length > 60 ? "…" : "");
  const inc = (a?.incoming || []).filter((x) => bankMap.has(x.qid)).map((x) => `<div class="ask-row"><div><b class="user-text">${E(x.name)}</b><p class="muted">${short(bankMap.get(x.qid))}</p></div>${btn("幫忙", "helpopen:" + x.id, "primary")}</div>`).join("");
  const mine = askAll().filter((x) => bankMap.has(x.qid) && !(Date.parse(s.records[x.qid]?.last || 0) > x.created)).map((x) => `<div class="ask-row"><div><b>${x.replies.length ? x.replies.length + " 則回覆" : "等待回覆"}</b><p class="muted">${short(bankMap.get(x.qid))}</p></div>${btn("去作答", "askgo:" + x.qid)}</div>`).join("");
  return (inc ? `<div class="ask-list"><div class="label">道友求助</div>${inc}</div>` : "") + (mine ? `<div class="ask-list"><div class="label">我的求助</div>${mine}</div>` : "");
}
function newsUnread(ch) {
  const seen = UI.seen || 0;
  const dm = typeof dmState !== "undefined" && dmState && (!ch || ch === "friend") ? dmState.threads.filter((x) => x.last && !x.last.mine && x.last.created > (UI.dmSeen?.[x.code] || 0)).length : 0;
  const helped = (newsState?.items || []).filter((x) => x.kind === "ask" && x.mine && (!ch || ch === "friend") && x.replies?.some((r) => r.created > seen && !(r.name === x.name))).length;   // 我的求助有新回覆
  return dm + helped + (newsState?.items || []).filter((x) => !x.mine && x.created > seen && (x.channel || "world") !== "friend" && (!ch || (x.channel || "world") === ch)).length;
}
function chuan() {
  newsSeen();
  return `<h2 class="sys-h">傳音</h2><p class="muted">神峰（世界）、宗門、好友三個頻道。</p><div class="row bubble-acts">${btn(bubbleOn() && !UI.gone ? "縮成懸浮球" : "叫出懸浮球", "bubblecall:1")}${bubbleOn() ? btn("關閉懸浮球", "bubblecall:0") : ""}</div>${channelTabs()}${newsPanel()}`;
}
function newsSeen() {
  const last = Math.max(0, ...(newsState?.items || []).flatMap((x) => [x.created, ...(x.kind === "ask" && x.mine ? (x.replies || []).map((r) => r.created) : [])]));
  if (last > (UI.seen || 0)) { UI.seen = last; uiSave(); }
}
function bubbleHidden() {
  if (!ready || !bubbleOn()) return true;
  if (session?.mode === "ret" && page === "quiz") return true;                                  // 閉關不能傳音
  if (session?.mode === "dun" && (page === "quiz" || page === "dun") && /^y\d+$/.test(session.meta?.id || "")) return true;   // 古戰場
  if (page === "chuan") return true;
  return !!UI.gone && !(newsState?.items || []).some(x => !x.mine && x.created > Math.max(UI.dismissedAt || 0, UI.seen || 0));
}
function bubbleEls() {
  let b = document.querySelector("#bubble");
  if (!b) {
    b = document.createElement("button");
    b.id = "bubble"; b.type = "button"; b.setAttribute("aria-label", "傳音");
    b.innerHTML = '<img src="/ink/chuan.png" alt=""><i class="dot" hidden></i>';
    document.body.append(b);
    const pop = document.createElement("section");
    pop.id = "bubble-pop"; pop.hidden = true; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "傳音");
    document.body.append(pop);
    const zone = document.createElement("div");
    zone.id = "bubble-zone"; zone.hidden = true; zone.textContent = "✕";
    document.body.append(zone);
    bubbleDrag(b, zone);
  }
  return [b, document.querySelector("#bubble-pop"), document.querySelector("#bubble-zone")];
}
function bubblePlace(b) {
  const p = UI.pos, w = innerWidth, h = innerHeight;
  if (p) { b.style.left = Math.min(Math.max(8, p.x * w), w - 64) + "px"; b.style.top = Math.min(Math.max(70, p.y * h), h - 64) + "px"; b.style.bottom = "auto"; }
  else { b.style.left = "14px"; b.style.bottom = "auto"; b.style.top = h - 56 - (document.querySelector("#nav")?.hidden ? 88 : 92) + "px"; }
  if (!bubbleOpen) return;
  // 展開時像聊天室：浮球跳到最上面，原本的位置留在 UI.pos，收起就回去
  b.style.left = (parseFloat(b.style.left) + 28 < w / 2 ? 10 : w - 66) + "px";
  b.style.top = "calc(8px + env(safe-area-inset-top))";
}
function bubbleRender() {
  try { bubbleDraw(); } catch {}
}
function bubbleDraw() {
  const mark = document.querySelector("#chat .dot");
  if (mark) mark.hidden = !(newsUnread() > 0);
  const [b, pop] = bubbleEls(), hide = bubbleHidden();
  b.hidden = hide;
  if (hide) bubbleOpen = false;
  bubblePlace(b);
  const n = newsUnread();
  b.querySelector(".dot").hidden = !(dotOn() && n > 0);
  b.classList.toggle("ping", n > 0 && !bubbleOpen);
  pop.hidden = !bubbleOpen;
  if (!bubbleOpen) pop.innerHTML = "";
  else {
    // 傳音從浮球下方一路展開到螢幕最底；鍵盤出現時縮到鍵盤上緣
    const w = Math.min(520, innerWidth), v = globalThis.visualViewport;
    pop.style.width = w + "px";
    pop.style.left = (parseFloat(b.style.left) < innerWidth / 2 ? 0 : innerWidth - w) + "px";
    pop.style.bottom = (v ? Math.max(0, innerHeight - v.offsetTop - v.height) : 0) + "px";
  }
  document.body.classList?.toggle("chat-open", bubbleOpen);
  // 正在輸入時不重繪（免得打字打到一半被清掉）；按鈕被點擊後照常重繪
  const typing = pop.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || "");
  if (bubbleOpen && !typing) {
    pop.innerHTML = `<div class="pop-top">${channelTabs()}<button type="button" class="pop-x" data-action="bubbleclose" aria-label="收起傳音">✕</button></div><div class="pop-body">${newsPanel()}</div>`;
    newsSeen();
  }
}
globalThis.visualViewport?.addEventListener?.("resize", () => { if (bubbleOpen) bubbleRender(); });
function bubbleDrag(b, zone) {
  let start = null, moved = false;
  b.addEventListener("pointerdown", (e) => { start = { x: e.clientX, y: e.clientY, l: b.offsetLeft, t: b.offsetTop }; moved = false; b.setPointerCapture(e.pointerId); });
  b.addEventListener("pointermove", (e) => {
    if (!start || bubbleOpen) return;   // 展開時只能點，不能拖
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true; zone.hidden = false; b.classList?.add("drag");
    b.style.left = start.l + dx + "px"; b.style.top = start.t + dy + "px"; b.style.bottom = "auto";
    const z = zone.getBoundingClientRect(), near = Math.hypot(e.clientX - (z.left + z.width / 2), e.clientY - (z.top + z.height / 2)) < 60;
    zone.classList.toggle("hot", near);
  });
  b.addEventListener("pointerup", (e) => {
    if (!start) return;
    const hot = zone.classList.contains("hot");
    zone.hidden = true; zone.classList.remove("hot"); start = null; b.classList?.remove("drag");
    if (!moved) { bubbleOpen = !bubbleOpen; UI.gone = false; uiSave(); return bubbleRender(); }
    if (hot) { UI.dismissedAt = Math.max(UI.dismissedAt || 0, ...(newsState?.items || []).map(x => x.created)); UI.gone = true; bubbleOpen = false; uiSave(); toast("傳音浮球已收起，有新訊息時會再出現"); return bubbleRender(); }
    // 貼齊左右邊
    const x = e.clientX < innerWidth / 2 ? 8 : innerWidth - 64;
    UI.pos = { x: x / innerWidth, y: b.offsetTop / innerHeight }; uiSave();
    bubblePlace(b);
  });
}
const CH = { world: ["神峰", "📣 神峰傳音"], sect: ["宗門", "🏯 宗門傳音"], friend: ["私訊", "💬 私訊"] };
// ── 好友私訊 ──
let dmState = null, dmThread = null, delPending = "";
async function dmFetch(q = "", body) {
  const opt = body ? { method: "POST", headers: { "x-game": "v1", "Content-Type": "application/json" }, body: JSON.stringify(body) } : { headers: { "x-game": "v1" }, cache: "no-store" };
  let r = await fetch("/api/dm" + q, opt);
  if (r.status === 409) { await cardPush(true); r = await fetch("/api/dm" + q, opt); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error("dm " + r.status), { status: r.status, data: d });
  return d;
}
async function dmSync() {
  try { dmState = await dmFetch(); if (UI.dmWith) dmThread = await dmFetch("?with=" + encodeURIComponent(UI.dmWith)); } catch {}
  if (UI.dmWith && dmThread?.messages?.length) { (UI.dmSeen ||= {})[UI.dmWith] = dmThread.messages.at(-1).created; uiSave(); }
  if (page === "chuan") render(); else { bubbleRender(); askRefresh(); }
}
async function dmOpen(code) {
  UI.tab = "friend"; UI.dmWith = code || ""; uiSave();
  dmThread = null;
  await dmSync();
  if (code) setTimeout(() => { const box = document.querySelector(".dm-msgs"); if (box) box.scrollTop = box.scrollHeight; document.querySelector("#dm-text")?.focus(); }, 50);
}
async function dmSend() {
  const el = document.querySelector("#dm-text"), text = el?.value.trim();
  if (!text || !UI.dmWith) return;
  try { await dmFetch("", { code: UI.dmWith, text }); el.value = ""; } catch (e) { return toast(e.data?.error === "slow" ? "傳太快了，稍等一下" : e.data?.error === "notfriend" ? "對方已不是好友" : "傳送失敗"); }
  await dmOpen(UI.dmWith);
}
function dmPanel() {
  const ago = (t) => { const m = Math.round((Date.now() - t) / 6e4); return m < 60 ? `${Math.max(1, m)} 分` : m < 1440 ? `${Math.round(m / 60)} 時` : `${Math.round(m / 1440)} 天`; };
  if (UI.dmWith) {
    const t = dmThread;
    if (!t) return '<p class="muted ch-empty">讀取中…</p>';
    const msgs = t.messages.map((m) => `<div class="dm-msg${m.mine ? " mine" : ""}">${m.kind && bankMap.has(m.qid) ? `<small class="muted">${m.kind === "ask" ? "求助" : "回覆"} · ${E(bankMap.get(m.qid).src)}</small>` : ""}<p class="user-text">${E(m.text)}</p>${m.kind === "ask" && !m.mine ? (m.done ? '<small class="muted">已幫忙</small>' : btn("看題目幫忙", "helpopen:" + m.id, "primary")) : ""}<span class="muted">${ago(m.created)}${m.mine ? ` · <button type="button" class="link" data-action="dmdel:${m.id}">${delPending === "dm" + m.id ? "確定收回" : "收回"}</button>` : ""}</span></div>`).join("");
    return `<div class="dm-head">${btn("‹ 好友", "dmopen:")}<b class="user-text">${E(t.peer.name)}</b></div><div class="dm-msgs">${msgs || '<p class="muted ch-empty">還沒有訊息，打聲招呼吧。</p>'}</div><div class="row ch-say"><input id="dm-text" type="text" maxlength="300" placeholder="私訊 ${E(t.peer.name)}…">${btn("傳送", "dmsend", "primary")}</div>`;
  }
  const list = (dmState?.threads || []).map((x) => { const unread = x.last && !x.last.mine && x.last.created > (UI.dmSeen?.[x.code] || 0); return `<button type="button" class="dm-row${unread ? " unread" : ""}" data-action="dmopen:${E(x.code)}"><b class="user-text">${E(x.name)}</b><span class="muted user-text">${x.last ? (x.last.mine ? "你：" : "") + E(x.last.text.slice(0, 40)) : "還沒有訊息"}</span>${unread ? "<i></i>" : ""}</button>`; }).join("");
  return list ? askLists() + `<div class="dm-list">${list}</div>` : '<p class="muted ch-empty">還沒有好友。到洞府的「好友」用道友碼加好友，或在神道榜按「加好友」。</p>';
}
const tabOf = () => (UI.tab in CH ? UI.tab : "world");
function channelTabs() {
  return `<div class="ch-tabs" role="tablist">${Object.entries(CH).map(([k, [name]]) => { const n = newsUnread(k); return `<button type="button" role="tab" data-action="chtab:${k}" class="${tabOf() === k ? "active" : ""}">${name}${n ? `<i>${n}</i>` : ""}</button>`; }).join("")}</div>`;
}
function newsPanel(ch = tabOf()) {
  const world = ch === "world", can = world && s.level >= 2 && !(s.posted || []).includes(s.level);
  const ask = world && newsState?.enabled && globalThis.Notification?.permission === "default" ? `<div class="news-pub ask"><b>開啟同門通知</b><p class="muted">道友突破、傳音時，遊戲沒開也會收到通知。</p>${btn("開啟通知", "newson", "primary full")}</div>` : "";
  if (ch === "sect" && !s.sect?.id) return '<p class="muted ch-empty">拜入宗門後，就能和同宗門的道友傳音。</p>';
  if (ch === "friend") return dmPanel();
  const items = (newsState?.items || []).filter((x) => (x.channel || "world") === ch && Date.now() - x.created < 7 * 864e5).slice(0, 30);
  const ago = (t) => { const m = Math.round((Date.now() - t) / 6e4); return m < 60 ? `${Math.max(1, m)} 分鐘前` : m < 1440 ? `${Math.round(m / 60)} 小時前` : `${Math.round(m / 1440)} 天前`; };
  const list = items.map((x) => {
    const asking = x.kind === "ask", q = asking && bankMap.get(x.qid), msg = !isRealm(x), word = msg ? "讚" : "恭喜", done = x.cheered || s.cheer?.gave?.[x.id];
    const reps = (x.replies || []).map((r) => `<li><b class="user-text">${E(r.name)}</b>：<span class="user-text">${E(r.text)}</span>${r.canDelete ? ` <button type="button" class="link" data-action="rdel:${r.rid}">${delPending === "r" + r.rid ? "確定刪除" : "刪除"}</button>` : ""}</li>`).join("");
    const del = x.canDelete ? `<button type="button" class="link news-del" data-action="ndel:${E(x.id)}">${delPending === "n" + x.id ? "確定刪除？" : "刪除"}</button>` : "";
    return `<div class="news-item${msg ? " msg" : ""}" id="n-${E(x.id)}">${msg ? `<div class="news-tag"><span class="user-text">${E(x.name)}</span>${asking ? " 求助" : ""}</div><p class="user-text">${E(x.text)}</p>${q ? `<div class="news-q"><small class="muted">${E(q.src)} · ${E(cats[q.c])}</small><p>${E(q.q.slice(0, 110))}${q.q.length > 110 ? "…" : ""}</p></div>` : ""}` : `<p class="user-text">${E(newsText(x))}</p>`}<div class="news-meta"><span class="muted">${ago(x.created)}${asking ? "" : ` · ${x.cheers} 位道友${word}`} ${del}</span>${asking ? (!q ? "" : x.mine ? btn("去作答", "askgo:" + x.qid) : btn("看題目幫忙", "helpnews:" + x.id, "primary")) : x.mine ? "" : done ? `<span class="muted">已${word}</span>` : btn(msg ? "👍 讚" : "恭喜", "cheer:" + x.id, "primary")}</div>${!asking && x.mine && x.from?.length ? `<p class="muted user-text">${word}你的道友：${x.from.map(E).join("、")}</p>` : ""}${reps ? `<ul class="news-replies">${reps}</ul>` : ""}<div class="row news-reply"><input id="r-${E(x.id)}" type="text" maxlength="100" placeholder="回覆…">${btn("回覆", "nreply:" + x.id)}</div></div>`;
  }).join("");
  const pub = can ? `<div class="news-pub"><b>你已踏入${C.names[s.level]}境</b><p class="muted">發布尬廣後，開啟通知的道友即使沒開遊戲也會收到。每個境界只能發一次。</p>${btn("發布尬廣", "newspub", "primary full")}</div>` : "";
  const hint = { world: "世界頻所有道友都看得到（只有站主的傳音會推播）", sect: `同宗門的道友看得到，並會收到通知`, friend: "只有好友看得到，並會收到通知" }[ch];
  const say = `<div class="row ch-say"><input id="say-${ch}" type="text" maxlength="120" placeholder="${CH[ch][1]}…">${btn("傳音", "say:" + ch, "primary")}</div><p class="muted ch-hint">${hint}</p>`;
  return `<div class="news-board">${ask}${pub}${say}${list || '<p class="muted ch-empty">目前沒有傳音。</p>'}</div>`;
}
async function newsSay(ch) {
  const el = document.querySelector("#say-" + ch), text = el?.value.trim();
  if (!text) return;
  try { await newsApi({ action: "message", channel: ch, text, name: s.profile.name }); el.value = ""; } catch (e) { return toast(e.data?.error === "slow" ? "傳音太頻繁，稍等一下" : e.data?.error === "nosect" ? "先拜入宗門" : "傳音失敗，請稍後再試"); }
  newsSync();
}
async function newsTurn(on, quiet) {
  const el = document.querySelector("#news-state"), say = (t) => { if (el) el.textContent = t; };
  try {
    if (!on) { await newsApi({ action: "off" }); toast("已關閉尬廣通知"); return newsSync(); }
    if (!navigator.serviceWorker || !window.PushManager || !window.Notification) return say("本裝置不支援推播。iPhone 請先用 Safari 加入主畫面，再從主畫面圖示開啟。");
    if (Notification.permission === "default") await Notification.requestPermission();
    if (Notification.permission !== "granted") return say("通知沒有允許。請在系統或網站設定中允許通知。");
    say("正在連線…");
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(Error()), 7e3))]);
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(VAPID_KEY), (c) => c.charCodeAt(0)) });
    await newsApi({ action: "on", endpoint: sub.endpoint });
    if (quiet) return;
    toast("已開啟尬廣通知");
    newsSync();
  } catch (e) { say(e.status === 503 ? "伺服器尚未設定推播金鑰。" : "開啟失敗，請確認網路後再試。"); }
}
function newsPrefPanel() {
  const p = newsState, perm = globalThis.Notification?.permission;
  const tog = (label, on, act) => `<div class="row tog"><span>${label}</span>${btn(on ? "開" : "關", act + ":" + (on ? 0 : 1), on ? "primary" : "")}</div>`;
  const ui = `<div class="label">傳音浮球</div>${tog("顯示左下角浮球", bubbleOn(), "uibubble")}${tog("新訊息紅點", dotOn(), "uidot")}<p class="muted">浮球可拖曳，拖到下方中央的 ✕ 會收起，有新訊息時再出現。右上角的對話框圖示隨時可以開啟傳音。</p>`;
  const device = p?.enabled && perm === "default" ? `<p class="muted">這台裝置還沒允許通知。按一下允許，就能收到同門尬廣。</p>${btn("允許這台裝置接收通知", "newson", "primary full")}` : p?.enabled && perm === "denied" ? '<p class="muted">這台裝置封鎖了通知，請到瀏覽器或系統設定允許本站通知。</p>' : "";
  return panel(`<h3>通知</h3><div class="label">同門尬廣</div><p class="muted">道友突破境界並發布尬廣時，推播通知到這台裝置（遊戲沒開也會收到）。異獸入侵的通知在「宗門」頁設定。</p><p id="news-state" role="status"></p>${!p ? '<p class="muted">讀取設定中…（離線時無法設定）</p>' : p.enabled ? `<p>已開啟（預設）· ${p.devices} 台裝置</p>${device}<div class="row">${perm === "granted" ? btn("重新登記這台裝置", "newson") : ""}${btn("關閉尬廣通知", "newsoff")}</div>` : btn("開啟尬廣通知", "newson", "primary full")}${ui}`);
}
function todayPanel() {
  const d = Core.day(), st = Core.dayStats(s, d), signed = s.sign?.last === d, streak = signed ? s.sign.streak : Core.signStreak(s, d);
  const sign = signed ? `<span class="muted">今日已簽到 · 連續 ${s.sign.streak} 天</span>` : st.n ? btn(`簽到（連續第 ${streak} 天）`, "sign", "primary") : `<span class="muted">今天答一題即可簽到</span>`;
  return `<h2 class="ways-h"><i></i>今日功課<span></span><time>連續 7 天得聚靈丹</time></h2><div class="panel daily"><div class="row">${sign}</div>${Core.DAILY.map((t) => taskRow("daily", t, st, d)).join("")}</div>`;
}
function titleName() {
  const id = s.profile.title;
  return id ? Core.achievements(s).find((a) => a.id === id && a.done)?.name || "" : "";
}
function feats() {
  const list = Core.achievements(s), done = list.filter((a) => a.done);
  const row = (a) => `<div class="task ${a.done ? "" : "locked"}"><div><b>${E(a.name)}</b><span class="muted">${E(a.text)} · ${a.have} / ${a.need}</span>${bar(a.have / a.need * 100)}</div>${a.done ? (s.profile.title === a.id ? btn("取下", "settitle:") : btn("佩戴", "settitle:" + a.id, "primary")) : ""}</div>`;
  return panel(`${btn("← 洞府", "cave:char")}<h2>成就與稱號 · ${done.length} / ${list.length}</h2><p class="muted">達成成就即得稱號，佩戴後會顯示在山門與神道榜。</p>${titleName() ? `<p>目前稱號：<span class="feat-title">${E(titleName())}</span></p>` : ""}`) + panel(`<h3>已達成</h3>${done.length ? done.map(row).join("") : `<p class="muted">還沒有成就。</p>`}`) + panel(`<h3>修行中</h3>${list.filter((a) => !a.done).sort((x, y) => y.have / y.need - x.have / x.need).map(row).join("")}`);
}
// VAPID 公鑰（與 Sites secret VAPID_JWK 配對；換鑰須一起改並請裝置重新開啟通知）
const VAPID_KEY = "BGULOy7dv0egLGp6MQapf5SCv9F1ySC/+n7V0I8GJakjhg3fgitxwA3UUjhXdnvFtmjbwXJSyMC0JtYawfr/mq4=";
async function serverTest(check) {
  const el=document.querySelector("#push-state");
  const headers={"x-game":"v1"};
  try {
    let options={headers,cache:"no-store"};
    if (!check) {
      if (!navigator.serviceWorker || !window.PushManager || !window.Notification) {
        el.textContent="本裝置未提供 Web Push。iPhone 請先加入主畫面，再從圖示開啟。"; return;
      }
      if (Notification.permission!=="granted") {el.textContent="請先按「開啟通知」並允許通知。";return;}
      el.textContent="正在連線，請等候排程確認。";
      const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error()),7000))]);
      const key=Uint8Array.from(atob(VAPID_KEY),c=>c.charCodeAt(0));
      const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
      headers["Content-Type"]="application/json";
      options={headers,method:"POST",body:JSON.stringify({endpoint:sub.endpoint})};
    }
    const r=await fetch("/api/push-test",options);
    if(r.status===429){el.textContent="每 30 秒限測一次。請稍後查詢結果。";return;}
    if(!r.ok) {el.textContent="伺服器未受理（"+r.status+"），請重新登入或回報代碼。";return;}
    const data=await r.json();
    if(!check){el.textContent="已排程！現在可關閉遊戲並鎖屏，約 15 秒後發送。";return;}
    if(!data.started){el.textContent="還沒有伺服器測試紀錄。";return;}
    const code=data.status;
    el.textContent=new Date(data.started).toLocaleTimeString()+" · "+(code===0 ?
      (Date.now()-data.started>45000?"未取得傳送結果，請重新測試。":"等待伺服器傳送。") :
      code>=200 && code<300 ? "推播服務已接受，請查看手機通知中心。" :
      "傳送失敗（"+(code===-1?"連線或簽署錯誤":code)+"），請回報此訊息。");
  } catch {el.textContent="無法完成，請確認通知權限及網路，重新開啟遊戲再試。";}
}
function notificationPanel() {
  const permission = window.Notification?.permission;
  const help = !permission ? "此環境無法使用通知。iPhone 請用 Safari 加入主畫面，再從主畫面開啟。" :
    permission === "denied" ? "通知已封鎖。請在系統通知或瀏覽器網站設定中允許，再重新載入。" :
    permission === "granted" ? "此裝置已允許通知。" : "開啟後會傳送一則測試通知，不會觸發入侵或扣靈氣。";
  return panel(`<h3>宗門通知</h3><p role="status" id="notice-state">${help}</p>${permission && permission !== "denied" ? btn(permission === "granted" ? "傳送測試通知" : "開啟通知", "enableNotice", "primary full") : ""}<p class="muted">上方為本機通知，關閉遊戲後不會發送。</p><h3>伺服器推播測試</h3><p id="push-state" role="status">只傳給此裝置，不觸發入侵。等畫面顯示已排程後即可關閉遊戲。</p>${btn("15 秒後伺服器推播","pushTest","primary full")}${btn("查詢傳送結果","pushCheck","full")}`);
}
async function testNotification() {
  const ok = await notify("神峰問道錄", "宗門通知測試成功，無須應戰。", "/");
  const el = document.querySelector("#notice-state");
  if (!el) return;
  el.textContent = ok ? "已送出測試通知，請查看通知中心。" :
    window.Notification?.permission === "granted" ? "已授權但無法送出。請確認網路，重新載入後再試。" : "尚未授權。請在系統或網站設定中允許通知。";
  const button = document.querySelector('[data-action="enableNotice"]');
  if (button && window.Notification?.permission === "granted") button.textContent = "傳送測試通知";
}
// 系統（標題列齒輪）：存檔、題庫來源、開發人員工具；正式玩法不放測試按鈕
function gear() {
  const inv = s.sect?.id ? panel(`<h3>測試：宗門緊急任務</h3><p class="muted">手動觸發一次入侵，獎懲與正式版相同。觸發後會跳出通知，${Core.INVADE.minutes} 分鐘內答 ${Core.INVADE.need} 題（不必答對）即擊退，逾時扣 ${Core.INVADE.penalty} 靈氣。</p>${s.invasion?.status === "active" ? btn("迎戰入侵中的異獸", "invgo", "primary full") : `<div class="row">${btn("立即入侵", "invade:0", "primary")}${btn("10 秒後入侵", "invade:10")}</div><p class="muted">選「10 秒後」可先切到別的 App 或關螢幕，看通知會不會跳出來。</p>`}`) : panel(`<h3>測試：宗門緊急任務</h3><p class="muted">先拜入宗門才能測試異獸入侵。</p>`);
  return `<h2 class="sys-h">系統</h2>` + accountPanel() + newsPrefPanel() + panel(`<h3>存檔管理</h3><p>${gauth?.google ? "使用同一個 Google 帳號即可跨裝置續玩。" : "使用同一個 ChatGPT 帳號即可跨裝置續玩。"}可匯出備份，或把舊帳號的匯出檔匯入合併。</p>${btn("匯出 JSON", "export", "full")}<label>匯入並合併<input id="import" type="file" accept="application/json,.json"></label><p class="muted">每題保留作答次數較多的紀錄。相同事件識別碼不重複計算。</p>`) + panel(`<h3>題庫來源</h3><p>神專 1,225 題 · 兒專 63 題 · 附圖 189 張</p><p><a href="https://www.neuro.org.tw/specialty/specialty_02.asp" target="_blank" rel="noopener">台灣神經學學會考古題</a> · 私人學習使用。</p>`) + `<h2 class="dev-h">開發人員</h2><p class="muted">以下為站主與測試工具，正式玩法不需要使用。</p>` + feedbackPanel() + broadcastPanel() + invNextLine() + notificationPanel() + inv;
}
function sect() {
  const d = Core.day(), st = Core.dayStats(s, d), my = s.sect;
  if (!my?.id) return panel(`<h2>拜入宗門</h2><p class="muted">入門後每天有宗門任務，完成可換貢獻點；以貢獻晉升內門、核心、真傳弟子。境界夠高還能擔任執事、長老。各宗門的任務偏重不同科別。</p>${Object.entries(Core.SECTS).map(([id, x]) => `<button class="sect-pick" data-action="join:${id}"><img class="sect-art" alt="" src="/ink/sect-${id}.webp"><b>${x.name}</b><span>${x.motto}</span><span class="muted">${x.cats.map((c) => cats[c]).join("、")}</span></button>`).join("")}<div class="found"><img class="sect-art" alt="" src="/ink/sect-custom.webp"><h3>自創宗門</h3><p class="muted">自己取名、定宗旨，選 2–5 個擅長科別；宗門任務會從這些科別出題。</p><label>宗門名稱<input id="sectname" maxlength="12" placeholder="例如：神峰派"></label><label>宗旨<input id="sectmotto" maxlength="24" placeholder="一句話，可留白"></label><div class="label">擅長科別</div><div class="cats-pick">${Object.entries(cats).map(([k, v]) => `<label><input type="checkbox" value="${k}">${v}</label>`).join("")}</div>${btn("開宗立派", "found", "primary full")}</div><p class="muted">拜入或自創後不能更換。</p>`);
  const info = Core.sectInfo(s), rank = Core.RANKS[my.rank], next = Core.RANKS[my.rank + 1], post = Core.POSTS[my.post], needs = next ? Core.rankNeeds(s, my.rank + 1) : [];
  const posts = Object.entries(Core.POSTS).map(([id, p]) => {
    const ok = s.level >= p.level && my.rank >= p.rank;
    return my.post === id ? btn(`卸任${p.name}`, "post:") : `<button data-action="post:${id}" ${ok ? "" : "disabled"}>${p.name}<span class="muted">　${C.names[p.level]}境・${Core.RANKS[p.rank].name}・任務貢獻 +${p.bonus * 100}%</span></button>`;
  }).join("");
  return panel(`<img class="sect-art" alt="" src="/ink/sect-${E(my.id)}.webp"><h2 class="user-text">${E(info.name)}</h2><p class="muted"><span class="user-text">${E(info.motto || "")}</span>${my.id === "custom" ? "　·　擅長：" + info.cats.map((c) => cats[c]).join("、") : ""}</p><div class="sect-head"><div><span class="muted">身分</span><b>${rank.name}${post ? "・" + post.name : ""}</b></div><div><span class="muted">貢獻</span><b>${my.contrib.toLocaleString()}</b></div><div><span class="muted">簽到俸祿</span><b>${rank.stipend} 靈石</b></div></div>${next ? `<div class="label">晉升${next.name}</div><ul class="needs">${needs.map(([text, ok]) => `<li class="${ok ? "ok" : ""}">${ok ? "✓" : "✗"} ${text}</li>`).join("")}</ul>${next.right ? `<p class="muted">同一題重複答對只算一題。</p>` : ""}<button class="full${needs.every(([, ok]) => ok) ? " primary" : ""}" data-action="promote:${my.rank + 1}" ${needs.every(([, ok]) => ok) ? "" : "disabled"}>以 ${next.cost} 貢獻晉升${next.name}</button>` : `<p class="muted">已是真傳弟子。</p>`}`) + panel(`<h3>今日宗門任務</h3>${Core.sectTasks(s, d).map((t) => taskRow("sect", t, st, d)).join("")}<p class="muted">任務每天更換；位階越高、擔任職位，任務越多。</p>`) + panel(`<h3>宗門職位</h3><div class="posts">${posts}</div>`) + invPanel();
}
// ── 異獸入侵（宗門緊急任務）──
// 正式版：伺服器在 09:00–22:00 隨機派發並推播；遊戲從 /api/invasion 取回事件，以事件 ID 冪等套用
let invPref = null;
async function invApi(body) {
  const opt = { headers: { "x-game": "v1" }, cache: "no-store" };
  if (body) Object.assign(opt, { method: "POST", headers: { "x-game": "v1", "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const r = await fetch("/api/invasion", opt);
  if (!r.ok) throw Object.assign(Error("invasion " + r.status), { status: r.status });
  return r.json();
}
setInterval(() => {
  if (ready && invPref?.enabled && document.visibilityState === "visible") invSync(true);
}, 5 * 60 * 1000);
async function invSync(background = false) {
  const prior = s.invasion?.id;
  try {
    const d = await invApi();
    invPref = { enabled: d.enabled, devices: d.devices, shield: d.shield_until || 0, next: d.next || 0, last: d.last, odds: d.odds };
    if (s.shield?.until > invPref.shield && s.shield.until > Date.now()) invShieldPush();
    const x = d.latest, now = Date.now();
    const guarded = x && s.shield && x.at >= s.shield.from && x.at <= s.shield.until;   // 大陣期間派出的入侵不算
    if (!guarded && s.sect?.id && x && typeof x.id === "string" && x.id !== s.invasion?.id && Number.isSafeInteger(x.at) && now - x.at < 3 * 864e5 && x.deadline === x.at + Core.INVADE.minutes * 60e3) {
      const op = { id: x.id, at: x.at, qids: Core.invasionPick(bank, s, x.id) };
      if (Core.apply.invade(s, op)) save("invade", op);
    }
  } catch { invPref ||= null; }
  if ((!background || prior !== s.invasion?.id) && (page === "sect" || page === "home")) render();
}
async function invShieldPush() {
  if (!s.shield) return;
  try { await invApi({ action: "shield", until: s.shield.until }); if (invPref) invPref.shield = s.shield.until; } catch {}
}
async function invTurnOn() {
  const el = document.querySelector("#inv-state"), say = (t) => { if (el) el.textContent = t; };
  try {
    if (!navigator.serviceWorker || !window.PushManager || !window.Notification) return say("本裝置不支援推播。iPhone 請先用 Safari 加入主畫面，再從主畫面圖示開啟。");
    if (Notification.permission === "default") await Notification.requestPermission();
    if (Notification.permission !== "granted") return say("通知沒有允許。請在系統或網站設定中允許通知。");
    say("正在連線…");
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(Error()), 7e3))]);
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(VAPID_KEY), (c) => c.charCodeAt(0)) });
    await invApi({ action: "on", endpoint: sub.endpoint, freq: invPref?.freq || 1 });
    toast("已開啟異獸入侵");
    await invSync();
  } catch (e) { say(e.status === 503 ? "伺服器尚未設定推播金鑰。" : "開啟失敗，請確認網路後再試。"); }
}
async function invTurnOff() {
  try { await invApi({ action: "off" }); toast("已關閉異獸入侵"); } catch { toast("關閉失敗，請稍後再試"); }
  await invSync();
}
async function invFreq(n) {
  try { await invApi({ action: "freq", freq: n }); } catch { toast("設定失敗"); }
  await invSync();
}
function invPanel() {
  const p = invPref, on = p?.enabled;
  const body = !p ? `<p class="muted">讀取設定中…（離線時無法設定）</p>` : on
    ? `<p>已開啟 · ${p.devices} 台裝置會收到通知</p><div class="row">${btn("也讓這台裝置收到", "invon")}${btn("關閉異獸入侵", "invoff")}</div>`
    : `<p class="muted">尚未開啟。</p>${btn("開啟異獸入侵", "invon", "primary full")}`;
  const sh = s.shield && s.shield.until > Date.now() ? s.shield : null, canShield = (s.wallet || 0) >= Core.SHIELD.price && (sh ? sh.until : Date.now()) + Core.SHIELD.days * 864e5 - Date.now() <= Core.SHIELD.max * 864e5;
  const shield = `<div class="label">宗門大陣</div><p>${sh ? `大陣護山中，至 ${new Date(sh.until).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}，期間異獸不會來襲。` : "大陣未啟。"}</p>${btn(`以 ${Core.SHIELD.price} 靈石充值大陣（+${Core.SHIELD.days} 天）`, "shield", canShield ? "primary full" : "full")}<p class="muted">靈石 ${(s.wallet || 0).toLocaleString()}，最多預存 ${Core.SHIELD.max} 天。</p>`;
  return panel(`<h3>異獸入侵</h3><p class="muted">異獸是<b>全服一起</b>來襲：每晚 23:59 依站主當天答對題數推演，答得越多，隔天越不會來（最低 10%）；若來，會在隔天 09:00–22:00 之間。時間到時，開啟的道友會同時收到推播。${Core.INVADE.minutes} 分鐘內答完 ${Core.INVADE.need} 題即擊退；每答對一題得三分之一賞賜，全對共 ${Core.INVADE.qi} 靈氣、${Core.INVADE.stones} 靈石與 ${Core.INVADE.items} 件道具。沒來得及就損失 ${Core.INVADE.penalty} 靈氣（不會跌出目前境界）。關閉後不再派發。</p><p id="inv-state" role="status"></p>${body}${shield}`);
}
const invLeft = () => s.invasion?.status === "active" ? s.invasion.deadline - Date.now() : 0;
const invHits = () => s.invasion?.hit?.length || 0;
const clock = (ms) => { const t = Math.max(0, Math.ceil(ms / 1e3)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
function invExpire() {
  const v = s.invasion, now = Date.now();
  if (v?.status !== "active" || now <= v.deadline) return;
  if (Core.apply.expire(s, { id: v.id, now })) { save("expire", { id: v.id, now }); toast("山門失守，損失靈氣"); }
}
function invBanner() {
  const v = s.invasion;
  if (v?.status !== "active" || invLeft() <= 0) return "";
  return `<button class="inv-banner" data-action="invgo"><b>異獸入侵山門！</b><span>答 ${Core.INVADE.need} 題擊退 · 已應戰 ${invHits()} · 剩 <span class="inv-clock">${clock(invLeft())}</span></span></button>`;
}
function invEnter() {
  const v = s.invasion;
  if (v?.status !== "active" || invLeft() <= 0) return render();
  const items = v.qids.map((id) => bankMap.get(id)).filter(Boolean), i = items.findIndex((q) => !v.hit?.includes(q.id));
  // 回到同一次入侵：保留先前的作答，已答的題可以回看
  const results = session?.mode === "inv" && session.meta?.id === v.id ? session.results || {} : Object.fromEntries((v.hit || []).map((id) => [id, { correct: !!v.ok?.includes(id), choice: s.records[id]?.pick ?? -1, delta: 0 }]));
  session = { items, i: Math.max(0, i), result: null, results, mode: "inv", meta: { id: v.id } };
  save("start");
  go("quiz");
}
async function notify(title, body, url) {
  try {
    if (!("Notification" in window)) return false;
    if (Notification.permission === "default") await Notification.requestPermission();
    if (Notification.permission !== "granted") return false;
    const reg = navigator.serviceWorker ? await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 3e3))]) : null;
    const opt = { body, tag: url === "/" ? "notice-test" : "invade", renotify: true, requireInteraction: true, icon: "/mark-192.png", badge: "/favicon.svg", data: { url } };
    if (reg) await reg.showNotification(title, opt);
    else new Notification(title, opt).onclick = () => { focus(); if (url !== "/") invEnter(); };
    return true;
  } catch { return false; }
}
async function invadeTest(delay) {
  if (s.invasion?.status === "active") return invEnter();
  if (!s.sect?.id) return toast("先拜入宗門");
  if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission().catch(() => {});
  const fire = async () => {
    const cats = Core.sectInfo(s)?.cats || [], pool = bank.filter((q) => !cats.length || cats.includes(q.c)), top = Core.order(pool.length >= 3 ? pool : bank, s).slice(0, 30);
    const qids = top.sort(() => Math.random() - 0.5).slice(0, Core.INVADE.need).map((q) => q.id), op = { id: "inv-" + Date.now().toString(36), at: Date.now(), qids };
    if (!Core.apply.invade(s, op)) return;
    save("invade", op);
    const shown = await notify("⚠ 異獸入侵山門！", `宗門緊急任務：${Core.INVADE.minutes} 分鐘內答 ${Core.INVADE.need} 題擊退異獸，否則損失靈氣。`, "/?invade=" + op.id);
    if (!shown) toast("通知沒有開啟，直接進入迎戰");
    if (document.visibilityState === "visible") invEnter();
  };
  if (delay) { toast(delay + " 秒後異獸來襲，可以先切到別的 App"); setTimeout(fire, delay * 1e3); } else fire();
}
setInterval(() => {
  if (!ready || s.invasion?.status !== "active") return;
  document.querySelectorAll(".inv-clock").forEach((el) => { el.textContent = clock(invLeft()); });
  if (invLeft() <= 0 && page !== "quiz") render();
}, 1e3);
function render() {
  if (page === "quiz" && !session) page = "home";
  if (page === "quiz" && session?.mode === "dun" && !session.items[session.i]) page = "dun";
  if (page === "quiz" && session && session.shownFor !== session.i + ":" + session.items[session.i]?.id) {
    session.shownFor = session.i + ":" + session.items[session.i]?.id;
    session.shown = Date.now();
  }
  invExpire();
  document.body.classList?.toggle("invaded", page === "quiz" && session?.mode === "inv");
  app.innerHTML = ({ home, filter: filters, quiz, stats, save: settings, shop, peak, help: helpPage, dun: dungeons, end, mind, xinfa: manuals, sect, feats, gear, board, chuan, job: jobPage }[page] || home)();
  document.querySelectorAll("nav button, .tools [data-page]").forEach((b) => b.classList.toggle("active", b.dataset.page === ({ filter: "home", dun: "home", job: "home", end: "home", sect: "peak", board: "peak", shop: "peak", mind: "stats", xinfa: "stats", help: "chuan", feats: "save" }[page] || page)));
  document.querySelector("#nav").hidden = page === "quiz";
  bubbleRender();
  updatePage();
  if (page === "gear") {
    document.querySelector("#import").onchange = async (e) => {
      try {
        let b = JSON.parse(await e.target.files[0].text());
        validate(b);
        s = Core.merge(s, b);
        save("import", { data: b });
        render();
        toast("紀錄已合併");
      } catch (err) {
        alert("無法匯入：" + err.message);
      }
    };
  }
}
function validate(b) {
  if (!b || b.version !== 1 || !b.records || !b.events || !b.marks || !Number.isInteger(b.level) || b.level < 0 || b.level > 8) throw Error("存檔格式不符");
  for (const [id, m] of Object.entries(b.marks)) if (!bankMap.has(id) || !m || typeof m !== "object" || Object.entries(m).some(([k, v]) => k === "note" ? typeof v !== "string" || v.length > 600 : !["star", "doubt"].includes(k) || typeof v !== "boolean")) throw Error("標記不合法");
  for (let [id, r] of Object.entries(b.records)) {
    if (!bankMap.has(id) || !Number.isSafeInteger(r.right) || r.right < 0 || !Number.isSafeInteger(r.wrong) || r.wrong < 0 || typeof r.first !== "boolean" || typeof r.lastCorrect !== "boolean" || r.pick !== undefined && !(Number.isInteger(r.pick) && r.pick >= 0 && r.pick <= 9)) throw Error("題目紀錄不合法");
  }
  for (let e of Object.values(b.events)) if (!bankMap.has(e.qid) || !Number.isFinite(e.delta) || e.delta < -C.wrong || e.delta > C.eventMax || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) throw Error("事件不合法");
  const count = (v) => Number.isSafeInteger(v) && v >= 0;
  if (b.wallet !== undefined && !count(b.wallet)) throw Error("靈石不合法");
  for (const [k, field] of [["bag", Core.items], ["buffs", { qi: 1, heart: 1 }], ["clears", Object.fromEntries(Core.duns.map((d) => [d.id, 1]))]]) {
    if (b[k] === undefined) continue;
    if (!b[k] || typeof b[k] !== "object" || Object.entries(b[k]).some(([id, n]) => !(id in field) || !count(n))) throw Error("道具或秘境紀錄不合法");
  }
  if (b.owned !== undefined && (!b.owned || typeof b.owned !== "object" || Object.entries(b.owned).some(([k, n]) => !/^(robe|hair|gear|pet|aura):[a-z0-9_-]{1,24}$/.test(k) || n !== 1))) throw Error("造型紀錄不合法");
  const day = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (b.sect !== undefined && (!b.sect || !(b.sect.id in Core.SECTS || b.sect.id === "custom" && Core.validCustom(b.sect.custom)) || !day(b.sect.joined) || !count(b.sect.contrib) || !Number.isInteger(b.sect.rank) || b.sect.rank < 0 || b.sect.rank >= Core.RANKS.length || !(b.sect.post === "" || b.sect.post in Core.POSTS))) throw Error("宗門紀錄不合法");
  if (b.sign !== undefined && (!b.sign || !day(b.sign.last) || !count(b.sign.streak) || !count(b.sign.total) || b.sign.best !== undefined && !count(b.sign.best))) throw Error("簽到紀錄不合法");
  if (b.combo !== undefined && (!b.combo || !count(b.combo.cur) || !count(b.combo.best))) throw Error("連對紀錄不合法");
  if (b.profile.icon !== undefined && !/^(char|i[1-6])$/.test(b.profile.icon) || b.profile.bg !== undefined && !/^[a-z0-9-]{1,24}$/.test(b.profile.bg)) throw Error("名片外觀不合法");
  if (b.profile.sign !== undefined && (typeof b.profile.sign !== "string" || b.profile.sign.length > 60)) throw Error("簽名不合法");
  if (b.profile.listed !== undefined && typeof b.profile.listed !== "boolean" || b.profile.showStatus !== undefined && typeof b.profile.showStatus !== "boolean") throw Error("名片設定不合法");
  if (b.profile.title !== undefined && (typeof b.profile.title !== "string" || b.profile.title.length > 40)) throw Error("稱號不合法");
  if (b.done !== undefined && (!b.done || typeof b.done !== "object" || Object.entries(b.done).some(([k, n]) => !/^\d{4}-\d{2}-\d{2}:(daily|sect):[a-z0-9]{1,12}$/.test(k) || n !== 1))) throw Error("任務紀錄不合法");
  if (b.boon !== undefined && !Number.isSafeInteger(b.boon)) throw Error("靈氣紀錄不合法");
  if (b.tribDay !== undefined && (typeof b.tribDay !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(b.tribDay))) throw Error("渡劫紀錄不合法");
  if (b.posted !== undefined && (!Array.isArray(b.posted) || b.posted.some((x) => !Number.isInteger(x) || x < 2 || x > 8))) throw Error("尬廣紀錄不合法");
  if (b.cheer !== undefined && (!b.cheer || typeof b.cheer.gave !== "object" || typeof b.cheer.got !== "object" || Object.values(b.cheer.gave).some((t) => !count(t)) || Object.values(b.cheer.got).some((n) => !count(n)))) throw Error("恭喜紀錄不合法");
  if (b.shield !== undefined && (!b.shield || !count(b.shield.from) || !count(b.shield.until) || b.shield.until < b.shield.from)) throw Error("大陣紀錄不合法");
  if (b.invasion !== undefined) {
    const v = b.invasion;
    if (!v || typeof v.id !== "string" || !count(v.at) || !count(v.deadline) || !Array.isArray(v.qids) || v.qids.some((x) => !bankMap.has(x)) || !Array.isArray(v.hit || []) || !Array.isArray(v.ok || []) || !["active", "won", "lost"].includes(v.status) || v.loot !== undefined && (!Array.isArray(v.loot) || v.loot.some((k) => !(k in Core.items)))) throw Error("入侵紀錄不合法");
  }
  if (b.jobs !== undefined && (!b.jobs || typeof b.jobs !== "object" || Object.keys(b.jobs).some((k) => !(k in Core.JOBS)) || Object.values(b.jobs).some((j) => !j || !count(j.xp || 0) || j.pts !== undefined && !count(j.pts)))) throw Error("職業紀錄不合法");
  if (b.vouchers !== undefined && (!Array.isArray(b.vouchers) || b.vouchers.length > Core.JOB.vouchers || b.vouchers.some((v) => !v || typeof v.id !== "string" || typeof v.name !== "string" || v.name.length > 12))) throw Error("兌換券紀錄不合法");
  if (b.topics !== undefined && (!Array.isArray(b.topics) || b.topics.length > Core.TOPIC.max || !b.topics.every(Core.validTopic))) throw Error("自訂主題不合法");
  if (b.retreat !== undefined && (!b.retreat || !count(b.retreat.n) || !count(b.retreat.at) || !count(b.retreat.best || 0))) throw Error("閉關紀錄不合法");
}
function toggle(a, v) {
  return a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
}
function profileFields() {
  if (page === "save") {
    s.profile.name = document.querySelector("#name").value.trim() || "無名劍客";
    s.profile.root = document.querySelector("#root").value;
    s.profile.sign = (document.querySelector("#sign")?.value || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60);
    s.profile.listed = document.querySelector("#listed")?.checked !== false;
    s.profile.showStatus = document.querySelector("#showst")?.checked !== false;
  }
}
document.addEventListener("click", (e) => {
  let b = e.target.closest("button");
  if (!b || !ready) return;
  if (b.dataset.page) {
    go(b.dataset.page);
    return;
  }
  const raw = String(b.dataset.action || ""), cut = raw.indexOf(":");
  let a = cut < 0 ? raw : raw.slice(0, cut), v = cut < 0 ? undefined : raw.slice(cut + 1);
  if (a === "go") go(v);
  else if (a.startsWith("fb")) fbAction(a, v);
  else if (a === "cat") {
    f.cats = toggle(f.cats, v);
    render();
  } else if (a === "source") {
    f.sources = toggle(f.sources, v);
    render();
  } else if (a === "range") {
    f.range = v;
    render();
  } else if (a === "topic") {
    const tp = f.tp || [];
    f.tp = tp.includes(v) ? tp.filter((x) => x !== v) : [...tp, v];
    render();
  } else if (a === "mytopic") {
    f.my = toggle(f.my || [], v).filter(topicOf);
    render();
  } else if (a === "topicsave") {
    const name = (document.querySelector("#kwname")?.value || "").replace(/[\u0000-\u001f<>]/g, "").trim(), kw = String(f.kw || "").trim(), deep = !!f.deep;
    const same = (s.topics || []).find((t) => t.kw === kw && !!t.deep === deep);
    if (!name) return toast("先替主題取個名字");
    if (same) return toast("這組關鍵字已存成「" + same.name + "」");
    if ((s.topics || []).length >= Core.TOPIC.max) return toast(`最多存 ${Core.TOPIC.max} 個主題，請先刪除不用的`);
    const topic = { id: crypto.randomUUID(), name, kw, ...deep ? { deep } : {} };
    if (!Core.apply.topicAdd(s, { topic })) return toast("這組關鍵字不能儲存");
    save("topicAdd", { topic });
    f.my = [...(f.my || []), topic.id]; f.kw = ""; f.deep = false;
    render();
    toast("已存成主題「" + name + "」，並幫你選好");
  } else if (a === "view") {
    viewTab = VIEW[v] ? v : "heart";
    if (page === "stats") render(); else go("stats");
  } else if (a === "dayspan") {
    daySpan = +v === 30 ? 30 : 14;
    render();
  } else if (a === "topicgo") {
    const items = topicOf(v) ? topicQs(topicOf(v)) : [];
    if (items.length) { session = { items: Core.order(items, s), i: 0, result: null }; save("start"); go("quiz"); }
  } else if (a === "topicopen") {
    topicOpen = topicOpen === v ? "" : v;
    render();
  } else if (a === "topicgit" || a === "topicfile" || a === "topiccopy") {
    if (topicOf(v)) topicExport(a.slice(5), topicOf(v));
  } else if (a === "topicdel") {
    if (topicDrop !== v) { topicDrop = v; return render(); }
    topicDrop = "";
    if (Core.apply.topicDel(s, { tid: v })) { save("topicDel", { tid: v }); f.my = (f.my || []).filter((x) => x !== v); toast("已刪除主題"); }
    render();
  } else if (a === "boardlist") {
    s.profile.listed = v === "1";
    save("profile");
    render();
    toast(s.profile.listed ? "已登上神道榜" : "已設定不登榜");
    cardPush(true).then(boardSync);
  } else if (a === "bubblecall") {
    UI.bubble = v === "1"; UI.gone = false; uiSave();
    if (v !== "1") return render();
    bubbleOpen = true;   // 聊天縮成懸浮球，回到剛才那一頁
    go(lastPage);
    if (bubbleHidden()) toast("閉關與古戰場中不顯示懸浮球，離開後就會出現");
  } else if (a === "askopen") {
    const q = session?.items[session.i];
    if (!q) return;
    ask = { qid: q.id, open: !(ask.open && ask.qid === q.id), to: [], text: "", busy: false, share: ask.share };
    document.activeElement?.blur?.();
    askRefresh();
    if (ask.open) friendsSync().then(askRefresh);
  } else if (a === "askto") {
    if (!ASK_CH[v] && !ask.to.includes(v) && ask.to.filter((x) => !ASK_CH[x]).length >= 5) return toast("一次最多私訊 5 位");
    document.activeElement?.blur?.();
    ask.to = toggle(ask.to, v);
    askRefresh();
  } else if (a === "asksend") {
    askSend();
  } else if (a === "askcheck") {
    const before = askMine(session?.items[session.i]?.id)?.replies.length || 0;
    askPull().then(() => toast((askMine(session?.items[session.i]?.id)?.replies.length || 0) > before ? "有新的回覆" : "還沒有新的回覆"));
  } else if (a === "asklink") {
    askLink();
  } else if (a === "asknative") {
    const x = ask.share;
    if (x) navigator.share({ title: "神峰問道錄求助", text: x.text + "\n\n開連結幫忙作答：", url: x.url }).catch(() => {});
  } else if (a === "askcopy") {
    const x = ask.share;
    if (x) navigator.clipboard?.writeText(x.text + "\n\n開連結幫忙作答：\n" + x.url).then(() => toast("已複製，貼到聊天即可"), () => toast("無法複製"));
  } else if (a === "askshut") {
    ask.share = null;
    askRefresh();
  } else if (a === "helpnews") {
    helpLink(v);
  } else if (a === "helpcopy") {
    const q = bankMap.get(help?.qid), text = document.querySelector("#helptext")?.value.trim();
    if (q && help.pick !== undefined) navigator.clipboard?.writeText(`${q.src}：我選 ${letter(help.pick)}. ${q.o[help.pick]}${text ? "\n" + text : ""}`).then(() => toast("已複製"), () => toast("無法複製"));
  } else if (a === "askgo") {
    askGo(v);
  } else if (a === "helpopen") {
    help = helpFind(+v) || null;
    if (help) { bubbleOpen = false; go("help"); } else toast("對方已收回這則求助");
  } else if (a === "helppick") {
    if (help && help.pick === undefined) { help.pick = +v; render(); document.querySelector(".option.right")?.scrollIntoView({ block: "center" }); }
  } else if (a === "helpsend") {
    helpSend();
  } else if (a === "dmback") {
    dmFocus(v);
  } else if (a === "numclear") {
    f.from = f.to = "";
    render();
  } else if (a === "year" || a === "type") {
    f[a === "year" ? "y" : "t"] = v;
    f.from = f.to = "";
    if (v) f.sources = ["board"];
    render();
  } else if (a === "quick" || a === "weak") {
    f = { cats: a === "weak" ? [v] : [], sources: ["board", "past"], y: "", t: "", range: a === "weak" ? "all" : v };
    go("filter");
  } else if (a === "trainmode") {
    UI.mode = v === "ret" || v === "job" ? v : "normal";
    uiSave();
    render();
  } else if (a === "start" && UI.mode === "ret") {
    // 閉關也能選題源、科別、範圍
    if (Core.retreatCount(s) === 0 && s.retreat?.n) toast("離開超過 15 分鐘，閉關重新計算");
    const list = Core.filter(bank, s, f), items = (f.from || f.to ? list.sort((x, y) => Core.qnum(x) - Core.qnum(y)) : Core.order(list, s)).slice(0, 200);
    if (items.length) begin("ret", items, {});
  } else if (a === "start" && UI.mode === "job") {
    const list = Core.filter(bank, s, f), items = f.from || f.to ? list.sort((x, y) => Core.qnum(x) - Core.qnum(y)) : Core.order(list, s);
    if (items.length) begin("job", items, { job: jobOf(), n: 0 });
  } else if (a === "jobpick") {
    if (Core.JOBS[v]) { UI.job = v; uiSave(); render(); }
  } else if (a === "start") {
    const list = Core.filter(bank, s, f);
    session = { items: f.from || f.to ? list.sort((x, y) => Core.qnum(x) - Core.qnum(y)) : Core.order(list, s), i: 0, result: null };
    if (session.items.length) {
      save("start");
      go("quiz");
    }
  } else if (a === "answer" && !session.result && !answered(session.items[session.i])) {
    let q = session.items[session.i];
    const opt = optFor();
    session.result = { ...Core.answer(s, q, +v, new Date(), opt), choice: +v };
    answers()[q.id] = session.result;
    if (session.mode) afterAnswer(session.result);
    save("answer", { qid: q.id, choice: +v, opt });
    render();
    document.querySelector(".option.right")?.scrollIntoView({ block: "center" });
  } else if (a === "next") {
    if (session.mode === "dun" && session.back !== undefined) {   // 秘境回看中：往後翻，翻到原本的位置就回到正常流程
      if (session.i + 1 < session.back) view(session.i + 1);
      else { view(session.back); delete session.back; }
      save("next");
      return go(session.items[session.i] ? "quiz" : "dun");
    }
    session.cut = null;
    if (session.mode && session.mode !== "ret" && session.mode !== "job") {
      if (nextStep() !== false) return;
    }
    view(nextIndex());
    save("next");
    go("quiz");
  } else if (a === "prev") {
    if (session.i <= 0) return;
    if (session.mode === "dun" && session.back === undefined) session.back = session.i;
    view(session.i - 1);
    save("next");
    go("quiz");
  } else if (a === "skip") {
    if (session?.mode === "trib") return;
    const j = skipIndex();
    if (j < 0) return;
    view(j);
    save("next");
    go("quiz");
  } else if (a === "backnow") {
    if (session.back === undefined) return;
    view(session.back);
    delete session.back;
    save("next");
    go(session.items[session.i] ? "quiz" : "dun");
  } else if (a === "join") {
    if (Core.apply.join(s, { sect: v, date: Core.day() })) { save("join", { sect: v, date: Core.day() }); toast("拜入" + Core.SECTS[v].name); render(); }
  } else if (a === "found") {
    const custom = { name: document.querySelector("#sectname")?.value.trim() || "", motto: document.querySelector("#sectmotto")?.value.trim() || "", cats: [...document.querySelectorAll(".cats-pick input:checked")].map((x) => x.value) };
    if (!Core.validCustom(custom)) toast("名稱至少 2 字，擅長科別選 2–5 個");
    else if (Core.apply.join(s, { sect: "custom", date: Core.day(), custom })) { save("join", { sect: "custom", date: Core.day(), custom }); toast("開宗立派：" + custom.name); render(); }
  } else if (a === "settitle") {
    if (Core.apply.title(s, { id: v || "" })) { save("title", { id: v || "" }); toast(v ? "稱號：" + titleName() : "已取下稱號"); render(); }
  } else if (a === "pushTest" || a === "pushCheck") {
    serverTest(a === "pushCheck");
  } else if (a === "enableNotice") {
    testNotification();
  } else if (a === "invade") {
    invadeTest(+v || 0);
  } else if (a === "glogin") {
    googleLogin();
  } else if (a === "glogout") {
    googleLogout();
  } else if (a === "gadd") {
    const v2 = document.querySelector("#gmail")?.value.trim();
    if (v2) playerEdit("add", v2);
  } else if (a === "gdel") {
    playerEdit("remove", v);
  } else if (a === "pickicon" || a === "pickbg") {
    profileFields();
    if (a === "pickicon" && (v === "char" || ICONS.some(([id]) => id === v))) s.profile.icon = v;
    if (a === "pickbg" && BGS.some((b) => b.id === v)) s.profile.bg = v;
    save("profile");
    cardPush(true);
    render();
  } else if (a === "dmopen") {
    dmOpen(v);
  } else if (a === "dmsend") {
    dmSend();
  } else if (a === "ndel" || a === "rdel" || a === "dmdel") {
    const key = { ndel: "n", rdel: "r", dmdel: "dm" }[a] + v;
    if (delPending !== key) { delPending = key; return page === "chuan" ? render() : (document.querySelector("#bubble-pop").innerHTML = "", bubbleRender()); }
    delPending = "";
    (async () => {
      try {
        if (a === "dmdel") await dmFetch("", { action: "delete", id: +v });
        else await newsApi(a === "ndel" ? { action: "delete", id: v } : { action: "unreply", rid: +v });
        toast(a === "dmdel" ? "已收回" : "已刪除");
      } catch { toast("刪除失敗"); }
      a === "dmdel" ? dmOpen(UI.dmWith) : newsSync();
    })();
  } else if (a === "chtab") {
    UI.tab = v in CH ? v : "world";
    uiSave();
    if (v === "friend" && !friendsState) friendsSync();
    if (page === "chuan") render(); else { bubbleOpen = true; const pop = document.querySelector("#bubble-pop"); if (pop) pop.innerHTML = ""; bubbleRender(); }
  } else if (a === "say") {
    newsSay(v);
  } else if (a === "fadd" || a === "faccept" || a === "fdecline" || a === "fremove" || a === "fcancel") {
    friendAct({ fadd: "add", faccept: "accept", fdecline: "decline", fremove: "remove", fcancel: "cancel" }[a], a === "fadd" && !v ? document.querySelector("#fcode")?.value.trim() : v);
  } else if (a === "bubbleclose") {
    bubbleOpen = false;
    bubbleRender();
  } else if (a === "uibubble" || a === "uidot") {
    UI[a === "uibubble" ? "bubble" : "dot"] = v === "1";
    if (a === "uibubble" && v === "1") UI.gone = false;
    uiSave();
    render();
  } else if (a === "nreply") {
    newsReply(v);
  } else if (a === "broadcast") {
    newsMessage();
  } else if (a === "newspub") {
    newsPublish();
  } else if (a === "cheer") {
    newsCheer(v);
  } else if (a === "newson" || a === "newsoff") {
    newsTurn(a === "newson");
  } else if (a === "shield") {
    const at = Date.now();
    if (Core.apply.shield(s, { at })) { save("shield", { at }); toast("宗門大陣已啟動"); render(); invShieldPush(); }
    else toast((s.wallet || 0) < Core.SHIELD.price ? "靈石不足" : "大陣最多預存 " + Core.SHIELD.max + " 天");
  } else if (a === "invon") {
    invTurnOn();
  } else if (a === "invoff") {
    invTurnOff();
  } else if (a === "invfreq") {
    invFreq(+v);
  } else if (a === "invgo") {
    invEnter();
  } else if (a === "sign") {
    const d = Core.day(), before = Object.values(Core.bag(s)).reduce((x, y) => x + y, 0);
    if (Core.apply.sign(s, { date: d })) { save("sign", { date: d }); toast(`簽到成功 · 連續 ${s.sign.streak} 天${Object.values(Core.bag(s)).reduce((x, y) => x + y, 0) > before ? "，得聚靈丹" : ""}`); render(); }
  } else if (a === "claim") {
    const [kind, id] = v.split(":"), d = Core.day();
    if (Core.apply.claim(s, { kind, id, date: d })) { save("claim", { kind, id, date: d }); toast("已領取"); render(); } else toast("尚未完成");
  } else if (a === "promote") {
    if (Core.apply.promote(s, { rank: +v })) { save("promote", { rank: +v }); toast("晉升" + Core.RANKS[+v].name); render(); cardPush(true); } else toast("晉升條件還沒達到");
  } else if (a === "post") {
    if (Core.apply.post(s, { post: v })) { save("post", { post: v }); toast(v ? "就任" + Core.POSTS[v].name : "已卸任"); render(); }
  } else if (a === "note") {
    const box = document.querySelector(`textarea.note[data-qid="${CSS.escape(v)}"]`);
    if (box && bankMap.has(v)) {
      const text = box.value.trim().slice(0, 600);
      s.marks[v] = { ...s.marks[v], note: text };
      save("note", { qid: v, text });
      toast("已記下");
    }
  } else if (a === "mindcopy" || a === "mindfile" || a === "mindgit") {
    mindExport(a);
  } else if (a === "manual") {
    manualOpen = v;
    if (!v) viewTab = "heart";
    go(v ? "xinfa" : "stats");
  } else if (a === "manualquiz") {
    const x = XINFA?.find((m) => m.id === v), items = (x?.qids || []).map((id) => bankMap.get(id)).filter(Boolean);
    if (items.length) {
      session = { items: Core.order(items, s), i: 0, result: null };
      save("start");
      go("quiz");
    }
  } else if (a === "mark") {
    let id = session.items[session.i].id;
    s.marks[id] ||= {};
    s.marks[id][v] = !s.marks[id][v];
    save("mark", { qid: id, flag: v, value: s.marks[id][v] });
    render();
  } else if (a === "cave") {
    caveOpen(v);
  } else if (a === "bagpick") {
    bagPick = bagPick === v ? "" : v;
    bagRefresh();
  } else if (a === "favs" || a === "favtab") {
    fav = { tab: FAV[v] ? v : "star", cat: "", open: "", max: FAV_STEP };
    if (a === "favs") { viewTab = "fav"; go("stats"); } else render();
  } else if (a === "favcat") {
    fav = { ...fav, cat: cats[v] ? v : "", open: "", max: FAV_STEP };
    render();
  } else if (a === "favopen") {
    fav.open = fav.open === v ? "" : v;
    render();
  } else if (a === "favmore") {
    fav.max += FAV_STEP;
    render();
  } else if (a === "favmark") {
    const [flag, id] = v.split(":");
    if (!FAV[flag] || !bankMap.has(id)) return;
    s.marks[id] = { ...s.marks[id], [flag]: !s.marks[id]?.[flag] };
    save("mark", { qid: id, flag, value: s.marks[id][flag] });
    toast((s.marks[id][flag] ? "已加入" : "已取消") + FAV[flag]);
    render();
  } else if (a === "favgo") {
    const items = favList().filter((q) => s.marks[q.id]?.[fav.tab]);
    if (items.length) {
      session = { items: Core.order(items, s), i: 0, result: null };
      save("start");
      go("quiz");
    }
  } else if (a === "zoom") {
    let img = b.querySelector("img");
    if (!img.src) {
      delete img.dataset.retry;
      loadPlate(img);
      return;
    }
    document.querySelector("#zoomBody").innerHTML = `<img src="${E(img.src)}" alt="放大附圖">`;
    document.querySelector("#zoom").showModal();
  } else if (a === "trib") {
    if (s.tribDay === Core.day(new Date())) return toast("渡劫一天一次，明日再來");
    const date = Core.day(new Date());
    if (s.level < 8 && Core.xp(s) >= C.levels[s.level + 1] && Core.apply.tribStart(s, { date })) {
      save("tribStart", { date });
      // 避劫符：渡劫時自動使用，護體 +1
      const ward = Core.bag(s).ward > 0 && Core.apply.use(s, { item: "ward" });
      if (ward) save("use", { item: "ward" }), toast("避劫符生效：護體多一點");
      begin("trib", Core.tribulation(bank, s), { to: s.level + 1, need: C.trib.need[s.level], lives: C.trib.lives + (ward ? 1 : 0), ok: 0, bad: 0 });
    }
  } else if (a === "ret") {
    // 修行法門的閉關卡：到選擇修煉，預選閉關模式
    UI.mode = "ret";
    uiSave();
    go("filter");
  } else if (a === "enter") {
    const d = dunOf(v);
    if (d && s.level >= d.level) begin("dun", [], { id: d.id, floor: 0, hp: Core.DUN.hp, doors: Core.rollDoors(0), cur: "", boss: 0, log: [] });
  } else if (a === "door") {
    openDoor(+v);
  } else if (a === "quit") {
    const m = session?.meta;
    if (session?.mode === "dun") finish("離開" + dunOf(m.id).name, ["止步第 " + (m.floor + 1) + " 層。", m.log?.length ? "帶回：" + m.log.join("、") : "這趟沒有帶回寶物。"]);
    else if (session?.mode === "trib") finish("暫停渡劫", ["靈氣沒有損失，準備好了可以再渡一次。"]);
    else if (session?.mode === "inv") finish("暫時撤離", ["異獸還在山門外。時限內回來答完 " + Core.INVADE.need + " 題仍可擊退。"]);
    else if (session?.mode === "job") { const j = m.job; finish("收工", [Core.JOBS[j].name + " Lv." + Core.jobLv(Core.jobs(s)[j].xp) + "。", jobStatus(j) + "。"]); }
    else if (session?.mode === "ret") finish("出關", ["這次連續作答 " + Core.retreatCount(s) + " 題。15 分鐘內回來可以接續。"]);
  } else if (a === "jtab") {
    if (Core.JOBS[v]) { UI.jobTab = v; uiSave(); arm = ""; render(); }
  } else if (a === "jgo") {
    if (Core.JOBS[v]) { UI.mode = "job"; UI.job = v; uiSave(); go("filter"); }
  } else if (a === "jplant") {
    const i = +v, name = (document.querySelector("#pn" + i)?.value || "").trim();
    if (!name) return toast("先替靈植取個名字");
    jobDo("plant", { slot: i, name, icon: radios("pi" + i), need: radios("pg" + i) }, "種下" + name);
  } else if (a === "juproot") {
    if (armed("u" + v)) jobDo("uproot", { slot: +v }, "剷除了");
  } else if (a === "jharvest") {
    const p = Core.jobs(s).plant.plots[+v];
    jobDo("harvest", { slot: +v, key: crypto.randomUUID(), at: Date.now() }, p ? "收成：" + p.name + " 兌換券" : "");
  } else if (a === "jbrew") {
    const op = { rec: v, key: crypto.randomUUID() };
    if (v === "custom") {
      op.name = (document.querySelector("#dn")?.value || "").trim(); op.icon = radios("di"); op.need = radios("dg");
      if (!op.name) return toast("先替丹藥取個名字");
    }
    jobDo("brew", op, "起爐");
  } else if (a === "jwater") {
    jobDo("water", { slot: +v }, "甘霖灑落，澆灌 +" + Core.BOOST.dew);
  } else if (a === "jstoke") {
    jobDo("stoke", {}, "赤焰入爐，成丹率 +" + Core.BOOST.ember + "%");
  } else if (a === "jcast") {
    if (Core.jobs(s).forge.pts < (Core.JOB.cast[v] || Infinity)) return toast("鍛造不足");
    jobDo("cast", { item: v }, "鑄成" + Core.items[v].name);
  } else if (a === "jquench") {
    if (armed("q")) jobDo("quench", {}, "這爐丹棄了");
  } else if (a === "jpour") {
    const key = Core.jobs(s).dan.pot?.id;
    if (key) { jobDo("pour", { key, at: Date.now() }); const l = Core.jobs(s).dan.last; if (l?.id === key) toast(l.ok ? "成丹：" + l.name : "炸爐了，得 " + Core.JOB.fail + " 靈石"); }
  } else if (a === "jdraw") {
    if (Core.jobs(s).fu.pts < (Core.JOB.fu[v] || Infinity)) return toast("符力不足");
    jobDo("draw", { item: v }, "畫成" + Core.items[v].name);
  } else if (a === "jsmith") {
    if (Core.jobs(s).forge.pts < (Core.JOB.relics[v]?.cost || Infinity)) return toast("鍛造不足");
    jobDo("smith", { relic: v }, "鑄成" + Core.JOB.relics[v].name);
  } else if (a === "jsell") {
    const price = Core.relicPrice(s, v);
    jobDo("sell", { relic: v }, "賣得 " + price + " 靈石");
  } else if (a === "jredeem") {
    if (armed("r" + v)) jobDo("redeem", { key: v, at: Date.now() }, "兌現了，好好犒賞自己");
  } else if (a === "buy") {
    if (Core.apply.buy(s, { item: v })) {
      save("buy", { item: v });
      render();
      toast("買到" + Core.items[v].name);
    } else toast("靈石不足");
  } else if (a === "use") {
    useItem(v);
  } else if (a === "figset") {
    const [k, val] = v.split(":");
    if ((k === "gender" || k === "style") && /^[a-z]{1,12}$/.test(val)) {
      profileFields();
      s.profile[k] = val;
      if (k === "gender" && !avatarSets().some((x) => x.gender === val && x.style === avatarSet().style)) s.profile.style = avatarSets().find((x) => x.gender === val)?.style || s.profile.style;
      save("profile");
      render();
    }
  } else if (a === "wear") {
    const [kind, id] = v.split(":");
    profileFields();
    if (kind === "robe") s.profile.look = id;
    else if (kind === "pet") s.profile.pet = id || "無";
    else s.profile[kind] = id;
    save("profile");
    render();
  } else if (a === "unlock") {
    const [kind, id] = v.split(":"), x = piece(kind, id);
    if (x && Core.apply.unlock(s, { key: kind + ":" + id, price: x.price })) {
      save("unlock", { key: kind + ":" + id, price: x.price });
      profileFields();
      if (kind === "robe") s.profile.look = id;
      else if (kind === "pet") s.profile.pet = id;
      else s.profile[kind] = id;
      save("profile");
      render();
      toast("得到" + x.name);
    } else toast("靈石不足");
  } else if (a === "look" || a === "pet") {
    profileFields();
    s.profile[a] = v;
    save("profile");
    render();
  } else if (a === "profile") {
    profileFields();
    save("profile");
    cardPush(true);
    render();
    toast("已儲存角色");
  } else if (a === "export") {
    let url = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: "application/json" }));
    let link = document.createElement("a");
    link.href = url;
    link.download = "神峰問道錄-" + Core.day() + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  }
});
document.querySelector("#theme").onclick = () => {
  s.theme = s.theme === "dark" ? "light" : "dark";
  save("theme");
  theme();
};
document.querySelector("#closeZoom").onclick = () => document.querySelector("#zoom").close();
let prefix = "", owner = "", account = "", rev = 0, key = "", queue = [], busy = false, ready = false, timer, remotePoll = false, bankMap = /* @__PURE__ */ new Map();
const $ = (sel) => document.querySelector(sel);
function toast(text) {
  $("#msg").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => $("#msg").textContent = "", 2800);
}
function status(title, ok = false) {
  $("#cloud").innerHTML = icon(ok ? "synced" : "sync") + title;
  $("#cloud").dataset.ok = String(ok);
}
function resume() {
  const r = s.run;
  session = r && (r.mode || r.ids[r.i]) ? { items: r.ids.map((id) => bankMap.get(id)).filter(Boolean), i: r.i, result: r.result, results: { ...r.results || {} }, mode: r.mode, meta: r.meta, cut: r.cut, ...r.back !== undefined ? { back: r.back } : {} } : null;
  if (session?.result && session.items[session.i]) session.results[session.items[session.i].id] ||= session.result;
  if (r?.filter) f = r.filter;
}
function restore(data) {
  const base = data.state || Core.fresh();
  validate(base);
  rev = data.revision;
  s = base;
  queue = queue.filter((op) => !s.acked?.includes(op.id) && !s.events[op.id]);
  for (const op of queue) applyOp(op);
  resume();
  theme();
  persist();
}
function applyOp(op) {
  if (op.type === "answer") {
    const q = bankMap.get(op.qid), res = Core.answer(s, q, op.choice, new Date(op.time), op.opt || {});
    const last = Object.keys(s.events).at(-1);
    s.events[op.id] = s.events[last];
    delete s.events[last];
    op.run.result = { ...res, choice: op.choice };
    if (op.run.results) op.run.results[op.qid] = op.run.result;
  } else if (op.type === "mark") {
    s.marks[op.qid] = { ...s.marks[op.qid], [op.flag]: op.value };
  } else if (op.type === "note") {
    if (bankMap.has(op.qid) && typeof op.text === "string") s.marks[op.qid] = { ...s.marks[op.qid], note: op.text.slice(0, 600) };
  } else if (op.type === "profile") s.profile = op.profile;
  else if (op.type === "theme") s.theme = op.theme;
  else if (op.type === "upgrade" && s.level + 1 === op.level && Core.xp(s) >= C.levels[op.level]) s.level++;
  else if (op.type === "import") s = Core.merge(s, op.data);
  else if (Core.apply[op.type]) Core.apply[op.type](s, op);
  if ("run" in op) s.run = op.run;
}
function persist() {
  if (!key) return;
  try {
    if (queue.length) localStorage.setItem(key, JSON.stringify(queue));
    else localStorage.removeItem(key);
  } catch {
    toast("裝置暫存空間不足，請等候雲端同步。");
  }
}
function save(type, fields = {}) {
  if (!ready) return;
  const op = { type, created: Date.now(), id: crypto.randomUUID(), ...fields };
  if (["start", "next", "answer", "mark", "step", "loot", "use", "upgrade", "clear"].includes(type)) {
    s.run = session && (session.mode || session.items[session.i]) ? { i: session.i, ids: session.items.map((q) => q.id), result: session.result, results: session.results || {}, ...session.back !== undefined ? { back: session.back } : {}, filter: structuredClone(f), ...session.mode ? { mode: session.mode, meta: structuredClone(session.meta) } : {}, ...session.cut ? { cut: session.cut } : {} } : null;
    op.run = s.run;
  }
  if (type === "answer") {
    const last = Object.keys(s.events).at(-1);
    op.id = last;
    op.time = s.records[op.qid].last;
  }
  if (type === "profile") op.profile = { ...s.profile };
  if (type === "upgrade") op.level = s.level;
  if (type === "theme") op.theme = s.theme;
  queue.push(op);
  persist();
  sync();
}
async function sync(poll = false) {
  if (!ready) return;
  if (busy) {
    if (poll) remotePoll = true;
    return;
  }
  busy = true;
  let failed = false;
  try {
    if (poll && !queue.length) {
      const r = await fetch("/api/save?rev=" + rev, { cache: "no-store", signal: AbortSignal.timeout(16e3) });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (data.owner !== owner) throw Error();
      if (!data.unchanged && !captureForm()) {
        restore(data);
        render();
        toast("已載入其他裝置的進度");
      }
    }
    let conflicts = 0;
    while (queue.length) {
      status("同步中");
      const count = queue.length, ack = [...s.acked || [], ...queue.map((o) => o.id)].slice(-128);
      const r = await fetch("/api/save", { method: "POST", headers: { "Content-Type": "application/json", "x-game": "v1" }, body: JSON.stringify({ owner, revision: rev, state: { ...s, acked: ack } }), signal: AbortSignal.timeout(2e4) });
      if (r.status === 409 && ++conflicts <= 4) {
        restore(await r.json());
        render();
        continue;
      }
      if (!r.ok) throw Error();
      const data = await r.json();
      if (data.revision !== rev + 1) throw Error();
      rev = data.revision;
      s.acked = ack;
      queue.splice(0, count);
      persist();
    }
    status("已同步", true);
  } catch {
    failed = true;
    status(queue.length ? "待同步" : "重新連線");
  } finally {
    busy = false;
    if (!failed && remotePoll) {
      remotePoll = false;
      sync(true);
    }
  }
}
function captureForm() {
  if (document.activeElement?.matches?.("textarea.note, .found input, .jobform input, #kw, #kwname, #asktext, #helptext")) return true;
  if (page === "save" && $("#name") && (document.activeElement === $("#name") || $("#name").value !== s.profile.name || $("#root").value !== s.profile.root)) return true;
  return false;
}
const urls = /* @__PURE__ */ new Map();
async function loadPlate(img) {
  const path = img.dataset.plate, n = path.match(/^p\/(\d+)\.jpg$/)?.[1];
  if (!n) return;
  if (["95","123","138"].includes(n)) {
    img.replaceWith(document.createTextNode("此附圖待去識別化，暫不顯示。"));
    return;
  }
  try {
    if (!urls.has(path)) {
      const endpoint = "/api/figure?n=" + n;
      let r = await fetch(endpoint);
      if (r.status === 204) {
        const file = await fetch("/plates/" + n + ".bin");
        if (!file.ok) throw Error();
        r = await fetch(endpoint, { method: "POST", headers: { "x-game": "v1" }, body: await file.arrayBuffer() });
      }
      if (!r.ok || !r.headers.get("content-type")?.includes("image/jpeg")) throw Error();
      const blob = await r.blob();
      if (urls.size >= 12) {
        const oldest = urls.keys().next().value;
        URL.revokeObjectURL(urls.get(oldest));
        urls.delete(oldest);
      }
      if (!urls.has(path)) urls.set(path, URL.createObjectURL(blob));
    }
    img.src = urls.get(path);
  } catch {
    img.alt = "附圖載入失敗，點此重試";
    img.dataset.retry = "1";
  }
}
function updatePage() {
  document.body.dataset.page = page;
  document.querySelectorAll("img[data-plate]").forEach(loadPlate);
}
$("#cloud").onclick = () => {
  if (ready) {
    status("同步中");
    sync(true);
  } else location.reload();
};
window.addEventListener("online", () => sync(true));
window.addEventListener("beforeunload", (e) => {
  if (queue.length) {
    e.preventDefault();
    e.returnValue = true;
  }
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !captureForm()) sync(true);
});
setInterval(() => {
  if (!document.hidden && !captureForm()) sync(true);
}, 2e4);
// ── Google 帳號登入（存檔在玩家自己的 Google 雲端硬碟）──
let gauth = null;
async function gauthInfo() {
  try { gauth = await (await fetch("/api/gauth", { cache: "no-store" })).json(); } catch { gauth = null; }
  return gauth;
}
function gsiLoad() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true; sc.onload = ok; sc.onerror = no; document.head.append(sc); });
}
async function googleLogin() {
  const say = (t) => { const el = document.querySelector("#login-state"); if (el) el.textContent = t; };
  try {
    if (!gauth?.configured) return say("Google 登入尚未設定。");
    say("開啟 Google 登入視窗…");
    await gsiLoad();
    const client = google.accounts.oauth2.initCodeClient({ client_id: gauth.clientId, scope: gauth.scope, ux_mode: "popup", callback: async (res) => {
      if (!res.code) return say("登入已取消。");
      say("登入中…");
      const r = await fetch("/api/gauth", { method: "POST", headers: { "x-game": "v1", "Content-Type": "application/json" }, body: JSON.stringify({ code: res.code }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) return location.reload();
      say(d.error === "not invited" ? `${d.email || "這個帳號"} 還沒受邀。請請站主把你的 Gmail 加入名單。` : d.error === "scope" ? "需要勾選「Google 雲端硬碟」權限才能存檔，請再登入一次並勾選。" : d.error === "consent" ? "請到 Google 帳戶的「第三方應用程式」移除神峰問道錄後再登入一次。" : "登入失敗，請再試一次。");
    }, error_callback: () => say("登入視窗被關閉或被擋下，請允許彈出視窗後再試。") });
    client.requestCode();
  } catch { say("無法載入 Google 登入，請確認網路。"); }
}
async function loginScreen() {
  await gauthInfo();
  app.innerHTML = panel(`<h2>登入神峰問道錄</h2><p>使用 ChatGPT 帳號開啟本站，或用受邀的 Google 帳號登入。</p>${gauth?.configured ? `${btn("用 Google 帳號登入", "glogin", "primary full")}<p class="muted">Google 登入的存檔會放在你自己的 Google 雲端硬碟（本遊戲專用的隱藏資料夾），換手機登入同一個帳號即可接續。</p>` : '<p class="muted">Google 登入尚未開放。</p>'}<p id="login-state" role="status"></p>`);
}
async function googleLogout() {
  await fetch("/api/gauth", { method: "POST", headers: { "x-game": "v1", "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) }).catch(() => {});
  location.reload();
}
async function playerEdit(action, email) {
  const r = await fetch("/api/gauth", { method: "POST", headers: { "x-game": "v1", "Content-Type": "application/json" }, body: JSON.stringify({ action, email }) }).catch(() => null);
  toast(r?.ok ? (action === "add" ? "已加入名單" : "已移出名單") : "名單更新失敗");
  await gauthInfo();
  render();
}
function accountPanel() {
  const g = gauth?.google;
  const who = g ? `<p>以 Google 帳號 ${E(g.email)} 登入。存檔放在你的 Google 雲端硬碟（本遊戲專用的隱藏資料夾，可在雲端硬碟「設定 → 管理應用程式」查看或刪除）。</p>${btn("登出", "glogout", "full")}` : `<p>以 ChatGPT 帳號 ${E(account)} 登入，存檔在本站雲端。</p>`;
  const list = gauth?.owner && gauth.configured ? `<div class="label">受邀的 Google 帳號</div><p class="muted">名單內的 Gmail 可以用 Google 登入，存檔在他們自己的雲端硬碟。</p>${(gauth.players || []).map((e) => `<div class="row player-row"><span class="user-text">${E(e)}</span>${btn("移除", "gdel:" + e)}</div>`).join("") || '<p class="muted">名單是空的。</p>'}<div class="row"><input id="gmail" type="email" placeholder="someone@gmail.com" autocomplete="off">${btn("加入", "gadd", "primary")}</div>` : "";
  return panel(`<h3>帳號</h3>${who}${list}`);
}
async function init() {
  try {
    const [br, sr] = await Promise.all(["/api/bank", "/api/save"].map((path) => fetch(path, { cache: "no-store" })));
    if (br.status === 401 || sr.status === 401) return loginScreen();
    if (!br.ok || !sr.ok) throw Error();
    bank = (await br.json()).flat();
    bankMap = new Map(bank.map((q) => [q.id, q]));
    Core.useBank(bankMap);
    if (bank.length < 1288 || bankMap.size !== bank.length) throw Error();
    const data = await sr.json();
    owner = data.owner;
    account = data.name;
    if (!owner) throw Error();
    prefix = "mojian-pending-v1:" + owner + ":";
    key = prefix + device();
    try {
      const pending = /* @__PURE__ */ new Map(), others = [];
      for (const k of Object.keys(localStorage)) {
        if (!k.startsWith(prefix)) continue;
        const q = JSON.parse(localStorage.getItem(k) || "[]");
        for (const op of q) pending.set(op.id, op);
        if (k !== key) others.push(k);
      }
      queue = Array.from(pending.values()).sort((a, b) => a.created - b.created);
      if (queue.length) {
        localStorage.setItem(key, JSON.stringify(queue));
        for (const k of others) localStorage.removeItem(k);
      }
    } catch {
    }
    try {
      const x = await fetch("/xinfa.json");
      if (x.ok) {
        const list = await x.json();
        if (Array.isArray(list)) XINFA = list.filter((m) => m && typeof m.id === "string" && typeof m.title === "string" && typeof m.html === "string");
      }
    } catch {
    }
    try {
      const w = await fetch("/avatar/manifest.json", { cache: "no-cache" });
      if (w.ok) {
        const m = await w.json();
        if (LAYERS.every(([k]) => Array.isArray(m[k])) && m.robe.length && m.hair.length) WARDROBE = m;
      }
    } catch {
    }
    try {
      const g = await fetch("/bg.json", { cache: "no-cache" });
      if (g.ok) { const list = (await g.json()).filter((x) => /^[a-z0-9-]{1,24}$/.test(x.id) && /^\/[a-z0-9/_.-]+\.(png|webp|jpg)$/i.test(x.src)); if (list.length) BGS = list; }
    } catch {
    }
    restore(data);
    ready = true;
    try { navigator.serviceWorker?.register("/sw.js").catch(() => {}); navigator.serviceWorker?.addEventListener("message", async (e) => { if (e.data?.type === "invade") { await invSync(); invEnter(); } }); } catch {}
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { invSync(); newsSync(); beat(); if (page === "board") boardSync(); } });
    globalThis.navigator?.serviceWorker?.addEventListener("message", (e) => { if (e.data?.type === "news") newsFocus(e.data.id, e.data.reply); if (e.data?.type === "dm" && /^[2-9A-Z]{6}$/.test(e.data.code || "")) dmFocus(e.data.code); });
    const qs = new URLSearchParams(location.search), focus = qs.get("news"), wantReply = qs.has("reply");
    if (focus) history.replaceState(null, "", "/");
    const dmq = qs.get("dm"), helpq = qs.get("help");
    if (dmq && /^[2-9A-Z]{6}$/.test(dmq)) { history.replaceState(null, "", "/"); dmFocus(dmq); }
    else if (focus) newsFocus(focus, wantReply); else newsSync();
    if (/^news-[a-z0-9-]{1,40}$/.test(helpq || "")) { history.replaceState(null, "", "/"); helpLink(helpq); }
    boardSync(); setTimeout(beat, 3e3);
    gauthInfo().then(() => { if (page === "gear") render(); });
    const fromPush = new URLSearchParams(location.search).has("invade");
    if (fromPush) { history.replaceState(null, "", "/"); await invSync(); if (s.invasion?.status === "active") { invEnter(); sync(); return; } }
    else invSync();
    render();
    sync();
  } catch {
    status("重試");
    app.innerHTML = '<section class="panel"><h2>修行錄尚未載入</h2><p>請確認網路與 ChatGPT 登入狀態，再重新載入。雲端進度會保留。</p><a href="/">重新載入</a></section>';
  }
}
function device() {
  try {
    return crypto.randomUUID();
  } catch {
    return "local";
  }
}
init();
