import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync('public/app.js','utf8');
const state={ready:true,page:'home',session:null,UI:{},newsState:{items:[{created:1}]},uiSave(){},bubbleRender(){},toast(){},newsSync:async()=>{},go:p=>state.page=p};
vm.runInNewContext(src.slice(src.indexOf('const bubbleOn'),src.indexOf('function bubbleEls'))+src.slice(src.indexOf('function bubbleDrag'),src.indexOf('function newsPanel'))+src.slice(src.indexOf('async function newsFocus'),src.indexOf('async function newsReply')), state);
assert.equal(state.bubbleHidden(),false);state.UI.bubble=false;assert.equal(state.bubbleHidden(),true);delete state.UI.bubble;   // 預設開啟，可關閉
const events={};
state.bubbleDrag({style:{},addEventListener:(k,f)=>events[k]=f,setPointerCapture(){}},{classList:{toggle(){},contains:()=>true,remove(){}},getBoundingClientRect:()=>({})});
events.pointerdown({clientX:0,clientY:0});
events.pointermove({clientX:20,clientY:200});
events.pointerup({});
assert.equal(state.bubbleHidden(),true);
assert.equal(state.newsUnread(),1);
state.newsState.items.push({created:2});
assert.equal(state.bubbleHidden(),false);
state.page='quiz';
for(const session of [{mode:'ret'},{mode:'dun',meta:{id:'y115'}}]){
 state.session=session;
 assert.equal(state.bubbleHidden(),true);
}
await state.newsFocus(null,false);
assert.equal(state.page,'chuan');
assert.equal(state.bubbleHidden(),true);
console.log('Bubble dismissal, unread state, reappearance and notification destination passed');
