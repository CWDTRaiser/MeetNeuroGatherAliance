// 把 110–114 年詳解（bank/xh_年度.json）依題號併進 bank/board.json。
// 用法：node scripts/merge-explain.mjs          併入並寫回（原檔先備份成 bank/board.backup.json）
//       node scripts/merge-explain.mjs --check  只檢查，不寫檔
// 詳解檔每筆只有 id、lb（一句話答案）、xh（詳解 HTML），沒有題目。重跑結果相同。
import fs from 'node:fs';
const root = new URL('../bank/', import.meta.url), years = [110, 111, 112, 113, 114];
const TAGS = new Set(['p', 'strong', 'em', 'ul', 'ol', 'li', 'br', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'div']);

export function merge(board, packs) {
  const by = new Map(board.map((q) => [q.id, q])), seen = new Set(), errors = [];
  for (const x of packs) {
    const q = by.get(x.id);
    if (!q) { errors.push(`題庫沒有 ${x.id}`); continue; }
    if (seen.has(x.id)) errors.push(`${x.id} 重複`);
    seen.add(x.id);
    if (typeof x.lb !== 'string' || !x.lb.trim() || typeof x.xh !== 'string' || !x.xh.trim()) errors.push(`${x.id} 缺 lb 或 xh`);
    if (Object.keys(x).some((k) => !['id', 'lb', 'xh'].includes(k))) errors.push(`${x.id} 有多餘欄位`);
    for (const m of (x.xh || '').matchAll(/<\/?([a-z0-9]+)/gi)) if (!TAGS.has(m[1].toLowerCase())) errors.push(`${x.id} 不支援的標籤 ${m[1]}`);
    for (const m of (x.xh || '').matchAll(/href="([^"]*)"/g)) if (!m[1].startsWith('https://')) errors.push(`${x.id} 連結不是 https`);
  }
  for (const q of board) if (years.includes(q.y) && !seen.has(q.id)) errors.push(`${q.id} 沒有詳解`);
  if (errors.length) throw new Error(errors.slice(0, 20).join('\n') + (errors.length > 20 ? `\n…共 ${errors.length} 個問題` : ''));
  const add = new Map(packs.map((x) => [x.id, x]));
  // 只加 lb 與 xh；題目、選項、答案原封不動
  return board.map((q) => add.has(q.id) ? { ...q, lb: add.get(q.id).lb, xh: add.get(q.id).xh } : q);
}

if (process.argv[1] && import.meta.url === new URL(`file://${fs.realpathSync(process.argv[1])}`).href) {
  const read = (f) => JSON.parse(fs.readFileSync(new URL(f, root), 'utf8'));
  const board = read('board.json'), out = merge(board, years.flatMap((y) => read(`xh_${y}.json`)));
  const n = out.filter((q) => q.xh).length;
  if (process.argv.includes('--check')) console.log(`檢查通過：${n} 題有詳解（未寫檔）`);
  else {
    const backup = new URL('board.backup.json', root);
    if (!fs.existsSync(backup)) fs.copyFileSync(new URL('board.json', root), backup);
    fs.writeFileSync(new URL('board.json', root), JSON.stringify(out));
    console.log(`已併入 ${n} 題詳解`);
  }
}
