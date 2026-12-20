import fs from 'node:fs';
import assert from 'node:assert/strict';
const root='dist/client/';
for(const f of ['core.js','shell.js','app.js','song.woff','ink.css','items.png','summit.png','base.css'])assert.ok(fs.existsSync(root+f));
assert.equal(fs.readdirSync(root+'plates').length,189);
for(const f of fs.readdirSync(root,{recursive:true})){
 if(fs.statSync(root+f).isDirectory())continue;
 assert.ok(!/(^|\/)(check\.html|phones\.html|board\.json|extra\.json|.*\.jpg)$/.test(f));
 if(/\.(html|css|js|json|map)$/.test(f))assert.ok(!fs.readFileSync(root+f,'utf8').includes('b110A1'));
}
assert.ok(fs.readFileSync('app/page.tsx','utf8').includes('await getChatGPTUser'));
console.log('Client package checked. No preview fixtures, plaintext questions, or original JPEGs.');
assert.ok(fs.readFileSync('app/page.tsx','utf8').includes('if (!user)'));
assert.ok(fs.readFileSync('app/api/[resource]/route.ts','utf8').includes('await getChatGPTUser'));
for (const f of fs.readdirSync('dist/server',{recursive:true}).filter(n=>n.endsWith('.js'))) {
 const source=fs.readFileSync('dist/server/'+f,'utf8');
 assert.ok(!source.includes('/signin-with-chatgpt?return_to='));
}
