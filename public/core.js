// 神峰問道錄｜遊戲規則核心。只做計算，不碰畫面與網路，瀏覽器與測試共用。
// 存檔仍是 version 1：以下新增的欄位都是選填，舊存檔缺少時一律視為預設值。
//   wallet 靈石、bag 道具數、buffs 生效中的丹藥、retreat 閉關連續題數、
//   dun 進行中的秘境、clears 各秘境通關次數
const Core = (() => {
  const C = {
    xp: [10, 15, 25], wrong: 5, root: 1.2, intervals: [1, 3, 7, 14, 30],
    levels: [0, 80, 300, 800, 1800, 3600, 7000, 12000, 18500],
    names: ['煉體', '煉氣', '築基', '金丹', '元嬰', '化神', '渡劫', '大乘', '飛升'],
    over: 1.2,   // 每個境界最多存到圓滿門檻的 1.2 倍，突破後才會再增加
    // 各境界出題比例 [易, 中, 難]（%）
    mix: [[80, 20, 0], [65, 30, 5], [50, 40, 10], [35, 50, 15], [25, 50, 25], [15, 50, 35], [10, 45, 45], [10, 40, 50], [10, 40, 50]],
    // 閉關：每連續作答 every 題升一重，每重靈氣 +add，最多 max 重；離開 keep 毫秒內回來可續；fast 毫秒內答錯不計
    ret: { every: 5, add: 0.1, max: 5, keep: 15 * 60e3, fast: 3e3 },
    // 天劫：突破到第 n 境需答對的題數，可失誤 2 次
    trib: { need: [5, 6, 7, 8, 9, 10, 10, 10], lives: 3, demons: 2 },
    stones: { first: 4, again: 1, trib: [80, 100, 120, 140, 160, 180, 200, 220], clear: 120, reclear: 50 },
    eventMax: 200,
  };
  const cats = { vasc: '腦血管', epi: '癲癇腦波', move: '動作障礙', dem: '失智認知', nm: '神經肌肉', imm: '免疫脫髓鞘', head: '頭痛眩暈', inf: '神經感染', loc: '定位解剖', crit: '腫瘤重症代謝', ped: '兒神遺傳', lab: '電生理檢查', sleep: '睡眠自律' };
  const items = {
    eye: { name: '天眼符', price: 60, text: '作答時刪去兩個錯誤選項' },
    shift: { name: '縮地符', price: 40, text: '作答時換一題' },
    heart: { name: '護心丹', price: 50, text: '下一次答錯不扣靈氣，天劫或秘境中也不扣護體' },
    qi: { name: '聚靈丹', price: 80, text: '接下來 5 次答對，靈氣加倍' },
    // craft：只能由職業做出，坊市不賣、秘境與異獸不掉落
    ward: { name: '避劫符', price: 0, craft: true, text: '渡劫時自動使用，護體多一點' },
    // 美術單 008：圖在 public/ink/<代碼>.png
    dew: { name: '甘霖露', price: 35, text: '在職業頁對一株生長中的靈植使用：澆灌 +5，每株一次' },
    ember: { name: '赤焰丹', price: 45, text: '在職業頁投入丹爐：這一爐成丹率 +8%，每爐一次' },
    merit: { name: '同門帖', price: 50, text: '下次完成宗門任務多得 15 貢獻，限目前宗門、不能疊加' },
    compass: { name: '探幽盤', price: 60, text: '秘境遇到不會的題目，作答前可退回分歧，改走另一道門，每場一次' },
    stormgem: { name: '引雷晶', price: 80, text: '渡劫中使用：下一題答對多得 40 靈氣，答錯失效，每場一次' },
    aid: { name: '求援符', price: 60, text: '閉關或秘境中與外界隔絕時，可把眼前這題傳出去求助，每題一張' },
  };
  const BOOST = { dew: 5, ember: 8, merit: 15, storm: 40 };
  const ASK_LOCK = ['ret', 'dun'];   // 閉關、秘境與外界隔絕，求助要用求援符；渡劫與異獸入侵可以直接喊人
  const drops = ['eye', 'shift', 'heart', 'qi'];   // 秘境寶箱、異獸戰利品只掉這四種

  // ── 職業：選一個工坊答題，答對推進該工坊；答錯不退進度 ──
  const JOBS = {
    plant: { name: '靈植師', hall: '靈田', verb: '照料靈田', text: '種下自訂的靈植，答對澆灌，收成兌換券犒賞自己' },
    dan: { name: '煉丹師', hall: '丹房', verb: '看守丹爐', text: '答對添火，成丹率看這一爐的答對率' },
    fu: { name: '符籙師', hall: '符堂', verb: '靜心畫符', text: '答對累積符力，畫出縮地符、天眼符、避劫符' },
    forge: { name: '鑄器師', hall: '器閣', verb: '開爐鍛造', text: '答對累積鍛造，鑄成法器可換靈石' },
  };
  const JOB = {
    lv: [0, 30, 100, 250, 500, 1000],            // 職業經驗（答對題數）門檻：Lv.1–6
    grow: [20, 50, 100], plots: 3,               // 靈植所需答對題數；靈田最多 3 格（Lv.1 兩格、Lv.2 起三格）
    pills: { qi: 30, heart: 40, ember: 35 }, fail: 15,      // 丹方所需答對題數；炸爐安慰 15 靈石
    fu: { shift: 25, eye: 25, ward: 60, merit: 40, aid: 40 },
    cast: { compass: 50, stormgem: 70 },          // 鑄器也能鑄的道具（耗鍛造）        // 畫符所需符力
    relics: { jade: { name: '玉佩', cost: 30, price: 50 }, bell: { name: '清心鈴', cost: 50, price: 90 }, mirror: { name: '照妖鏡', cost: 80, price: 150 }, sword: { name: '青鋒劍', cost: 120, price: 240 } },
    icons: 12, vouchers: 100,
  };
  const jobs = (s) => {
    const j = s.jobs ||= {};
    j.plant ||= { xp: 0, plots: [null, null, null] }; j.dan ||= { xp: 0, pot: null }; j.fu ||= { xp: 0, pts: 0 }; j.forge ||= { xp: 0, pts: 0, relics: {} };
    return j;
  };
  const jobLv = (xp) => JOB.lv.filter((t) => xp >= t).length;
  const plotsOpen = (s) => Math.min(JOB.plots, jobLv(jobs(s).plant.xp) + 1);
  const danRate = (s) => { const p = jobs(s).dan.pot; if (!p) return 0; const n = p.ok + p.bad; return Math.max(5, Math.min(100, (n ? Math.round(100 * p.ok / n) : 100) + 5 * (jobLv(s.jobs.dan.xp) - 1) + (p.ember ? BOOST.ember : 0))); };
  const relicPrice = (s, k) => Math.round(JOB.relics[k].price * (1 + 0.1 * (jobLv(jobs(s).forge.xp) - 1)));
  const okName = (n) => typeof n === 'string' && n.trim().length >= 1 && n.trim().length <= 12;
  const okIcon = (i) => Number.isInteger(i) && i >= 1 && i <= JOB.icons;
  function work(s, job, correct) {
    const j = jobs(s)[job];
    if (job === 'dan' && j.pot && j.pot.ok < j.pot.need) correct ? j.pot.ok++ : j.pot.bad++;
    if (!correct) return;
    j.xp++;
    if (job === 'plant') j.plots.forEach((p) => { if (p && p.got < p.need) p.got++; });
    if (job === 'fu' || job === 'forge') j.pts++;
  }
  function voucher(s, v) {
    const list = s.vouchers ||= [];
    if (list.some((x) => x.id === v.id)) return false;
    list.push(v);
    while (list.length > JOB.vouchers) { const i = list.findIndex((x) => x.used); if (i < 0) break; list.splice(i, 1); }
    return true;
  }
  // 秘境：[代碼, 名稱, 科別（空陣列＝全科）, 開放境界, 年度（古戰場）]
  const duns = [
    ['blood', '血河谷', ['vasc'], 0], ['thunder', '雷音洞', ['epi'], 0], ['wood', '顫木林', ['move'], 0], ['maze', '百骸迷宮', ['loc'], 0],
    ['inn', '黃粱客棧', ['sleep'], 0], ['puppet', '傀儡古陣', ['nm'], 1], ['lethe', '忘川渡', ['dem', 'head'], 1], ['cold', '裂鞘寒潭', ['imm', 'inf'], 1],
    ['pulse', '觀脈臺', ['lab'], 1], ['fire', '焚爐劫地', ['crit'], 2], ['child', '幼靈谷', ['ped'], 2],
    ['y115', '115 年古戰場', [], 2, 115], ['y114', '114 年古戰場', [], 2, 114], ['y113', '113 年古戰場', [], 2, 113], ['y112', '112 年古戰場', [], 2, 112], ['y111', '111 年古戰場', [], 1, 111], ['y110', '110 年古戰場', [], 1, 110],
    ['void', '太虛幻境', [], 3],
  ].map(([id, name, cs, lv, y]) => ({ id, name, cats: cs, level: lv, y }));
  const DUN = { floors: 8, hp: 4, boss: 3 };
  // 探幽盤：還沒作答、不在回看、這層還有別的門、這場沒用過，才能退回分歧；回傳要封住的門，不能用時回傳 -1
  function dunFork(run) {
    const m = run?.mode === 'dun' && run.meta, q = m && run.items[run.i];
    if (!q || run.result || run.back !== undefined || m.compass || !(m.hp > 0) || !(m.doors?.length > 1)) return -1;
    return m.doors.indexOf(m.cur);
  }

  // ── 宗門、每日簽到、每日任務 ──
  // 進度一律由當天的作答事件算出，領取時只記「哪天、哪個任務」，重播結果相同
  const SECTS = {
    qinglan: { name: '青嵐劍宗', motto: '以血脈為劍，以定位為心', cats: ['vasc', 'crit', 'loc', 'inf'] },
    xuanji: { name: '玄機閣', motto: '觀腦波電流，推演天機', cats: ['epi', 'lab', 'sleep', 'head'] },
    baicao: { name: '百草谷', motto: '調和筋脈，溫養神識', cats: ['nm', 'imm', 'move', 'dem', 'ped'] },
  };
  // 自創宗門：名稱、宗旨與擅長科別由玩家決定
  const sectInfo = (s) => s.sect?.id === 'custom' ? s.sect.custom : SECTS[s.sect?.id];
  const validCustom = (c) => !!c && typeof c.name === 'string' && c.name.trim().length >= 2 && c.name.length <= 12 && typeof c.motto === 'string' && c.motto.length <= 24
    && Array.isArray(c.cats) && c.cats.length >= 2 && c.cats.length <= 5 && new Set(c.cats).size === c.cats.length && c.cats.every((k) => k in cats);
  // 晉升弟子位階：貢獻（晉升時扣除）之外，內門看境界，核心、真傳看答對過幾題不同的題目
  const RANKS = [
    { name: '外門弟子', cost: 0, stipend: 10, tasks: 2 },
    { name: '內門弟子', cost: 200, level: 2, stipend: 20, tasks: 3 },
    { name: '核心弟子', cost: 600, right: 50, stipend: 35, tasks: 3 },
    { name: '真傳弟子', cost: 1500, right: 100, stipend: 50, tasks: 4 },
  ];
  // 職位：需要境界與弟子位階；任務貢獻加成
  const POSTS = {
    deacon: { name: '執事', level: 3, rank: 1, bonus: 0.2 },
    elder: { name: '長老', level: 4, rank: 2, bonus: 0.4 },
    grand: { name: '太上長老', level: 5, rank: 3, bonus: 0.6 },
  };
  const DAILY = [
    { id: 'n10', text: '作答 10 題', need: { n: 10 }, reward: { stones: 20 } },
    { id: 'ok8', text: '答對 8 題', need: { ok: 8 }, reward: { item: 'shift' } },
    { id: 'hard2', text: '答對 2 題難題', need: { hard: 2 }, reward: { item: 'heart' } },
  ];
  const SIGN = { stones: 10, week: 'qi' };
  // 異獸入侵：時限內作答 3 題（不必答對）即擊退；逾時扣靈氣
  const INVADE = { need: 3, minutes: 30, qi: 150, stones: 150, items: 3, penalty: 60 };
  const invReward = (k) => ({ qi: Math.round(INVADE.qi * k / INVADE.need), stones: Math.round(INVADE.stones * k / INVADE.need), items: Math.round(INVADE.items * k / INVADE.need) });
  // 境界層次：煉體、煉氣、築基以十等份分「第一層」到「第十層」，靈氣達到渡劫門檻為「圓滿」；
  // 金丹以上分前期、中期、後期與圓滿；飛升不分。層次只是顯示，層與層之間不必渡劫。
  const LAYER_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'], LAYERS = 10;
  function stage(s, x = xp(s)) {
    const n = s.level, lo = C.levels[n], hi = C.levels[n + 1], name = C.names[n];
    if (hi === undefined) return { name, label: name, full: false };
    if (x >= hi) return { name, label: name + '圓滿', full: true };
    const f = Math.max(0, (x - lo) / (hi - lo));
    if (n <= 2) return { name, label: `${name}第${LAYER_NUM[Math.min(LAYERS - 1, Math.floor(f * LAYERS))]}層`, full: false };
    return { name, label: name + ['前期', '中期', '後期'][Math.min(2, Math.floor(f * 3))], full: false };
  }
  // 尬廣：恭喜別人得 5 靈石（每天前 5 次），自己的公告每多一位道友恭喜得 2 靈石
  const CHEER = { give: 5, got: 2, daily: 5, max: 200 };
  const twDay = (t) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);
  // 宗門大陣：花靈石護山 3 天，期間伺服器不派異獸；可續充，最多預存 9 天
  const SHIELD = { price: 100, days: 3, max: 9 };
  const shielded = (s, t = Date.now()) => !!s.shield && t >= s.shield.from && t <= s.shield.until;
  // 入侵題目：從宗門擅長科別中，以事件 ID 為種子挑題，多台裝置會挑到同樣三題
  const invasionPick = (bank, s, id) => {
    const cats = sectInfo(s)?.cats || [], pool = bank.filter((q) => cats.includes(q.c)), list = (pool.length >= INVADE.need ? pool : bank).slice().sort((a, b) => a.id < b.id ? -1 : 1), r = seeded(id);
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list.slice(0, INVADE.need).map((q) => q.id);
  };
  const seeded = (str) => { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; };
  // ── 成就與稱號：全部由存檔算出，只存玩家選用的稱號 ──
  const SHORT = { vasc: '腦血', epi: '癲癇', move: '動障', dem: '失智', nm: '神肌', imm: '免疫', head: '頭暈', inf: '感染', loc: '定位', crit: '重症', ped: '兒神', lab: '電生理', sleep: '睡眠' };
  function achievements(s) {
    const recs = Object.entries(s.records || {}), byCat = {}, okCat = {};
    let answered = 0, correct = 0;
    for (const [id, r] of recs) {
      const q = BANK?.get(id), n = (r.right || 0) + (r.wrong || 0);
      answered += n; correct += r.right || 0;
      if (q) { byCat[q.c] = (byCat[q.c] || 0) + n; okCat[q.c] = (okCat[q.c] || 0) + (r.right || 0); }
    }
    const clears = s.clears || {}, totalClear = Object.values(clears).reduce((a, b) => a + b, 0);
    const out = [];
    const add = (id, name, text, have, need) => out.push({ id, name, text, have: Math.min(have, need), need, done: have >= need });
    for (const k of Object.keys(cats)) {
      add(`cat50-${k}`, `${SHORT[k]}行者`, `${cats[k]}作答 50 題`, byCat[k] || 0, 50);
      add(`cat100-${k}`, `${SHORT[k]}真人`, `${cats[k]}答對 100 題`, okCat[k] || 0, 100);
    }
    add('ok100', '小有所成', '累計答對 100 題', correct, 100);
    add('ok500', '博聞強記', '累計答對 500 題', correct, 500);
    add('ok1000', '學究天人', '累計答對 1000 題', correct, 1000);
    add('n2000', '書山有路', '累計作答 2000 次', answered, 2000);
    add('combo10', '心如止水', '連續答對 10 題', s.combo?.best || 0, 10);
    add('combo30', '一氣呵成', '連續答對 30 題', s.combo?.best || 0, 30);
    add('combo50', '勢如破竹', '連續答對 50 題', s.combo?.best || 0, 50);
    add('sign7', '晨鐘暮鼓', '連續簽到 7 天', s.sign?.best || s.sign?.streak || 0, 7);
    add('sign30', '寒暑不輟', '連續簽到 30 天', s.sign?.best || s.sign?.streak || 0, 30);
    add('dun1', '秘境行者', '通關任一秘境', totalClear, 1);
    add('dun10', '踏遍山河', '秘境通關 10 次', totalClear, 10);
    add('war6', '百戰不殆', '110–115 年古戰場全數通關', ['y110', 'y111', 'y112', 'y113', 'y114', 'y115'].filter((k) => clears[k]).length, 6);
    add('lv4', '元嬰老怪', '突破至元嬰境', s.level, 4);
    add('lv5', '化神大佬', '突破至化神境', s.level, 5);
    add('ret50', '坐忘', '閉關連續作答 50 題', s.retreat?.best || 0, 50);
    add('sect3', '真傳在身', '晉升真傳弟子', s.sect?.rank || 0, 3);
    return out;
  }
  let BANK = null;
  const useBank = (map) => { BANK = map; };
  function dayStats(s, date) {
    const st = { n: 0, ok: 0, hard: 0, cat: {}, year: {} };
    for (const e of Object.values(s.events || {})) {
      if (e.date !== date) continue;
      const q = BANK?.get(e.qid);
      st.n++;
      if (q) { st.cat[q.c] = (st.cat[q.c] || 0) + 1; if (q.y) st.year[q.y] = (st.year[q.y] || 0) + 1; }
      if (e.correct) { st.ok++; if (q?.d === 3) st.hard++; }
    }
    return st;
  }
  function sectTasks(s, date) {
    const sect = sectInfo(s);
    if (!sect) return [];
    const r = seeded(date + s.sect.id), pick = (a) => a[Math.floor(r() * a.length)], list = [];
    const cat = pick(sect.cats), cat2 = pick(sect.cats.filter((c) => c !== cat)), year = 110 + Math.floor(r() * 6);
    list.push({ id: 'c1', text: `${cats[cat]} 作答 6 題`, need: { cat, n: 6 }, contrib: 30 });
    list.push({ id: 'k1', text: '答對 10 題', need: { ok: 10 }, contrib: 30 });
    list.push({ id: 'c2', text: `${cats[cat2]} 作答 6 題`, need: { cat: cat2, n: 6 }, contrib: 30 });
    list.push({ id: 'y1', text: `${year} 年古戰場作答 8 題`, need: { year, n: 8 }, contrib: 40 });
    list.push({ id: 'h1', text: '答對 3 題難題', need: { hard: 3 }, contrib: 45 });
    return list.slice(0, RANKS[s.sect.rank || 0].tasks + (s.sect.post ? 1 : 0));
  }
  function progress(need, st) {
    if (need.cat) return [st.cat[need.cat] || 0, need.n];
    if (need.year) return [st.year[need.year] || 0, need.n];
    if (need.hard) return [st.hard, need.hard];
    if (need.ok) return [st.ok, need.ok];
    return [st.n, need.n];
  }
  const contribOf = (s, t) => Math.round(t.contrib * (1 + (POSTS[s.sect?.post]?.bonus || 0)));
  const signStreak = (s, date) => s.sign?.last === add(date, -1) ? (s.sign.streak || 0) + 1 : 1;

  const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const add = (d, n) => { let a = new Date(d + 'T12:00:00'); a.setDate(a.getDate() + n); return day(a); };
  const fresh = () => ({ version: 1, profile: { name: '無名劍客', root: '', look: '墨衣', pet: '無' }, records: {}, marks: {}, events: {}, level: 0, theme: 'light' });
  const due = (r, t = day()) => !!r?.due && r.due <= t;
  const total = r => (r?.right || 0) + (r?.wrong || 0);
  // boon：緊急任務等非答題來源的靈氣增減（不會跌破目前境界的門檻）
  const xp = s => Math.max(C.levels[s.level], Object.values(s.events).reduce((a, e) => a + e.delta, 0) + (s.boon || 0));
  // 靈氣上限：只擋新得的靈氣，已經超出的不收回；飛升不設限
  const xpCap = n => C.levels[n + 1] === undefined ? Infinity : Math.floor(C.levels[n + 1] * C.over);
  const xpRoom = s => Math.max(0, xpCap(s.level) - xp(s));
  // 答對過的不同題目數：同一題重複答對只算一次
  const rightCount = s => Object.values(s.records).filter(r => r.right > 0).length;
  // 晉升條件：[說明, 是否達到]
  const rankNeeds = (s, rank) => {
    const r = RANKS[rank], out = [[`貢獻 ${s.sect?.contrib || 0} / ${r.cost}`, (s.sect?.contrib || 0) >= r.cost]];
    if (r.level) out.push([`${C.names[r.level]}境`, s.level >= r.level]);
    if (r.right) { const n = rightCount(s); out.push([`答對 ${n} / ${r.right} 題`, n >= r.right]); }
    return out;
  };
  // 名字旁的身分：宗門＋職位或弟子位階；沒有宗門是散修
  const sectTitle = s => { const i = sectInfo(s); return i ? i.name + (POSTS[s.sect.post]?.name || RANKS[s.sect.rank || 0].name) : '散修'; };
  const bag = s => { const b = s.bag ||= {}; for (const k in items) b[k] ??= 0; return b; };
  const buffs = s => (s.buffs ||= { qi: 0, heart: 0 });
  const retreatLevel = n => Math.min(C.ret.max, Math.floor(n / C.ret.every));
  // 閉關中斷超過 keep 就從頭算
  const retreatCount = (s, now = Date.now()) => s.retreat && now - s.retreat.at < C.ret.keep ? s.retreat.n : 0;

  // opt：mul 額外倍率（秘境兇獸、大妖）、retreat 是否閉關中、fast 是否在 3 秒內作答、safe 答錯不扣靈氣（天劫）
  // 回傳 shield：這次答錯有護心丹擋下
  function answer(s, q, choice, now = new Date(), opt = {}) {
    let r = s.records[q.id] || { right: 0, wrong: 0, first: null, streak: 0 };
    let correct = choice === q.a, t = day(now), base = C.xp[q.d - 1] || 15, delta, firstRight = !r.right;
    let mul = opt.mul || 1, rl = 0, shield = false, capped = false;
    const room = xpRoom(s);
    if (opt.retreat) { rl = retreatLevel(retreatCount(s, +now)); mul *= 1 + rl * C.ret.add; }
    if (correct) {
      delta = !r.right ? base : r.lastCorrect && due(r, t) ? Math.floor(base / 2) : 1;
      if (delta !== 1 && q.c === s.profile.root) delta = Math.round(delta * C.root);
      if (delta !== 1 && room > 0 && buffs(s).qi > 0) { delta *= 2; s.buffs.qi--; }
      if (delta !== 1 && mul !== 1) delta = Math.round(delta * mul);
      delta = Math.min(delta, C.eventMax);
      if (opt.storm === true) delta += BOOST.storm;   // 引雷晶：不乘聚靈丹、靈根
      if (delta > room) { delta = room; capped = true; }
      if (!r.right || due(r, t) || !r.lastCorrect) { r.streak = r.lastCorrect ? Math.min((r.streak || 0) + 1, 4) : 0; r.due = add(t, C.intervals[r.streak]); }
      r.right++;
      s.wallet = (s.wallet || 0) + (firstRight ? C.stones.first : C.stones.again);
    } else {
      delta = opt.safe ? 0 : -Math.min(C.wrong, Math.max(0, xp(s) - C.levels[s.level]));
      if (buffs(s).heart > 0) { delta = 0; s.buffs.heart--; shield = true; }
      r.wrong++; r.streak = 0; r.due = t;
    }
    if (opt.job && Object.hasOwn(JOBS, opt.job)) work(s, opt.job, correct);
    const inv = s.invasion;
    if (opt.inv && inv && inv.id === opt.inv && inv.status === 'active' && +now <= inv.deadline && inv.qids.includes(q.id) && !inv.hit?.includes(q.id)) {
      inv.hit = [...(inv.hit || []), q.id];
      if (correct) inv.ok = [...(inv.ok || []), q.id];
    }
    if (opt.retreat) {
      let n = retreatCount(s, +now);
      if (correct || !opt.fast) n++;
      s.retreat = { n, at: +now, best: Math.max(s.retreat?.best || 0, n) };
    }
    if (Number.isInteger(choice) && choice >= 0 && choice <= 9) r.pick = choice;
    const cb = s.combo || { cur: 0, best: 0 };
    cb.cur = correct ? cb.cur + 1 : 0; cb.best = Math.max(cb.best, cb.cur); s.combo = cb;
    if (r.first === null) r.first = correct;
    r.lastCorrect = correct; r.last = now.toISOString(); s.records[q.id] = r;
    let id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    s.events[id] = { qid: q.id, date: t, delta, correct };
    return { correct, delta, rl, shield, capped };
  }

  // 題號：題目 ID 結尾的數字（b115A5 → 5）
  const qnum = q => +(/(\d+)$/.exec(q.id)?.[1] || 0);
  // 關鍵字：空格＝都要有，逗號或頓號＝任一即可。三個字母以內的英文縮寫要整個字相符（MG 不會找到 mg 劑量或 EMG）
  const kwText = new WeakMap();
  const plain = x => String(x || '').replace(/<[^>]*>/g, ' ').normalize('NFKC');
  function kwTest(kw, deep) {
    const groups = String(kw || '').normalize('NFKC').split(/[,、;|\n]+/).map(g => g.trim().split(/\s+/).filter(Boolean)).filter(g => g.length);
    if (!groups.length) return null;
    const word = w => {
      if (/^[a-z][a-z0-9]{0,2}$/i.test(w)) { const re = new RegExp('(?:^|[^A-Za-z0-9])' + w + '(?![A-Za-z])', /[a-z]/.test(w) ? 'i' : ''); return t => re.test(t.raw); }
      const low = w.toLowerCase(); return t => t.low.includes(low);
    };
    const tests = groups.map(g => g.map(word));
    return q => {
      let c = kwText.get(q);
      if (!c) kwText.set(q, c = {});
      const k = deep ? 'deep' : 'base';
      if (!c[k]) { const raw = plain([q.q, ...q.o, q.lb, ...deep ? [q.xh, q.e] : []].join(' \n ')); c[k] = { raw, low: raw.toLowerCase() }; }
      return tests.some(g => g.every(t => t(c[k])));
    };
  }
  const TOPIC = { max: 30, name: 16, kw: 80 };
  const validTopic = t => !!t && typeof t.id === 'string' && /^[a-z0-9-]{1,40}$/.test(t.id) && typeof t.name === 'string' && !!t.name.trim() && t.name.length <= TOPIC.name && typeof t.kw === 'string' && t.kw.length <= TOPIC.kw && !!kwTest(t.kw) && (t.deep === undefined || typeof t.deep === 'boolean');

  function filter(bank, s, f) {
    const mine = (s.topics || []).filter(t => f.my?.includes(t.id)).map(t => kwTest(t.kw, t.deep)).filter(Boolean), kw = kwTest(f.kw, f.deep);
    const from = f.y && f.t && +f.from || 0, to = f.y && f.t && +f.to || 0;   // 題號範圍只在選定年度與題型時有效
    return bank.filter(q => {
      let r = s.records[q.id], m = s.marks[q.id] || {};
      return (!f.tp?.length && !mine.length || f.tp?.some(t => q.tp?.includes(t)) || mine.some(t => t(q))) && (!kw || kw(q)) && (!from || qnum(q) >= from) && (!to || qnum(q) <= to) && (f.y || f.t ? q.k === 'board' : true) && f.sources.includes(q.k) && (!f.y || q.y === +f.y) && (!f.t || q.t === f.t) && (!f.cats.length || f.cats.includes(q.c)) && (!f.d || q.d === f.d)
        && ({ new: !total(r), due: due(r) && !!r?.lastCorrect, wrong: r?.lastCorrect === false, star: m.star, doubt: m.doubt, all: true }[f.range]);
    });
  }

  // 依境界的難度比例排序：沒做過的題在前，再來是答錯或到期的，最後是其他；
  // 每一層裡逐題先按 mix 比例抽難度，再從該難度隨機取一題
  function order(list, s, level = s.level, rand = Math.random) {
    const w = C.mix[Math.min(level, 8)], out = [];
    const tierOf = q => { const r = s.records[q.id]; return !total(r) ? 0 : r.lastCorrect === false || due(r) ? 1 : 2; };
    for (let t = 0; t < 3; t++) {
      const bins = [[], [], []];
      for (const q of list) if (tierOf(q) === t) bins[Math.min(Math.max((q.d || 2) - 1, 0), 2)].push(q);
      let left = bins.reduce((n, x) => n + x.length, 0);
      while (left--) {
        const ws = bins.map((x, i) => x.length ? Math.max(w[i], 1) : 0), sum = ws[0] + ws[1] + ws[2];
        let x = rand() * sum, i = 0;
        while (x >= ws[i] && i < 2) x -= ws[i++];
        if (!bins[i].length) i = ws.findIndex(v => v > 0);
        const bin = bins[i], j = Math.floor(rand() * bin.length);
        out.push(bin[j]); bin[j] = bin[bin.length - 1]; bin.pop();
      }
    }
    return out;
  }

  // 天劫題目：先放最多 2 題心魔（最近答錯），其餘不分科、難度比照要突破的境界
  function tribulation(bank, s, rand = Math.random) {
    const pool = bank.filter(q => q.k === 'board' || q.k === 'past');
    const demons = order(pool.filter(q => s.records[q.id]?.lastCorrect === false), s, s.level + 1, rand).slice(0, C.trib.demons);
    const ids = new Set(demons.map(q => q.id));
    return [...demons, ...order(pool.filter(q => !ids.has(q.id)), s, s.level + 1, rand).slice(0, 40)];
  }

  function dunPool(bank, d) {
    return bank.filter(q => d.y ? q.y === d.y : (!d.cats.length || d.cats.includes(q.c)) && (q.k === 'board' || q.k === 'past'));
  }
  function rollDoors(floor, rand = Math.random) {
    if (floor >= DUN.floors - 1) return ['boss'];
    const pick = a => a[Math.floor(rand() * a.length)];
    const d = ['beast', pick(['fierce', 'chest', 'fierce'])];
    if (floor > 0 && rand() < 0.6) d.push(pick(['spring', 'odd', 'odd']));
    return d.map(x => [rand(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }

  function merge(a, b) {
    let s = { ...a, records: { ...a.records }, marks: { ...a.marks }, events: { ...a.events, ...b.events }, level: Math.max(a.level, b.level) };
    for (let [id, r] of Object.entries(b.records)) { let old = s.records[id]; if (total(r) > total(old) || total(r) === total(old) && (r.last || '') > (old?.last || '')) s.records[id] = r; }
    for (let [id, m] of Object.entries(b.marks)) s.marks[id] = { ...s.marks[id], ...m };
    if (b.clears) { s.clears = { ...a.clears }; for (const [k, n] of Object.entries(b.clears)) s.clears[k] = Math.max(s.clears[k] || 0, n); }
    if (b.topics?.length) s.topics = [...(a.topics || []), ...b.topics.filter(t => !(a.topics || []).some(x => x.id === t.id || x.kw === t.kw && !x.deep === !t.deep))].slice(0, TOPIC.max);
    if (b.owned) s.owned = { ...a.owned, ...b.owned };
    if (b.jobs && !a.jobs) s.jobs = b.jobs;
    if (b.vouchers && !a.vouchers) s.vouchers = b.vouchers;
    if (b.retreat) s.retreat = { ...(a.retreat || { n: 0, at: 0 }), best: Math.max(a.retreat?.best || 0, b.retreat.best || 0) };
    return s;
  }

  // 以下是有副作用的道具、秘境操作；同一個 op 重播時結果相同
  const apply = {
    // 自訂主題：名稱＋關鍵字
    topicAdd(s, { topic }) {
      if (!validTopic(topic) || (s.topics || []).length >= TOPIC.max || (s.topics || []).some(x => x.id === topic.id)) return false;
      (s.topics ||= []).push({ id: topic.id, name: topic.name.trim(), kw: topic.kw.trim(), ...topic.deep ? { deep: true } : {} });
      return true;
    },
    topicDel(s, { tid }) { const n = s.topics?.length || 0; s.topics = (s.topics || []).filter(x => x.id !== tid); return s.topics.length < n; },
    buy(s, { item }) { const it = items[item]; if (!it || (s.wallet || 0) < it.price) return false; s.wallet -= it.price; bag(s)[item]++; return true; },
    use(s, { item }) {
      if (!Object.hasOwn(items, item) || !(bag(s)[item] > 0) || item === 'dew' || item === 'ember') return false;   // 甘霖露、赤焰丹要指定對象，用 water／stoke
      if (item === 'merit' && (!s.sect?.id || s.merit === s.sect.id)) return false;
      s.bag[item]--;
      if (item === 'qi') buffs(s).qi += 5;
      if (item === 'heart') buffs(s).heart += 1;
      if (item === 'merit') s.merit = s.sect.id;
      return true;
    },
    water(s, { slot }) {
      const p = Number.isInteger(slot) && jobs(s).plant.plots[slot];
      if (!p || p.dew || p.got >= p.need || !(bag(s).dew > 0)) return false;
      s.bag.dew--; p.dew = 1; p.got = Math.min(p.need, p.got + BOOST.dew);
      return true;
    },
    stoke(s) {
      const p = jobs(s).dan.pot;
      if (!p || p.ember || !(bag(s).ember > 0)) return false;
      s.bag.ember--; p.ember = 1;
      return true;
    },
    cast(s, { item }) {
      const j = jobs(s).forge, cost = Object.hasOwn(JOB.cast, item) && JOB.cast[item];
      if (!cost || j.pts < cost) return false;
      j.pts -= cost; bag(s)[item]++;
      return true;
    },
    loot(s, { item, stones = 0 }) { if (item && items[item]) bag(s)[item]++; if (Number.isFinite(stones) && stones > 0 && stones <= 500) s.wallet = (s.wallet || 0) + stones; return true; },
    // 洞府造型：key 形如 gear:whisk；價格隨操作帶著，重播時結果相同
    unlock(s, { key, price }) {
      if (!/^(robe|hair|gear|pet|aura):[a-z0-9_-]{1,24}$/.test(key || '') || !Number.isSafeInteger(price) || price < 0 || price > 5000) return false;
      if (s.owned?.[key] || (s.wallet || 0) < price) return false;
      s.wallet = (s.wallet || 0) - price; (s.owned ||= {})[key] = 1; return true;
    },
    join(s, { sect, date, custom }) {
      if (s.sect?.id || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return false;
      if (sect === 'custom') {
        if (!validCustom(custom)) return false;
        s.sect = { id: 'custom', joined: date, contrib: 0, rank: 0, post: '', custom: { name: custom.name.trim(), motto: custom.motto.trim(), cats: [...custom.cats] } };
        return true;
      }
      if (!SECTS[sect]) return false;
      s.sect = { id: sect, joined: date, contrib: 0, rank: 0, post: '' };
      return true;
    },
    invade(s, { id, at, qids }) {
      if (!/^[a-z0-9-]{6,40}$/.test(id || '') || !Number.isSafeInteger(at) || !Array.isArray(qids) || qids.length !== INVADE.need || (BANK && qids.some((x) => !BANK.has(x)))) return false;
      if (s.invasion?.status === 'active' || s.invasion?.id === id) return false;
      s.invasion = { id, at, deadline: at + INVADE.minutes * 60e3, qids: [...qids], hit: [], status: 'active' };
      return true;
    },
    repel(s, { id }) {
      const v = s.invasion;
      if (!v || v.id !== id || v.status !== 'active' || (v.hit?.length || 0) < INVADE.need) return false;
      // 答對一題得三分之一：全對才拿滿 150 靈氣、150 靈石、3 件道具；全錯也算擊退但沒有獎勵
      const r = seeded(id), keys = drops, k = Math.min(INVADE.need, v.ok?.length || 0);
      v.status = 'won'; v.loot = []; v.reward = invReward(k); v.reward.qi = Math.min(v.reward.qi, xpRoom(s));
      s.boon = (s.boon || 0) + v.reward.qi; s.wallet = (s.wallet || 0) + v.reward.stones;
      for (let i = 0; i < v.reward.items; i++) { const k = keys[Math.floor(r() * keys.length)]; bag(s)[k]++; v.loot.push(k); }
      return true;
    },
    // 渡劫一天一次（以開始渡劫的日期計，中途放棄也算）
    tribStart(s, { date }) {
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || s.tribDay === date) return false;
      s.tribDay = date;
      return true;
    },
    posted(s, { level }) {
      if (!Number.isInteger(level) || level < 2 || level > 8 || level > s.level) return false;
      const p = s.posted ||= [];
      if (p.includes(level)) return false;
      p.push(level);
      return true;
    },
    cheer(s, { id, at }) {
      if (typeof id !== 'string' || !/^news-[a-z0-9-]{1,40}$/.test(id) || !Number.isSafeInteger(at)) return false;
      const c = s.cheer ||= { gave: {}, got: {} };
      if (c.gave[id]) return false;
      const today = twDay(at), n = Object.values(c.gave).filter((t) => twDay(t) === today).length;
      c.gave[id] = at;
      if (n < CHEER.daily) s.wallet = (s.wallet || 0) + CHEER.give;
      return true;
    },
    cheered(s, { id, n }) {
      if (typeof id !== 'string' || !/^news-[a-z0-9-]{1,40}$/.test(id) || !Number.isInteger(n) || n < 0 || n > CHEER.max) return false;
      const c = s.cheer ||= { gave: {}, got: {} }, prev = c.got[id] || 0;
      if (n <= prev) return false;
      c.got[id] = n;
      s.wallet = (s.wallet || 0) + CHEER.got * (n - prev);
      return true;
    },
    shield(s, { at }) {
      if (!Number.isSafeInteger(at) || (s.wallet || 0) < SHIELD.price) return false;
      const live = s.shield && s.shield.until > at, until = (live ? s.shield.until : at) + SHIELD.days * 864e5;
      if (until - at > SHIELD.max * 864e5) return false;
      s.wallet -= SHIELD.price;
      s.shield = { from: live ? s.shield.from : at, until };
      return true;
    },
    expire(s, { id, now }) {
      const v = s.invasion;
      if (!v || v.id !== id || v.status !== 'active' || !Number.isSafeInteger(now) || now <= v.deadline) return false;
      v.status = 'lost';
      const room = Math.max(0, xp(s) - C.levels[s.level]);
      s.boon = (s.boon || 0) - Math.min(INVADE.penalty, room);
      return true;
    },
    title(s, { id }) {
      if (id && !achievements(s).some((a) => a.id === id && a.done)) return false;
      s.profile = { ...s.profile, title: id || '' };
      return true;
    },
    sign(s, { date }) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || s.sign?.last === date || dayStats(s, date).n < 1) return false;
      const streak = signStreak(s, date), stipend = s.sect?.id ? RANKS[s.sect.rank || 0].stipend : 0;
      s.sign = { last: date, streak, total: (s.sign?.total || 0) + 1, best: Math.max(s.sign?.best || 0, streak) };
      s.wallet = (s.wallet || 0) + SIGN.stones + stipend;
      if (streak % 7 === 0) bag(s)[SIGN.week]++;
      return true;
    },
    claim(s, { kind, id, date }) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return false;
      const key = `${date}:${kind}:${id}`, st = dayStats(s, date);
      const done = s.done ||= {};
      if (done[key]) return false;
      const t = kind === 'daily' ? DAILY.find((x) => x.id === id) : kind === 'sect' ? sectTasks(s, date).find((x) => x.id === id) : null;
      if (!t) return false;
      const [have, need] = progress(t.need, st);
      if (have < need) return false;
      done[key] = 1;
      if (kind === 'daily') { if (t.reward.stones) s.wallet = (s.wallet || 0) + t.reward.stones; if (t.reward.item) bag(s)[t.reward.item]++; }
      else { s.sect.contrib += contribOf(s, t); if (s.merit && s.merit === s.sect.id) { s.sect.contrib += BOOST.merit; delete s.merit; } }
      // 只留最近 14 天的領取紀錄
      const keep = add(date, -14);
      for (const k of Object.keys(done)) if (k.slice(0, 10) < keep) delete done[k];
      return true;
    },
    promote(s, { rank }) {
      const r = RANKS[rank];
      if (!s.sect?.id || !r || rank !== (s.sect.rank || 0) + 1 || rankNeeds(s, rank).some(([, ok]) => !ok)) return false;
      s.sect.contrib -= r.cost; s.sect.rank = rank; return true;
    },
    post(s, { post }) {
      if (!s.sect?.id) return false;
      if (post === '') { s.sect.post = ''; return true; }
      const p = POSTS[post];
      if (!p || s.level < p.level || (s.sect.rank || 0) < p.rank) return false;
      s.sect.post = post; return true;
    },
    // ── 職業 ──
    plant(s, { slot, name, icon, need }) {
      const j = jobs(s).plant;
      if (!Number.isInteger(slot) || slot < 0 || slot >= plotsOpen(s) || j.plots[slot] || !okName(name) || !okIcon(icon) || !JOB.grow.includes(need)) return false;
      j.plots[slot] = { name: name.trim(), icon, need, got: 0 };
      return true;
    },
    uproot(s, { slot }) { const j = jobs(s).plant; if (!Number.isInteger(slot) || !j.plots[slot]) return false; j.plots[slot] = null; return true; },
    // key：兌換券、丹爐的編號（不用 id，op 本身的 id 另有用途）
    harvest(s, { slot, key, at }) {
      const j = jobs(s).plant, p = Number.isInteger(slot) && j.plots[slot];
      if (!p || p.got < p.need || !/^[a-z0-9-]{6,40}$/.test(key || '') || !Number.isSafeInteger(at)) return false;
      if (!voucher(s, { id: key, name: p.name, icon: p.icon, from: 'plant', at })) return false;
      j.plots[slot] = null;
      return true;
    },
    brew(s, { rec, name, icon, need, key }) {
      const j = jobs(s).dan, id = key;
      if (j.pot || !/^[a-z0-9-]{6,40}$/.test(id || '')) return false;
      if (Object.hasOwn(JOB.pills, rec)) j.pot = { id, rec, need: JOB.pills[rec], ok: 0, bad: 0 };
      else if (rec === 'custom' && okName(name) && okIcon(icon) && JOB.grow.includes(need)) j.pot = { id, rec, name: name.trim(), icon, need, ok: 0, bad: 0 };
      else return false;
      return true;
    },
    quench(s) { const j = jobs(s).dan; if (!j.pot) return false; j.pot = null; return true; },
    // 開爐：以爐號為種子擲成丹率，重播結果相同
    pour(s, { key: id, at }) {
      const j = jobs(s).dan, p = j.pot;
      if (!p || p.id !== id || p.ok < p.need || !Number.isSafeInteger(at)) return false;
      const rate = danRate(s), ok = seeded(id)() * 100 < rate;
      if (ok && p.rec === 'custom') voucher(s, { id, name: p.name, icon: p.icon, from: 'dan', at });
      else if (ok) bag(s)[p.rec]++;
      else s.wallet = (s.wallet || 0) + JOB.fail;
      j.last = { id, ok, rate, name: p.rec === 'custom' ? p.name : items[p.rec].name };
      j.pot = null;
      return true;
    },
    draw(s, { item }) {
      const j = jobs(s).fu, cost = Object.hasOwn(JOB.fu, item) && JOB.fu[item];
      if (!cost || j.pts < cost) return false;
      j.pts -= cost; bag(s)[item]++;
      return true;
    },
    smith(s, { relic }) {
      const j = jobs(s).forge, r = Object.hasOwn(JOB.relics, relic) && JOB.relics[relic];
      if (!r || j.pts < r.cost) return false;
      j.pts -= r.cost; j.relics[relic] = (j.relics[relic] || 0) + 1;
      return true;
    },
    sell(s, { relic }) {
      const j = jobs(s).forge;
      if (!Object.hasOwn(JOB.relics, relic) || !(j.relics[relic] > 0)) return false;
      j.relics[relic]--; s.wallet = (s.wallet || 0) + relicPrice(s, relic);
      return true;
    },
    // 兌換券是現實中的犒賞：兌現後留紀錄，不能交易
    redeem(s, { key: id, at }) {
      const v = s.vouchers?.find((x) => x.id === id);
      if (!v || v.used || !Number.isSafeInteger(at) || at <= 0) return false;
      v.used = at;
      return true;
    },
    clear(s, { id }) { if (!duns.some(d => d.id === id)) return false; (s.clears ||= {})[id] = (s.clears[id] || 0) + 1; return true; },
  };

  return { ASK_LOCK, kwTest, TOPIC, validTopic, dunFork, xpCap, xpRoom, rightCount, rankNeeds, sectTitle, BOOST, JOBS, JOB, jobs, jobLv, plotsOpen, danRate, relicPrice, drops, qnum, stage, CHEER, INVADE, invReward, SHIELD, shielded, invasionPick, sectInfo, validCustom, achievements, SECTS, RANKS, POSTS, DAILY, SIGN, useBank, dayStats, sectTasks, progress, contribOf, signStreak, C, cats, items, duns, DUN, day, add, fresh, due, total, xp, bag, buffs, retreatLevel, retreatCount, answer, filter, order, tribulation, dunPool, rollDoors, merge, apply };
})();
if (typeof module !== 'undefined') module.exports = Core;
