// 檢查新的 bank/y115.json：和 git 裡的舊檔相比，只有 lb 與 xh 可以不同。
// 用法（在專案根目錄，提交之前）：node scripts/check-y115.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const now = JSON.parse(fs.readFileSync('bank/y115.json', 'utf8'));
const old = JSON.parse(execFileSync('git', ['show', 'HEAD:bank/y115.json'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
assert.equal(now.length, 145); assert.equal(old.length, 145);
let lb = 0, xh = 0;
now.forEach((q, i) => {
  const o = old[i];
  assert.deepEqual(Object.keys(q), Object.keys(o), q.id + ' 欄位不同');
  for (const k of Object.keys(q)) if (k !== 'lb' && k !== 'xh') assert.deepEqual(q[k], o[k], q.id + ' ' + k + ' 被改到');
  assert.ok(q.lb && q.lb.length <= 30, q.id + ' lb'); assert.ok(q.xh.length > 40, q.id + ' xh');
  const tags = [...q.xh.matchAll(/<\/?([a-z]+)/g)].map((m) => m[1]);
  assert.ok(tags.every((t) => ['p', 'strong', 'a'].includes(t)), q.id + ' 出現其他標籤');
  for (const m of q.xh.matchAll(/href="([^"]*)"/g)) assert.ok(m[1].startsWith('https://'), q.id + ' 連結');
  lb += q.lb !== o.lb; xh += q.xh !== o.xh;
});
console.log(`y115 檢查通過：145 題，lb 改 ${lb} 題，xh 改 ${xh} 題，其他欄位都沒有變。`);
