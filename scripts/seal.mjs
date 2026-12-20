import fs from 'node:fs';
import {randomBytes,createCipheriv} from 'node:crypto';
import assert from 'node:assert/strict';
const key = randomBytes(32);
const source=process.argv[2];
for(let n=0;n<189;n++) {
 const bytes=fs.readFileSync(source+'/'+n+'.jpg');
 const iv=randomBytes(12);
 const c=createCipheriv("aes-256-gcm",key,iv);
 c.setAAD(Buffer.from('p/'+n+'.jpg'));
 const sealed=Buffer.concat([iv,c.update(bytes),c.final(),c.getAuthTag()]);
 fs.writeFileSync('public/plates/'+n+'.bin',sealed);
 const d=(await import('node:crypto')).createDecipheriv("aes-256-gcm",key,sealed.subarray(0,12));
 d.setAAD(Buffer.from('p/'+n+'.jpg'));
 d.setAuthTag(sealed.subarray(-16));
 assert.deepEqual(Buffer.concat([d.update(sealed.subarray(12,-16)),d.final()]),bytes);
}
process.stdout.write(key.toString('base64'));
