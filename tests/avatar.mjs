import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read = file => fs.readFileSync('public/'+file);
const manifest = JSON.parse(read('avatar/manifest.json'));
const code = read('app.js').toString();
const state = {profile:{},level:8,owned:{}};
const context = vm.createContext({s:state,m:manifest,E:String});
vm.runInContext(code.slice(code.indexOf('let WARDROBE'),code.indexOf('function wardrobe()'))+'\nWARDROBE=m;',context);
assert.equal(context.avatarSet().id,'cute-f');
let count=0;
for (const set of manifest.sets) {
  const {gender,style,dir}=set;
  state.profile={gender,style};
  assert.equal(context.avatarSet().id,set.id);
  for(const key of ['robe','hair','gear','pet']){
    for(const {id} of manifest[key]){
      state.owned[key+':'+id]=true;
      state.profile[key==='robe'?'look':key]=id;
      assert.ok(context.avatar().includes('/'+dir+'/'+key+'_'+id+'.png'));
    }
  }
  for(const file of fs.readdirSync('public/'+dir).filter(x=>x.endsWith('.png'))){
    const png=read(dir+'/'+file);
    assert.equal(png.readUInt32BE(16),768);
    assert.equal(png.readUInt32BE(20),1024);
    assert.ok(png.length<300000 && (png.includes('tRNS') || [4,6].includes(png[25])));
    count++;
  }
  assert.ok(read(dir+'/body.png').length);
}
state.profile={look:'朱衣',pet:'墨鶴'};
assert.equal(context.outfit().robe,'red');
assert.equal(context.outfit().pet,'crane');
console.log(count,'avatar layers checked');
const required = ['body.png'];
for (const key of ['robe','hair','gear','pet']) {
  for (const {id} of manifest[key]) required.push(key+'_'+id+'.png');
}
for (const {dir} of manifest.sets) {
  assert.deepEqual(fs.readdirSync('public/'+dir).filter(x=>x.endsWith('.png')).sort(), required.slice().sort());
}
assert.equal(count, required.length * manifest.sets.length);
for (const id of ['dew','ember','merit','compass','stormgem']) {
  const png = read('ink/'+id+'.png');
  assert.equal(png.readUInt32BE(16),256);
  assert.equal(png.readUInt32BE(20),256);
  assert.equal(png[25],6);
}
state.profile={gender:'m',style:'classic',look:'白衣',pet:'墨鶴'};
assert.equal(context.avatarSet().id,'cute-m');
assert.match(context.avatar(),/cute-m\/robe_white.png/);
assert.match(context.avatar(),/cute-m\/pet_crane.png/);
state.profile.gender='f';
assert.equal(context.avatarSet().id,'cute-f');
const news=JSON.parse(read('news.json'));
for(let level=2;level<=8;level++){
  assert.ok(news[level].includes('{name}') && news[level].includes('{pronoun}'));
}
