"use strict";
(() => {
  const dialog=document.querySelector("#idea-dialog");
  const form=document.querySelector("#idea-form");
  const field=document.querySelector("#idea-text");
  const saved=document.querySelector("#idea-saved");
  const acct=()=>window.studyAccount?.currentId()||"guest";
  const draftKey=()=>"study:idea-draft:"+acct();
  let feedback="", fetching=false, writer="", lastIds=[];
  const topics={general:"公考常识",writing:"申论好词好句",data:"资料分析",words:"英语词义"};
  const topicBatches={general:4,writing:4,data:16,words:8};
  const examTopics=["general","writing"];
  const apiBase=window.studyApiBase||(location.protocol==="file:"?"https://huixue-studio-8k2v.limberseed32.chatgpt.site":"");
  const checked=new Set();
  const publicDeck=window.studyApiBase?"./":"https://12138darwin.github.io/return-to-study/";
  let archivePromise=null,archiveTime=0;
  function archive(){
    if(!archivePromise||Date.now()-archiveTime>60000){
      archiveTime=Date.now();
      archivePromise=fetch(publicDeck+"daily.json",{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(10000)})
        .then(r=>{if(!r.ok)throw Error("题库暂时无法读取");return r.json();})
        .then(x=>{if(x.schema!==1||!Array.isArray(x.cards))throw Error("题库格式有误");return x.cards;})
        .catch(e=>{archivePromise=null;throw e;});
    }
    return archivePromise;
  }
  const chinaDay=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const unseen=(cards)=>{
    const known=importedCards();
    return cards.filter(c=>!known.has(c.id)&&!Object.hasOwn(model.cards,c.id));
  };
  async function fetchPage(path){
    const q=new URLSearchParams(path.split("?")[1]),topic=q.get("topic");
    if(path.startsWith("/api/daily-cards?")){
      try{
        const before=Number(q.get("before")||Number.MAX_SAFE_INTEGER);
        const all=(await archive()).filter(c=>c.topic===topic&&c.seq<before).reverse(),cards=all.slice(0,24);
        return {cards,next:all.length>24?cards.at(-1).seq:null};
      }catch{/* The hosted service retains a second source for existing clients. */}
    }
    if(window.studyApiBase&&path.startsWith("/api/new-cards?")&&examTopics.includes(topic)){
      const r=await fetch(publicDeck+"starter.json",{signal:AbortSignal.timeout(8000)});
      if(r.ok){const deck=(await r.json())[topic],batch=Number(q.get("batch"));return {cards:deck.slice(batch*3,batch*3+3),batches:4};}
    }
    const r=await fetch(apiBase+path,{credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(14000)});
    const data=await r.json();if(!r.ok)throw Error(data.error||"暂时无法取卡。");return data;
  }
  function collect(topic,cards,batch){
    const pack=unseen(cards).slice(0,3);
    if(!pack.length)return [];
    const label="收好 "+pack.length+" 张"+topics[topic]+"卡";
    model.events.push({id:crypto.randomUUID(),type:"import-cards",date:today(),when:Date.now(),topic,batch,label,pack});
    save();return pack.map(c=>c.id);
  }
  async function receiveToday(){
    const day=chinaDay(),owner=acct(),mark=owner+"|"+day;
    if(checked.has(mark)||fetching||!navigator.onLine||location.hash!=="#cards")return;
    checked.add(mark);fetching=true;
    try{
      const pages=await Promise.all(examTopics.map(t=>fetchPage("/api/daily-cards?topic="+t)));
      if(acct()!==owner)return;
      const daily=pages.map(p=>p.cards.filter(c=>c.edition===day));
      if(daily.some(p=>p.length<2)){checked.delete(mark);return;}
      const ids=daily.flatMap((p,i)=>collect(examTopics[i],p,-1));
      if(ids.length){lastIds=ids;feedback="今天为你收好 "+ids.length+" 张新卡，想练一张就可以开始。";}
    }catch{checked.delete(mark);}
    finally{fetching=false;if(owner===acct()&&location.hash==="#cards")render();}
  }

  function showIdea(){
    writer=acct();field.value="";
    try{field.value=sessionStorage.getItem(draftKey())||"";}catch{}
    field.setCustomValidity("");form.hidden=false;saved.hidden=true;dialog.showModal();field.focus();
  }
  function ideas(){
    const all=model.events.filter(e=>e.type==="idea").slice().reverse();
    return '<div class="intro"><span class="kicker">随手记</span><h1>我的灵感本</h1><p>已留下 '+all.length+' 条想法。</p></div>'+
      button("idea-open","记一条灵感")+(all.length?all.map(e=>'<article class="idea-item"><time class="meta">'+safe(e.date)+' · '+safe(new Date(e.when).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}))+'</time><p>'+safe(e.label)+'</p></article>').join(""):'<p class="empty">读题时想到的技巧、改论文时冒出的点子，都可以记在这里。</p>');
  }
  document.querySelector("#jot").addEventListener("click",showIdea);
  field.addEventListener("input",()=>{
    field.setCustomValidity("");
    if(writer===acct())try{sessionStorage.setItem(draftKey(),field.value);}catch{}
  });
  dialog.addEventListener("click",e=>{if(e.target.closest("[data-close],[data-list]"))dialog.close();});
  form.addEventListener("submit",e=>{
    e.preventDefault();if(form.hidden||writer!==acct())return;
    const line=field.value.trim();
    if(!line){field.setCustomValidity("写下一句话就够了。");field.reportValidity();return;}
    event("idea",line);save();
    const count=model.events.filter(x=>x.type==="idea"&&x.date===today()).length;
    if(!memoryOnly)try{sessionStorage.removeItem(draftKey());}catch{}
    saved.innerHTML='<span class="kicker">今日第 '+count+' 条灵感</span><h2>这条想法留下了</h2><blockquote>'+safe(line)+'</blockquote><p>'+ (memoryOnly?'本机存储空间不足，请复制文字留存。':'随时可以在灵感本里找回这一句。')+'</p><div class="actions"><button class="primary" type="button" data-close>回到刚才的位置</button><a class="textlink" href="#ideas" data-list>查看灵感本</a></div>';
    form.hidden=true;saved.hidden=false;saved.querySelector("button").focus();
    if(["#ideas","#history"].includes(location.hash))render();
  });
  function sourceLine(item){
    const allowed=/^https:\/\/(data\.worldbank\.org\/indicator\/|en\.wiktionary\.org\/wiki\/|www\.stats\.gov\.cn\/zs\/|whc\.unesco\.org\/en\/list\/|science\.nasa\.gov\/|app\.www\.gov\.cn\/govdata\/|www\.beijing\.gov\.cn\/zhengce\/|www\.mohurd\.gov\.cn\/gongkai\/)/;
    let official=false;
    try{const u=new URL(item.url);official=u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(/^(?:[a-z0-9-]+\.)+gov\.cn$/.test(u.hostname)||["www.cas.cn","www.un.org"].includes(u.hostname));}catch{}
    if(!allowed.test(item.url)&&!official)return "";
    return '<p class="small"><a href="'+safe(item.url)+'" target="_blank" rel="noopener noreferrer">查看来源 · '+safe(item.source)+'</a>'+(item.sourceNote?' · '+safe(item.sourceNote):'')+(item.license?' · <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0</a>':'')+'</p>';
  }
  function shelf(){
    const count=importedCards().size;
    return '<section class="web-shelf"><div class="section-head"><h2>联网取卡</h2><span class="meta">已收 '+count+' 张</span></div><p>每日补充公考常识和申论各 2 张。联网进入这里会收下当天的新卡；也可以按主题领取往期卡，每次最多 3 张。申论卡附原创答题例句。</p><div class="actions pick-topics">'+
      Object.entries(topics).map(([k,t])=>'<button class="secondary" type="button" data-do="fetch-cards" data-val="'+k+'" '+(fetching?'disabled':'')+'>取'+t+'卡</button>').join("")+'</div><p class="shelf-feedback" role="status">'+safe(feedback)+'</p>'+
      (count?'<div class="actions">'+(lastIds.length?button("fresh-practice","练刚收的卡"):"")+button("study","复习已收的卡","secondary","net")+'</div>':'')+'</section>';
  }
  async function getCards(topic){
    if(fetching||!Object.hasOwn(topics,topic))return;
    const owner=acct(),known=importedCards(),batches=topicBatches[topic];
    const latest=model.events.filter(x=>x.type==="import-cards"&&x.topic===topic&&x.batch>=0).at(-1);
    const start=((latest?.batch??-1)+1)%batches;
    fetching=true;feedback="正在获取"+topics[topic]+"卡…";render();
    try{
      if(examTopics.includes(topic)){
        let cursor=null;
        do{
          const data=await fetchPage("/api/daily-cards?topic="+topic+(cursor?"&before="+cursor:""));
          if(owner!==acct())return;
          const ids=collect(topic,data.cards,-1);
          if(ids.length){lastIds=ids;feedback="已收 "+ids.length+" 张没练过的"+topics[topic]+"卡。";return;}
          cursor=data.next;
        }while(cursor);
      }
      for(let i=0;i<batches;i++){
        const batch=(start+i)%batches;
        const data=await fetchPage("/api/new-cards?topic="+topic+"&batch="+batch);
        if(owner!==acct())return;
        const pack=unseen(data.cards).filter(c=>!known.has(c.id)).slice(0,3);
        if(!pack.length)continue;
        const label="收好 "+pack.length+" 张"+topics[topic]+"卡";
        model.events.push({id:crypto.randomUUID(),type:"import-cards",date:today(),when:Date.now(),topic,batch,label,pack});
        lastIds=pack.map(c=>c.id);save();
        feedback=memoryOnly?"新卡可在本次打开期间练习；本机存储不可用。":label+"，下次离线也可以练。";return;
      }
      feedback=examTopics.includes(topic)?"这一科已发布的新卡都收齐了，下次补卡后再来。":"这个来源当前可取的卡都收齐了，可以先复习。";
    }catch(err){
      feedback=!navigator.onLine?"现在离线，已收下的卡仍然能练。":err.name==="TimeoutError"?"数据源响应超时，可以重试。":err.message.includes("数据源")?err.message:"暂时连不上数据源，请稍后重试。";
    }finally{fetching=false;if(owner===acct()&&location.hash==="#cards")render();}
  }
  root.addEventListener("click",e=>{
    const b=e.target.closest("[data-do]");if(!b)return;
    if(b.dataset.do==="idea-open")showIdea();
    if(b.dataset.do==="fetch-cards")getCards(b.dataset.val);
    if(b.dataset.do==="fresh-practice"){
      const ids=lastIds.filter(id=>cardBy(id));if(!ids.length)return;
      model.active={flow:"library",next:model.lastNext||defaultNext};beginCards(ids);
    }
  });
  function reset(){feedback="";lastIds=[];if(dialog.open)dialog.close();}
  window.addEventListener("hashchange",receiveToday);
  window.addEventListener("online",receiveToday);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)receiveToday();});
  setInterval(()=>{if(!document.hidden)receiveToday();},300000);
  window.notebook={ideas,shelf,sourceLine,reset,receiveToday};render();
})();
