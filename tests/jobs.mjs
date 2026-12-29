// 職業：靈植、煉丹、符籙、鑄器、兌換券；舊存檔相容、重播一致、拒絕不合法操作
import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
const Core=vm.runInNewContext(read('public/core.js')+';Core',{crypto});
const bank=JSON.parse(read('bank/board.json')).filter(q=>q.c!=='x');
const t0=new Date(2026,11,30,12);
let n=0;
const right=(s,job,k=1)=>{for(let i=0;i<k;i++){const q=bank[n++%bank.length];Core.answer(s,q,q.a,t0,{job});}};
const wrong=(s,job,k=1)=>{for(let i=0;i<k;i++){const q=bank[n++%bank.length];Core.answer(s,q,(q.a+1)%q.o.length,t0,{job});}};
const A=Core.apply;

// 舊存檔：沒有 jobs／ward 也能用；行囊補上避劫符欄位
{ const s=Core.fresh(); s.bag={eye:1,shift:0,heart:0,qi:0}; assert.equal(Core.bag(s).ward,0); assert.equal(Core.jobs(s).plant.plots.length,3); }

// 靈植：Lv.1 兩格，答對澆灌所有生長中的靈植；收成成兌換券；兌現
{ const s=Core.fresh();
  assert.equal(Core.plotsOpen(s),2);
  assert.ok(A.plant(s,{slot:0,name:'千年草莓大福',icon:2,need:20}));
  assert.ok(A.plant(s,{slot:1,name:'珍奶',icon:4,need:50}));
  assert.equal(A.plant(s,{slot:2,name:'x',icon:1,need:20}),false,'第三格未開');
  assert.equal(A.plant(s,{slot:0,name:'x',icon:1,need:20}),false,'已有作物');
  for(const bad of [{slot:0,name:'',icon:1,need:20},{slot:0,name:'一二三四五六七八九十一二三',icon:1,need:20},{slot:0,name:'a',icon:13,need:20},{slot:0,name:'a',icon:1,need:21},{slot:'0',name:'a',icon:1,need:20}]){ const t=Core.fresh(); assert.equal(A.plant(t,bad),false,JSON.stringify(bad)); }
  wrong(s,'plant',5); assert.equal(s.jobs.plant.plots[0].got,0,'答錯不澆灌');
  right(s,'plant',19); assert.equal(A.harvest(s,{slot:0,key:'k-000001',at:1}),false,'未成熟');
  right(s,'plant',1); assert.equal(s.jobs.plant.plots[1].got,20);
  right(s,'fu',3); assert.equal(s.jobs.plant.plots[1].got,20,'別的工坊不澆灌');
  assert.ok(A.harvest(s,{slot:0,key:'k-000001',at:1}));
  assert.equal(s.jobs.plant.plots[0],null); assert.equal(s.vouchers[0].name,'千年草莓大福');
  assert.equal(Core.plotsOpen(s),2); right(s,'plant',10); assert.equal(Core.plotsOpen(s),3,'Lv.2 開第三格');
  assert.equal(A.redeem(s,{key:'nope',at:2}),false); assert.ok(A.redeem(s,{key:'k-000001',at:2})); assert.equal(A.redeem(s,{key:'k-000001',at:3}),false,'不能重複兌現');
  assert.ok(A.uproot(s,{slot:1})); assert.equal(A.uproot(s,{slot:1}),false);
}

// 煉丹：成丹率＝這爐答對率；以爐號為種子，重播結果相同；成丹進行囊、自訂丹得兌換券、炸爐得安慰靈石
{ const s=Core.fresh();
  assert.ok(A.brew(s,{rec:'heart',key:'pot-0001'})); assert.equal(A.brew(s,{rec:'qi',key:'pot-0002'}),false,'一次一爐');
  right(s,'dan',30); wrong(s,'dan',10);
  assert.equal(Core.danRate(s),80,'答對率 75%＋Lv.2 加成 5%'); assert.equal(A.pour(s,{key:'pot-0001',at:1}),false,'火候未足');
  right(s,'dan',10); wrong(s,'dan',3); const p=s.jobs.dan.pot; assert.equal(p.ok,40); assert.equal(p.bad,10,'火候足後不再計');
  const r=Core.danRate(s), clone=structuredClone(s), w0=s.wallet, h0=Core.bag(s).heart;
  assert.ok(A.pour(s,{key:'pot-0001',at:1})); assert.ok(A.pour(clone,{key:'pot-0001',at:1}));
  assert.deepEqual(JSON.stringify(s.jobs.dan.last),JSON.stringify(clone.jobs.dan.last),'重播一致');
  if(s.jobs.dan.last.ok) assert.equal(Core.bag(s).heart,h0+1); else assert.equal(s.wallet,w0+Core.JOB.fail);
  assert.equal(s.jobs.dan.last.rate,r); assert.equal(s.jobs.dan.pot,null);
  // 全對必成；自訂丹成兌換券
  assert.ok(A.brew(s,{rec:'custom',name:'披薩丹',icon:7,need:20,key:'pot-0003'})); right(s,'dan',20); assert.equal(Core.danRate(s),100);
  assert.ok(A.pour(s,{key:'pot-0003',at:5})); assert.ok(s.jobs.dan.last.ok); assert.equal(s.vouchers.at(-1).name,'披薩丹');
  for(const bad of [{rec:'toString',key:'pot-0009'},{rec:'custom',name:'',icon:1,need:20,key:'pot-0009'},{rec:'heart',key:'X'}]) assert.equal(A.brew(Core.fresh(),bad),false,JSON.stringify(bad));
  assert.ok(A.brew(s,{rec:'qi',key:'pot-0004'})); assert.ok(A.quench(s)); assert.equal(A.quench(s),false);
}

// 符籙與鑄器
{ const s=Core.fresh();
  right(s,'fu',60); assert.equal(s.jobs.fu.pts,60);
  assert.ok(A.draw(s,{item:'ward'})); assert.equal(Core.bag(s).ward,1); assert.equal(A.draw(s,{item:'shift'}),false);
  assert.equal(A.draw(s,{item:'toString'}),false); assert.equal(A.draw(s,{item:'heart'}),false,'丹藥不能畫');
  assert.ok(A.use(s,{item:'ward'})); assert.equal(Core.bag(s).ward,0);
  right(s,'forge',30); assert.ok(A.smith(s,{relic:'jade'})); assert.equal(A.smith(s,{relic:'jade'}),false);
  const w=s.wallet; assert.ok(A.sell(s,{relic:'jade'})); assert.equal(s.wallet,w+Core.relicPrice(s,'jade')); assert.equal(A.sell(s,{relic:'jade'}),false);
  assert.equal(A.smith(s,{relic:'constructor'}),false);
  assert.equal(s.jobs.forge.xp,30);
}

// 避劫符不在坊市、掉落之中；未知職業不影響作答
{ assert.ok(!Core.drops.includes('ward')); assert.ok(Core.drops.includes('eye'));
  const s=Core.fresh(), q=bank[0]; Core.answer(s,q,q.a,t0,{job:'constructor'}); assert.equal(s.jobs,undefined); }

// 兌換券上限：只淘汰已兌現的
{ const s=Core.fresh();
  for(let i=0;i<Core.JOB.vouchers+5;i++){ s.jobs=undefined; Core.jobs(s).plant.plots[0]={name:'a',icon:1,need:20,got:20}; assert.ok(A.harvest(s,{slot:0,key:'v-'+String(i).padStart(6,'0'),at:i})); if(i<3) assert.ok(A.redeem(s,{key:'v-'+String(i).padStart(6,'0'),at:i+1})); }
  assert.ok(s.vouchers.length<=Core.JOB.vouchers+2); assert.ok(s.vouchers.filter(v=>!v.used).length===Core.JOB.vouchers+2);
}
console.log('Jobs: plots, harvest/redeem, furnace rate and seeded pour, talismans, relics, ward, voucher cap, invalid ops passed');
