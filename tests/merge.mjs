// 合併版新增規則：閉關倍率、難度分配、護心丹、天劫不扣靈氣、道具、舊存檔相容、重播一致
import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
const Core=vm.runInNewContext(read('public/core.js')+';Core',{crypto});
const bank=[...JSON.parse(read('bank/board.json')),...JSON.parse(read('bank/extra.json')),...JSON.parse(read('bank/y115.json'))];
const by=d=>bank.filter(q=>q.d===d&&q.c!=='x');
const t0=new Date(2026,11,1,12);
const at=m=>new Date(+t0+m*60e3);

// 舊存檔（沒有任何新欄位）照常運作
const old=Core.fresh();
assert.equal(Core.answer(old,by(2)[0],by(2)[0].a,t0).delta,15);
assert.equal(old.wallet,Core.C.stones.first);

// 閉關：每 5 題 +10%，最多 +50%；超過 15 分鐘中斷；3 秒內答錯不計
{
 const s=Core.fresh(), qs=by(2); s.level=8;   // 飛升無靈氣上限，只測倍率
 for(let i=0;i<10;i++)Core.answer(s,qs[i],qs[i].a,at(i),{retreat:true});
 assert.equal(s.retreat.n,10);
 assert.equal(Core.answer(s,qs[10],qs[10].a,at(10),{retreat:true}).delta,Math.round(15*1.2));
 Core.answer(s,qs[11],-1,at(11),{retreat:true,fast:true});
 assert.equal(s.retreat.n,11);
 Core.answer(s,qs[12],-1,at(12),{retreat:true});
 assert.equal(s.retreat.n,12);
 Core.answer(s,qs[13],qs[13].a,at(40),{retreat:true});
 assert.equal(s.retreat.n,1);
 assert.equal(s.retreat.best,12);
 for(let i=0;i<60;i++)Core.answer(s,qs[20+i],qs[20+i].a,at(41+i),{retreat:true});
 assert.equal(Core.retreatLevel(s.retreat.n),Core.C.ret.max);
}
// 天劫 safe：答錯不扣靈氣；護心丹擋一次並回報 shield
{
 const s=Core.fresh(), q=by(1)[0];
 for(const x of by(3).slice(0,8))Core.answer(s,x,x.a,t0);
 assert.equal(Core.answer(s,q,-1,t0,{safe:true}).delta,0);
 assert.ok(Core.apply.loot(s,{item:'heart'})&&Core.apply.use(s,{item:'heart'}));
 const r=Core.answer(s,by(1)[1],-1,t0);
 assert.equal(r.delta,0); assert.equal(r.shield,true);
 assert.equal(Core.answer(s,by(1)[2],-1,t0).delta,-5);
}
// 聚靈丹：5 次答對加倍；靈石不足不能買
{
 const s=Core.fresh(); s.level=8;   // 飛升無靈氣上限，只測倍率
 assert.equal(Core.apply.buy(s,{item:'qi'}),false);
 s.wallet=80; assert.ok(Core.apply.buy(s,{item:'qi'})); assert.equal(s.wallet,0);
 Core.apply.use(s,{item:'qi'});
 const qs=by(1);
 for(let i=0;i<5;i++)assert.equal(Core.answer(s,qs[i],qs[i].a,t0).delta,20);
 assert.equal(Core.answer(s,qs[5],qs[5].a,t0).delta,10);
}
// 依境界分配難度：煉體以易題為主，渡劫以上中難題為主
{
 const s=Core.fresh(); let seed=7; const rand=()=>(seed=seed*16807%2147483647)/2147483647;
 const share=lv=>{const c=[0,0,0];Core.order(bank,s,lv,rand).slice(0,400).forEach(q=>c[q.d-1]++);return c.map(n=>n/400)};
 const low=share(0), high=share(6);
 assert.ok(low[0]>0.7 && low[2]<0.05, 'lv0 '+low);
 assert.ok(high[2]>0.35 && high[0]<0.15, 'lv6 '+high);
 assert.equal(new Set(Core.order(bank,s,3,rand).map(q=>q.id)).size,bank.length);
}
// 秘境：題池與門
{
 for(const d of Core.duns)assert.ok(Core.dunPool(bank,d).length>=40,d.id);
 assert.equal(JSON.stringify(Core.rollDoors(7)),'["boss"]');
 assert.ok(Core.rollDoors(0).includes('beast'));
}
// 重播一致：同一串操作從同一個起點重播兩次，結果相同
{
 const ops=[['loot',{stones:200}],['buy',{item:'heart'}],['use',{item:'heart'}],['clear',{id:'blood'}],['clear',{id:'nope'}]];
 const run=()=>{const s=Core.fresh();for(const [t,o] of ops)Core.apply[t](s,o);let i=0;for(const q of by(2).slice(0,12))Core.answer(s,q,i++%3?q.a:-1,at(i),{retreat:true,mul:1.5});return s};
 const a=run(),b=run();
 const strip=s=>JSON.stringify({...s,events:Object.values(s.events)});
 assert.equal(strip(a),strip(b));
 assert.equal(JSON.stringify(a.clears),'{"blood":1}');
 assert.ok(Object.values(a.events).every(e=>e.delta>=-Core.C.wrong&&e.delta<=Core.C.eventMax));
 const m=Core.merge(Core.fresh(),a);
 assert.equal(Core.xp(m),Core.xp(a)); assert.equal(JSON.stringify(m.clears),'{"blood":1}');
}
// 洞府造型：靈石購買、不可重複、格式檢查
{
 const s=Core.fresh(); s.wallet=100;
 assert.equal(Core.apply.unlock(s,{key:'gear:whisk',price:80}),true);
 assert.equal(s.wallet,20);
 assert.equal(Core.apply.unlock(s,{key:'gear:whisk',price:0}),false);
 assert.equal(Core.apply.unlock(s,{key:'pet:fox',price:160}),false);
 assert.equal(Core.apply.unlock(s,{key:'bad key',price:0}),false);
 assert.equal(JSON.stringify(Core.merge(Core.fresh(),s).owned),'{"gear:whisk":1}');
}
// 心魔：記下最近選的選項
{
 const s=Core.fresh(), q=bank.find(x=>x.a!==1);
 Core.answer(s,q,1,new Date(2026,11,1,12));
 assert.equal(s.records[q.id].pick,1);
 Core.answer(s,q,q.a,new Date(2026,11,2,12));
 assert.equal(s.records[q.id].pick,q.a);
}
// 110–114 年詳解：每題都有，題目與答案沒被動到，只用畫面支援的標籤
{
 const merged=bank.filter(q=>q.k==='board'&&q.y>=110&&q.y<=114);
 assert.equal(merged.length,1225);
 for(const q of merged){
  assert.ok(q.lb&&q.lb.length<=30,q.id+' lb'); assert.ok(q.xh&&q.xh.length>40,q.id+' xh');
  assert.ok(!/<(script|img|iframe|style)|\son\w+=/i.test(q.xh),q.id);
  for(const m of q.xh.matchAll(/href="([^"]*)"/g))assert.ok(m[1].startsWith('https://'),q.id);
 }
 if(fs.existsSync('bank/board.backup.json')){
  const before=new Map(JSON.parse(read('bank/board.backup.json')).map(q=>[q.id,q]));
  for(const q of merged){const o=before.get(q.id);for(const k of ['q','o','a','c','d','f','y','t'])assert.deepEqual(q[k],o[k],q.id+' '+k);}
 }
}
// 內功心法：格式與題號
{
 const x=JSON.parse(read('public/xinfa.json')), ids=new Set(bank.map(q=>q.id));
 assert.ok(x.length>0);
 const all=new Set(x.flatMap(m=>m.qids||[]));
 for(const q of bank)if(q.k==='board')assert.ok(all.has(q.id),q.id+' 沒有任何一篇心法');
 assert.equal(new Set(x.map(m=>m.id)).size,x.length);
 for(const m of x){ assert.ok(m.id&&m.title&&m.html); for(const id of m.qids||[]) assert.ok(ids.has(id),id); }
}
// 每日簽到、每日任務、宗門
{
 Core.useBank(new Map(bank.map(q=>[q.id,q])));
 const s=Core.fresh(), d='2026-12-23', t=new Date(2026,11,23,12);
 assert.equal(Core.apply.sign(s,{date:d}),false);            // 沒作答不能簽到
 const qs=bank.filter(q=>q.d===3).slice(0,12);
 for(const q of qs) Core.answer(s,q,q.a,t);
 assert.equal(Core.apply.sign(s,{date:d}),true);
 assert.equal(Core.apply.sign(s,{date:d}),false);            // 一天一次
 assert.equal(s.sign.streak,1);
 assert.equal(Core.apply.claim(s,{kind:'daily',id:'n10',date:d}),true);
 assert.equal(Core.apply.claim(s,{kind:'daily',id:'n10',date:d}),false);
 assert.equal(Core.apply.claim(s,{kind:'daily',id:'hard2',date:d}),true);
 assert.equal(s.bag.heart,1);
 assert.equal(Core.apply.claim(s,{kind:'sect',id:'k1',date:d}),false); // 未入宗門
 assert.equal(Core.apply.join(s,{sect:'xuanji',date:d}),true);
 assert.equal(Core.apply.join(s,{sect:'baicao',date:d}),false);
 const tasks=Core.sectTasks(s,d); assert.equal(tasks.length,2);
 assert.equal(JSON.stringify(Core.sectTasks(s,d)),JSON.stringify(tasks)); // 同一天任務固定
 assert.equal(Core.apply.claim(s,{kind:'sect',id:'k1',date:d}),true);
 assert.equal(s.sect.contrib,30);
 assert.equal(Core.apply.promote(s,{rank:1}),false);
 s.sect.contrib=250; s.level=1; assert.equal(Core.apply.promote(s,{rank:1}),false); // 貢獻夠、境界不足
 s.level=2; assert.equal(Core.apply.promote(s,{rank:1}),true); assert.equal(s.sect.contrib,50);
 assert.equal(Core.apply.post(s,{post:'deacon'}),false);     // 境界不足
 s.level=3; assert.equal(Core.apply.post(s,{post:'deacon'}),true);
 assert.equal(Core.sectTasks(s,d).length,4);
 // 連續簽到 7 天得聚靈丹
 const z=Core.fresh(); let day=new Date(2026,11,1,12);
 for(let i=0;i<7;i++){ const ds=Core.day(day); Core.answer(z,qs[i],qs[i].a,day); assert.ok(Core.apply.sign(z,{date:ds})); day=new Date(+day+864e5); }
 assert.equal(z.sign.streak,7); assert.equal(z.bag.qi,1);
}
// 自創宗門、成就與稱號
{
 Core.useBank(new Map(bank.map(q=>[q.id,q])));
 const s=Core.fresh(), d='2026-12-27';
 assert.equal(Core.apply.join(s,{sect:'custom',date:d,custom:{name:'神',motto:'',cats:['move','epi']}}),false); // 名稱太短
 assert.equal(Core.apply.join(s,{sect:'custom',date:d,custom:{name:'神峰派',motto:'',cats:['move']}}),false);  // 科別太少
 assert.equal(Core.apply.join(s,{sect:'custom',date:d,custom:{name:'神峰派',motto:'問道不輟',cats:['move','epi']}}),true);
 assert.equal(Core.sectInfo(s).name,'神峰派');
 const t=Core.sectTasks(s,d).filter(x=>x.need.cat); assert.ok(t.length && t.every(x=>['move','epi'].includes(x.need.cat)));
 const qs=bank.filter(q=>q.c==='move').slice(0,50), now=new Date(2026,11,27,12);
 assert.equal(Core.apply.title(s,{id:'combo10'}),false);
 for(const q of qs) Core.answer(s,q,q.a,now);
 const ach=Object.fromEntries(Core.achievements(s).map(x=>[x.id,x]));
 assert.ok(ach['cat50-move'].done && ach.combo30.done && !ach.ok100.done);
 assert.equal(s.combo.best,50);
 assert.equal(Core.apply.title(s,{id:'cat50-move'}),true); assert.equal(s.profile.title,'cat50-move');
 Core.answer(s,qs[0],-1,now); assert.equal(s.combo.cur,0); assert.equal(s.combo.best,50);
}
// 異獸入侵：時限內答 3 題（對錯皆可）擊退、逾時扣靈氣但不跌境界、重播一致
{
 Core.useBank(new Map(bank.map(q=>[q.id,q])));
 const s=Core.fresh(), at=Date.UTC(2026,11,27,4), qs=bank.slice(0,3), id='inv-test1'; s.level=1; s.boon=80;   // 煉體上限只有 96，賞賜會被截
 assert.equal(Core.apply.invade(s,{id,at,qids:qs.slice(0,2).map(q=>q.id)}),false);
 assert.equal(Core.apply.invade(s,{id,at,qids:qs.map(q=>q.id)}),true);
 assert.equal(Core.apply.invade(s,{id:'inv-test2',at,qids:qs.map(q=>q.id)}),false); // 已有入侵
 assert.equal(Core.apply.repel(s,{id}),false);
 Core.answer(s,qs[0],qs[0].a,new Date(at+6e4),{inv:id});
 Core.answer(s,qs[1],-1,new Date(at+12e4),{inv:id});   // 答錯也算應戰
 Core.answer(s,qs[1],qs[1].a,new Date(at+13e4),{inv:id}); // 同題不重算
 assert.equal(s.invasion.hit.length,2);
 Core.answer(s,qs[2],qs[2].a,new Date(at+18e4),{inv:id});
 const xp0=Core.xp(s), w0=s.wallet||0;
 assert.equal(Core.apply.repel(s,{id}),true); assert.equal(s.invasion.status,'won');
 // 答對 2 題（第二題先答錯，同題重答不算）→ 三分之二賞賜
 assert.equal(JSON.stringify(s.invasion.ok),JSON.stringify([qs[0].id,qs[2].id]));
 assert.equal(Core.xp(s)-xp0,100); assert.equal(s.wallet-w0,100);
 assert.equal(Object.values(s.bag).reduce((a,b)=>a+b,0),2);
 assert.equal(JSON.stringify(Core.invReward(3)),'{"qi":150,"stones":150,"items":3}'); assert.equal(JSON.stringify(Core.invReward(0)),'{"qi":0,"stones":0,"items":0}');
 // 宗門大陣：100 靈石 +3 天，可續，最多 9 天
 const g=Core.fresh(); g.wallet=450; const t0=at;
 assert.equal(Core.apply.shield(g,{at:t0}),true); assert.equal(g.shield.until-t0,3*864e5); assert.equal(g.wallet,350);
 assert.ok(Core.shielded(g,t0+864e5)); assert.ok(!Core.shielded(g,t0+4*864e5));
 assert.equal(Core.apply.shield(g,{at:t0+864e5}),true); assert.equal(g.shield.until-t0,6*864e5); assert.equal(g.shield.from,t0);
 assert.equal(Core.apply.shield(g,{at:t0+864e5}),true); assert.equal(Core.apply.shield(g,{at:t0+864e5}),false); // 超過 9 天
 assert.equal(g.wallet,150);
 const h=Core.fresh(); h.wallet=50; assert.equal(Core.apply.shield(h,{at:t0}),false);
 assert.equal(Core.apply.repel(s,{id}),false);
 // 逾時
 const t=Core.fresh(); Core.apply.invade(t,{id:'inv-late',at,qids:qs.map(q=>q.id)});
 Core.answer(t,qs[0],qs[0].a,new Date(at+31*6e4),{inv:'inv-late'}); assert.equal(t.invasion.hit.length,0);
 assert.equal(Core.apply.expire(t,{id:'inv-late',now:at+10e4}),false);
 assert.equal(Core.apply.expire(t,{id:'inv-late',now:at+31*6e4}),true);
 assert.equal(t.invasion.status,'lost'); assert.ok(Core.xp(t)>=Core.C.levels[t.level]);
 const u=Core.fresh(); u.level=0; u.boon=500; Core.apply.invade(u,{id:'inv-pen',at,qids:qs.map(q=>q.id)}); Core.apply.expire(u,{id:'inv-pen',now:at+31*6e4});
 assert.equal(u.boon,500-Core.INVADE.penalty);
}
// 渡劫一天一次
{ const t=Core.fresh(); assert.equal(Core.apply.tribStart(t,{date:'2026-12-28'}),true); assert.equal(Core.apply.tribStart(t,{date:'2026-12-28'}),false); assert.equal(Core.apply.tribStart(t,{date:'2026-12-29'}),true); assert.equal(Core.apply.tribStart(t,{date:'bad'}),false); }
// 題號範圍：選年度＋題型才生效
{ const B=[...Array(20)].map((_,i)=>({id:'b115A'+(i+1),k:'board',y:115,t:'A',c:'epi',d:1})).concat([{id:'b114A7',k:'board',y:114,t:'A',c:'epi',d:1}]);
  const t=Core.fresh(), F={cats:[],sources:['board'],y:'115',t:'A',range:'all',from:5,to:18};
  assert.equal(Core.filter(B,t,F).length,14); assert.equal(Core.qnum({id:'b112AII25'}),25);
  assert.equal(Core.filter(B,t,{...F,y:''}).length,21); assert.equal(Core.filter(B,t,{...F,from:'',to:3}).length,3); }
// 指定主題（多選＝任一符合）
{ const B=[{id:'b1A1',k:'board',y:110,t:'A',c:'nm',d:1,tp:['mg']},{id:'b1A2',k:'board',y:110,t:'A',c:'epi',d:1,tp:['lgs','eeg']},{id:'b1A3',k:'board',y:110,t:'A',c:'epi',d:1}];
  const t=Core.fresh(), F={cats:[],sources:['board'],y:'',t:'',range:'all'};
  assert.equal(Core.filter(B,t,{...F,tp:['mg']}).length,1); assert.equal(Core.filter(B,t,{...F,tp:['mg','eeg']}).length,2); assert.equal(Core.filter(B,t,{...F,tp:[]}).length,3); assert.equal(Core.filter(B,t,F).length,3); }
console.log('Merge rules passed: retreat, tribulation safety, items, difficulty mix, dungeons, replay, wardrobe, demons, manuals, sect & daily, custom sect, achievements, invasion, daily tribulation, number range, topics');
// 靈氣上限：新得的最多到圓滿門檻 1.2 倍，已超出的不收回；飛升不限
{
 const now=new Date(2027,0,1,12), q=bank.find(x=>x.d===3);
 assert.equal(Core.xpCap(1),360); assert.equal(Core.xpCap(8),Infinity);
 for(let n=0;n<7;n++) assert.ok(Core.xpCap(n)<Core.C.levels[n+2]); // 剛突破不會又圓滿
 const s=Core.fresh(); s.level=1; s.boon=350; s.buffs={qi:2,heart:0};
 const r=Core.answer(s,q,q.a,now); assert.equal(r.delta,10); assert.equal(r.capped,true); assert.equal(Core.xp(s),360); assert.equal(s.buffs.qi,1);
 const w=s.wallet, q2=bank.find(x=>x.d===3&&x.id!==q.id), r2=Core.answer(s,q2,q2.a,now,{storm:true});
 assert.equal(r2.delta,0); assert.equal(Core.xp(s),360); assert.equal(s.buffs.qi,1); assert.ok(s.wallet>w); assert.equal(Core.rightCount(s),2);
 assert.equal(Core.answer(s,q2,-1,now).delta,-Core.C.wrong); assert.equal(Core.xp(s),355);
 const o=Core.fresh(); o.level=1; o.boon=900; const r3=Core.answer(o,q,q.a,now); assert.equal(r3.delta,0); assert.equal(Core.xp(o),900); // 不收回
 const t=Core.fresh(); t.level=8; t.boon=99999; assert.ok(Core.answer(t,q,q.a,now).delta>0);
 const v=Core.fresh(), at=+now, qs=bank.slice(0,3); v.level=1; v.boon=340; Core.useBank(new Map(bank.map(x=>[x.id,x])));
 Core.apply.invade(v,{id:'inv-cap1',at,qids:qs.map(x=>x.id)}); for(const x of qs) Core.answer(v,x,x.a,new Date(at+6e4),{inv:'inv-cap1'});
 const before=Core.xp(v); assert.equal(Core.apply.repel(v,{id:'inv-cap1'}),true); assert.equal(v.invasion.reward.qi,360-before); assert.equal(Core.xp(v),360);
}
// 宗門身分與晉升：核心 50 題、真傳 100 題，同題只算一次，貢獻也要夠
{
 const s=Core.fresh(), now=new Date(2027,0,1,12); assert.equal(Core.sectTitle(s),'散修');
 Core.apply.join(s,{sect:'xuanji',date:'2027-01-01'}); assert.equal(Core.sectTitle(s),'玄機閣外門弟子');
 s.level=2; s.sect.contrib=5000; Core.apply.promote(s,{rank:1}); assert.equal(Core.sectTitle(s),'玄機閣內門弟子');
 for(const q of bank.slice(0,49)) Core.answer(s,q,q.a,now); Core.answer(s,bank[0],bank[0].a,now);
 assert.equal(Core.rightCount(s),49); assert.equal(Core.apply.promote(s,{rank:2}),false);
 Core.answer(s,bank[49],bank[49].a,now); const c=s.sect.contrib; s.sect.contrib=599; assert.equal(Core.apply.promote(s,{rank:2}),false);
 s.sect.contrib=c; assert.equal(Core.apply.promote(s,{rank:2}),true); assert.equal(s.sect.contrib,c-600);
 assert.equal(Core.apply.promote(s,{rank:3}),false); for(const q of bank.slice(50,100)) Core.answer(s,q,q.a,now);
 assert.equal(Core.apply.promote(s,{rank:3}),true); assert.equal(Core.sectTitle(s),'玄機閣真傳弟子');
 s.level=3; Core.apply.post(s,{post:'deacon'}); assert.equal(Core.sectTitle(s),'玄機閣執事');
}
console.log('XP cap, sect titles and promotion rules passed');
// 探幽盤：只能在秘境作答前、有別的門時退回，每場一次
{
 const run=(x={},m={})=>({mode:'dun',items:[by(2)[0]],i:0,result:null,meta:{hp:4,doors:['chest','fierce','beast'],cur:'fierce',...m},...x});
 assert.equal(Core.dunFork(run()),1);
 for(const r of [run({result:{}}),run({back:0}),run({mode:'trib'}),run({i:1}),run({},{compass:1}),run({},{hp:0}),run({},{doors:['boss'],cur:'boss'}),null])assert.equal(Core.dunFork(r),-1);
 console.log('Compass fork rules passed');
}
// 關鍵字與自訂主題
{
 const Q=(id,q,x={})=>({id,q,o:['a','b'],k:'board',c:'nm',d:2,...x});
 const L=[Q('1','Anti-MuSK MG patient'),Q('2','give 60 mg daily, EMG normal'),Q('3','Myasthenia gravis crisis'),Q('4','SCA3 gait',{xh:'<strong>myasthenia</strong> 鑑別'}),Q('5','x',{lb:'重症肌無力的治療'})];
 const hit=(kw,deep)=>L.filter(Core.kwTest(kw,deep)).map(q=>q.id).join('');
 assert.equal(hit('MG'),'1'); assert.equal(hit('SCA'),'4'); assert.equal(hit('myasthenia'),'3'); assert.equal(hit('myasthenia',true),'34');
 assert.equal(hit('MG、myasthenia，肌無力'),'135'); assert.equal(hit('gravis crisis'),'3'); assert.equal(hit('gravis MuSK'),''); assert.equal(hit('strong',true),''); assert.equal(hit('a+('),'');
 assert.equal(Core.kwTest(' ， '),null);
 const s=Core.fresh(), f={cats:[],sources:['board'],y:'',t:'',range:'all'}, topic={id:'t1',name:'肌無力',kw:'MG、myasthenia'};
 assert.ok(Core.apply.topicAdd(s,{topic})); assert.equal(Core.apply.topicAdd(s,{topic}),false); assert.equal(Core.apply.topicAdd(s,{topic:{id:'t2',name:'',kw:'x'}}),false);
 assert.equal(Core.filter(L,s,{...f,my:['t1']}).length,2); assert.equal(Core.filter(L,s,{...f,my:['gone']}).length,5); assert.equal(Core.filter(L,s,{...f,my:['t1'],kw:'crisis'}).length,1);
 assert.equal(Core.merge(Core.fresh(),s).topics.length,1); assert.equal(Core.merge(s,s).topics.length,1);
 assert.ok(Core.apply.topicDel(s,{tid:'t1'})); assert.equal(s.topics.length,0);
 console.log('Keyword and saved topic rules passed');
}
