import fs from 'node:fs';
import assert from 'node:assert/strict';
const root='dist/client/';
// 每題取題幹前 40 字與詳解前 40 字，任何一段出現在前端就算外洩
const secret=['board','extra','y115'].flatMap(n=>JSON.parse(fs.readFileSync('bank/'+n+'.json','utf8'))).flatMap(q=>[q.q.slice(0,40),(q.xh||'').replace(/<[^>]+>/g,'').slice(0,40)]).filter(x=>x.length>=20).flatMap(x=>[x,JSON.stringify(x).slice(1,-1)]);
for(const f of ['core.js','shell.js','app.js','song.woff','ink.css','items.png','summit.png','base.css'])assert.ok(fs.existsSync(root+f));
assert.equal(fs.readdirSync(root+'plates').length,189);
for(const f of fs.readdirSync(root,{recursive:true})){
 if(fs.statSync(root+f).isDirectory())continue;
 assert.ok(!/(^|\/)(check\.html|phones\.html|board\.json|extra\.json|.*\.jpg)$/.test(f));
 if(/\.(html|css|js|json|map)$/.test(f)){const s=fs.readFileSync(root+f,'utf8');
  if(f!=='xinfa.json')assert.ok(!s.includes('b110A1'),f); // 心法只放題號，其他前端檔連題號都不該有
  for(const x of secret)assert.ok(!s.includes(x),f+' 含有題目原文');
 }
}
assert.ok(fs.readFileSync('app/page.tsx','utf8').includes('await getChatGPTUser'));
console.log('Client package checked. No preview fixtures, plaintext questions, or original JPEGs.');
assert.ok(fs.readFileSync('app/page.tsx','utf8').includes('if (!user)'));
assert.ok(fs.readFileSync('app/api/[resource]/route.ts','utf8').includes('await getChatGPTUser'));
const page = fs.readFileSync('app/page.tsx', 'utf8');
assert.match(page, /href=\{'\/signin-with-chatgpt\?return_to=' \+ encodeURIComponent\(back\)\} target="_top"/);
const pattern = page.match(/const back = typeof help === 'string' && (\/[^\n]+\/)\.test\(help\) \? '\/\?help=' \+ help : '\/';/);
assert.ok(pattern, '登入返回網址須先驗證求助代碼');
const valid = new RegExp(pattern[1].slice(1,-1));
for (const help of [undefined, 'news-test', 'news-123-abc', 'news-', 'news-'+'x'.repeat(41), '//example.com', 'news-x&next=https://example.com']) {
  const back = typeof help === 'string' && valid.test(help) ? '/?help=' + help : '/';
  assert.equal(encodeURIComponent(back), ['news-test','news-123-abc'].includes(help) ? '%2F%3Fhelp%3D'+help : '%2F');
}
