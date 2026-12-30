"use strict";
const root = document.querySelector("#app");
const key = "huidaoshuzhuo-v1";
const categories = Object.keys(decks);
const triggers = {video:"正想刷视频", wrong:"刚被题目卡住"};
const causes = ["完全没思路","看了答案才发现漏了条件","看到正确率，有点泄气"];
const nextActions = ["行测 · 在原题圈出一个条件","申论 · 回材料划出一句依据","论文 · 改好眼前的一句话"];
const defaultNext = "行测 · 在原题圈出一个条件";
let memoryOnly = false;
let model = {cards:{}, events:[], active:null, lastNext:defaultNext};
try {
  const previous = JSON.parse(localStorage.getItem(key));
  if(previous && Array.isArray(previous.events) && previous.cards) model = {...model,...previous};
} catch { memoryOnly = true; }
function save(){
  if(window.studyAccount){window.studyAccount.save();return;}
  try { localStorage.setItem(key,JSON.stringify(model)); }
  catch { memoryOnly=true; }
  document.querySelector("#storage").textContent = memoryOnly ? "当前仅在本次打开期间保存" : "记录保存在当前浏览器";
}
const safe = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today = (offset=0) => {const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const active = () => model.active;
function importedCards(events=model.events){
  const cards=new Map();
  for(const e of events)if(e.type==="import-cards"&&Array.isArray(e.pack)){
    for(const c of e.pack)if(c&&/^net\/[\w.-]+$/.test(c.id)&&Array.isArray(c.fields)&&c.fields.length===6&&c.fields.every(s=>typeof s==="string"))cards.set(c.id,c);
  }
  return cards;
}
const cardBy = id => {const [kind,i]=id.split("/");return kind==="net"?importedCards().get(id)?.fields:decks[kind]?.items[Number(i)];};
const catOf = id => id.split("/")[0];
const deckTitle = id => catOf(id)==="net"?"联网新卡":decks[catOf(id)].title;
const enabledDue = () => Object.keys(model.cards).filter(id=>cardBy(id)&&model.cards[id].due<=today());
const shuffled = arr => {const a=[...arr];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
function selectCards(kind,count,dueOnly=false){
  const pool = kind==="net"?[...importedCards().keys()]:kind ? decks[kind].items.map((_,i)=>kind+"/"+i) : enabledDue();
  const due=shuffled(pool.filter(id=>model.cards[id]?.due<=today())).sort((a,b)=>model.cards[a].due.localeCompare(model.cards[b].due));
  const fresh=shuffled(pool.filter(id=>!model.cards[id]));
  const later=shuffled(pool.filter(id=>model.cards[id]?.due>today())).sort((a,b)=>model.cards[a].due.localeCompare(model.cards[b].due));
  return (dueOnly?due:[...due,...fresh,...later]).slice(0,count);
}
function event(type,label){model.events.push({id:crypto.randomUUID(),type,label,date:today(),when:Date.now()});}
function go(route){if(location.hash==="#"+route) render();else location.hash=route;}
function begin(flow){model.active={flow,step:"setup",cause:"",next:model.lastNext||defaultNext,kind:"words",queue:[],index:0};save();go("session");}
function changeStep(step){active().step=step;save();render();}
function beginCards(queue){
  if(!queue.length)return;
  Object.assign(active(),{queue,index:0,order:shuffled([2,3,4]),picked:null});
  active().step="quiz";save();go("session");
}
function choose(id){
  const a=active();if(a.step!=="quiz"||a.picked!==null)return;
  const cardId=a.queue[a.index], correct=id===2, old=model.cards[cardId];
  const level=correct?Math.min((old?.level||0)+1,4):0;
  model.cards[cardId]={due:today([1,1,3,7,14][level]),level,updated:Date.now()};
  a.picked=id;event("card",deckTitle(cardId)+" · "+cardBy(cardId)[0]);save();render();
}
function advanceCard(){
  const a=active();if(a.picked===null)return;
  if(a.index+1<a.queue.length){a.index++;a.order=shuffled([2,3,4]);a.picked=null;save();render();}
  else changeStep(a.flow==="library"?"roundDone":"return");
}
function finishReturn(){
  const a=active();if(a?.step!=="return")return;
  event("return",a.next);a.step="done";save();render();
}
function button(action,label,klass="primary",val=""){return '<button type="button" class="'+klass+'" data-do="'+action+'" data-val="'+safe(val)+'">'+safe(label)+'</button>';}
function deckGrid(){return '<div class="deck-grid">'+categories.map(k=>'<button class="deck '+k+'" data-do="study" data-val="'+k+'"><span class="glyph" aria-hidden="true">'+decks[k].mark+'</span><span><strong>'+decks[k].title+'</strong><span class="small">'+decks[k].hint+'</span></span></button>').join("")+'</div>';}
function daily(){const e=model.events.filter(x=>x.date===today());return '今日回到原任务 <b>'+e.filter(x=>x.type==="return").length+'</b> 次 · 学习 <b>'+e.filter(x=>x.type==="card").length+'</b> 张次';}
function home(){
  const date=new Intl.DateTimeFormat("zh-CN",{month:"long",day:"numeric",weekday:"long"}).format(new Date());
  return '<section class="hero"><div><span class="kicker">'+date+' · 我的自习室</span><h1>回到书桌</h1><p>刚才卡在哪里？从这里接着学。</p></div><div class="drawing" aria-hidden="true"><div class="sheet"></div><div class="tape"></div><div class="tick">✓</div></div></section>'+
    (active()&&!["done","roundDone"].includes(active().step)?'<div class="note">上次的练习还在。 '+button("resume","接着上次的练习","secondary")+'</div>':'')+
    '<div class="section-head"><h2>我现在想……</h2></div><div class="entry-grid"><button class="entry" data-do="begin" data-val="video"><span class="glyph" aria-hidden="true">▷</span><span><strong>先别刷视频</strong><span class="small">用一张学习卡，接回手头的事</span></span></button><button class="entry wrong" data-do="begin" data-val="wrong"><span class="glyph" aria-hidden="true">✎</span><span><strong>做错题了，缓一下</strong><span class="small">给那道题写一条能照着改的批注</span></span></button></div>'+
    '<div class="section-head"><h2>短练习</h2><span class="meta">每组最多 3 张</span></div>'+deckGrid()+'<div class="streak"><span>'+daily()+'</span><a class="textlink" href="#history">查看足迹</a></div>';
}
function library(){
  const due=enabledDue().length;
  return '<div class="intro"><span class="kicker">学习卡</span><h1>选一组，练三张</h1><p>先试着回忆，再选答案。每一组都有终点。</p></div>'+deckGrid()+(window.notebook?window.notebook.shelf():"")+
    '<div class="note review-line"><h3>到期复习 · '+due+' 张</h3><p>'+(due?'以前练过的卡片已经到期。':'目前没有到期卡。答过的卡片最早明天回来。')+'</p>'+(due?button("due","复习到期卡"):'')+'</div>';
}
function history(){
  const items=model.events.slice().reverse();
  return '<div class="intro"><span class="kicker">足迹</span><h1>我做过的事</h1><p>'+daily()+'</p></div>'+
    '<a class="textlink" href="#ideas">打开灵感本</a>'+(items.length?items.map(e=>'<div class="record"><span class="meta">'+safe(e.date.slice(5))+'<br>'+new Date(e.when).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})+'</span><div><b>'+({card:"练过一张卡",edit:"留下一条批注",return:"已回到原任务",idea:"收下一条灵感","import-cards":"收下联网新卡"}[e.type]||"学习记录")+'</b><br>'+safe(e.label)+'</div></div>').join(""):'<p class="empty">完成一张卡、写下批注，或回到原题后，具体做过的事会留在这里。</p>');
}
function options(values,current,action){return '<div class="choice-list">'+values.map(([id,label])=>'<button type="button" class="choice" aria-pressed="'+(id===current)+'" data-do="'+action+'" data-val="'+safe(id)+'">'+safe(label)+'</button>').join("")+'</div>';}
function setup(a){
  const wrong=a.flow==="wrong";
  return '<h1>'+(wrong?'刚才哪一下最难受？':'先定好待会儿回哪里')+'</h1><p>'+(wrong?'挑最接近的一项，下一步只处理这一道题。':'选一个离开网页就能做的动作。接下来只给你一张卡。')+'</p>'+
    (wrong?options(causes.map(x=>[x,x]),a.cause,"cause"):'')+ 
    '<label class="label" for="next">待会儿要做的第一步</label><input id="next" type="text" maxlength="100" value="'+safe(a.next)+'" placeholder="例如：给第 8 题圈出时间范围">'+
    '<div class="actions">'+nextActions.map((x,i)=>button("preset",["行测圈条件","申论找依据","论文改一句"][i],"secondary",x)).join("")+'</div>'+
    (wrong?'':'<p class="label">这一张练什么？</p>'+options(categories.map(k=>[k,decks[k].title]),a.kind,"kind"))+
    '<div class="actions">'+button("start",wrong?"给这题留条批注":"做一张学习卡")+(wrong?'':button("direct","现在就回原任务","secondary"))+'</div><p role="alert" id="error"></p>';
}
const examples = {
  "完全没思路":["我还不知道题目要我求什么。先圈出问句里的对象。","把题干读到问号，写下它要你求的量或概括的对象。"],
  "看了答案才发现漏了条件":["我漏看了“上年同期”。下次列式前先圈年份。","对照解析，只找自己和解析第一次走岔的位置。"],
  "看到正确率，有点泄气":["看到分数我有点慌。这一轮我只检查第 3 题的单位。","先把统计页放到一边，从这一组里挑一道差一点会的题。"]
};
function editor(a){
  const [ex,instruction]=examples[a.cause]||examples[causes[0]];
  return '<h1>像改论文一样，给这题留句话</h1><p>'+instruction+'</p><div class="note warm"><b>批注示例</b><p>'+ex+'</p></div><label class="label" for="memo">我的批注</label><textarea id="memo" maxlength="240" placeholder="我卡在……，下一笔先……">'+safe(a.memo||"")+'</textarea><div class="actions">'+button("commit","记下批注，回到原题")+'</div><p role="alert" id="error"></p>';
}
function quiz(a){
  const id=a.queue[a.index], card=cardBy(id)?.map(safe), answered=a.picked!==null;
  if(!card)return '<p>这张卡尚未同步到本机。</p>'+button("home","回书桌");
  const item=catOf(id)==="net"?importedCards().get(id):null;
  const sample=item?.example||(catOf(id)==="writing"?cardBy(id)[6]:"");
  const example=sample&&answered?'<section class="answer-example"><span class="kicker">'+safe(item?.usage||"申论表达")+' · 原创答题例句</span><p>'+safe(sample)+'</p></section>':'';
  return '<span class="kicker">'+deckTitle(id)+' · 第 '+(a.index+1)+' / '+a.queue.length+' 张</span><div class="progress-track"><div class="progress-fill" style="width:'+Math.round(100*(a.index+Number(answered))/a.queue.length)+'%"></div></div><h1 class="big-word '+(catOf(id)==="words"?"english":"")+'">'+card[0]+'</h1><p class="question-text">'+card[1]+'</p>'+(item&&answered?window.notebook.sourceLine(item):"")+
    (!answered?'<div class="choice-list">'+a.order.map(i=>button("answer",cardBy(id)[i],"choice",i)).join("")+'</div>':
    '<div class="note '+(a.picked===2?"":"warm")+'" role="status"><b>'+(a.picked===2?'答对了 · '+card[2]:'这一处记住就好 · '+card[2])+'</b>'+(a.picked===2?'':'<p>你选了“'+card[a.picked]+'”。</p>')+'<p>'+card[5]+'</p></div>'+example+'<span class="small">已记下这张卡 · '+safe(model.cards[id].due)+' 再复习</span><div class="actions">'+button("advance",a.index+1<a.queue.length?"下一张":a.flow==="library"?"收好这一组":"收起卡片，回到原任务")+'</div>');
}
function handoff(a){
  return '<h1>现在回到手头的事</h1>'+(a.memo?'<div class="note"><b>批注已保存</b><p>'+safe(a.memo)+'</p></div>':'')+'<p>切回题本或论文，做完下面这个动作，再回来点一下。</p><div class="note"><b>我的下一步</b><div class="scratch">'+safe(a.next)+'</div></div><div class="actions">'+button("finish","我已经做了这一步")+
    button("smaller","还是太难，换个更小的动作","secondary")+'</div>';
}
function session(){
  const a=active();if(!a)return home();
  const names=a.flow==="wrong"?["认出卡点","写条批注","回到原题"]:["选好去处","练一张卡","回到原任务"];
  const n={setup:0,edit:1,quiz:1,return:2,done:2}[a.step];
  let page="";
  if(a.step==="setup") page=setup(a);
  if(a.step==="edit") page=editor(a);
  if(a.step==="quiz") page=quiz(a);
  if(a.step==="return") page=handoff(a);
  if(a.step==="done") page='<span class="kicker">已记入足迹</span><h1>你接上了刚才的学习</h1><div class="note"><b>刚刚完成</b><p>'+safe(a.next)+'</p></div><p>这次到这里。可以合上网页，顺着这一步继续。</p><div class="actions">'+button("home","收好，回书桌","secondary")+'</div>';
  if(a.step==="roundDone")page='<span class="kicker">本组完成</span><h1>这 '+a.queue.length+' 张练完了</h1><div class="note">'+a.queue.map(id=>'<p><b>'+safe(cardBy(id)?.[0])+'</b> · '+safe(cardBy(id)?.[2])+'</p>').join("")+'</div><p>这一组已经保存。现在可以接回手上的任务。</p><label class="label" for="next">接下来做什么？</label><input id="next" type="text" maxlength="100" value="'+safe(a.next)+'"><div class="actions">'+button("direct","去做这一步")+button("home","结束练习","secondary")+'</div><p role="alert" id="error"></p>';
  return '<a class="back" href="#desk">返回书桌</a>'+(a.flow==="library"?'':'<div class="steps">'+names.map((x,i)=>'<span class="'+(i<=n?"on":"")+'">'+(i+1)+' · '+x+'</span>').join("")+'</div>')+'<section class="panel">'+page+'</section>';
}
function render(){
  const route=location.hash.slice(1)||"desk";
  root.innerHTML=route==="ideas"&&window.notebook?window.notebook.ideas():route==="account"&&window.studyAccount?window.studyAccount.page():route==="cards"?library():route==="history"?history():route==="session"?session():home();
  const section=route==="session"&&active()?.flow==="library"?"cards":route==="session"?"desk":route;
  for(const a of document.querySelectorAll("nav a")){if(a.hash==="#"+section)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");}
}
function validation(msg,id){document.querySelector("#error").textContent=msg;if(id)document.querySelector(id)?.focus();}
root.addEventListener("input",e=>{if(!active())return;if(e.target.id==="next")active().next=e.target.value;else if(e.target.id==="memo")active().memo=e.target.value;else return;save();});
root.addEventListener("click",e=>{
  const b=e.target.closest("button[data-do]");if(!b)return;
  const action=b.dataset.do,val=b.dataset.val,a=active();
  if(action==="begin")return begin(val);
  if(action==="home")return go("desk");
  if(action==="resume")return go("session");
  if(action==="study"||action==="due"){
    const queue=selectCards(action==="due"?null:val,3,action==="due");
    if(!queue.length)return;
    model.active={flow:"library",next:model.lastNext||defaultNext};return beginCards(queue);
  }
  if(!a)return;
  if(["cause","kind","preset"].includes(action)){if(action==="preset"){a.next=val;document.querySelector("#next").value=val;}else{a[action]=val;for(const el of root.querySelectorAll('[data-do="'+action+'"]'))el.setAttribute("aria-pressed",String(el.dataset.val===val));}save();return;}
  if(action==="start"||action==="direct"){
    if(action==="start"&&a.flow==="wrong"&&!a.cause)return validation("选一个最接近的卡点。");
    if(!a.next.trim())return validation("写下一个做完能看见的动作，或点选上面的例子。","#next");
    a.next=a.next.trim(); model.lastNext=a.next;
    if(action==="direct")return changeStep("return");
    if(a.flow==="wrong")return changeStep("edit");
    return beginCards(selectCards(a.kind,1));
  }
  if(action==="commit"){
    if(!a.memo?.trim())return validation("留一句你下一眼就能看懂的批注。","#memo");
    a.memo=a.memo.trim();event("edit",a.memo);return changeStep("return");
  }
  if(action==="answer")return choose(Number(val));
  if(action==="advance")return advanceCard();
  if(action==="finish")return finishReturn();
  if(action==="smaller"){
    const el=b.parentElement;
    el.innerHTML='<label class="label" for="tiny">把动作缩到一笔就能开始</label><input type="text" id="tiny" maxlength="100" value="打开原题，圈出题号"><div class="actions">'+button("tiny","用这个动作")+'</div><p role="alert" id="error"></p>';
    document.querySelector("#tiny").select();return;
  }
  if(action==="tiny"){const x=document.querySelector("#tiny").value.trim();if(!x)return validation("填一个具体动作。","#tiny");a.next=x;model.lastNext=x;save();render();}
});
window.addEventListener("hashchange",()=>{render();root.focus({preventScroll:true});window.scrollTo(0,0);});
render();
