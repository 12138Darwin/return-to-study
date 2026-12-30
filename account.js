"use strict";
(() => {
  const build="5c03d78096c848";
  const ownerKey="study:device-account";
  const apiBase=window.studyApiBase||"";
  const pageSession="study:pages-session:"+apiBase;
  let bearer=apiBase?readSession():"";
  function readSession(){try{return localStorage.getItem(pageSession)||"";}catch{return "";}}
  function keepSession(value){
    bearer=value;
    try{if(value)localStorage.setItem(pageSession,value);else localStorage.removeItem(pageSession);}catch{}
  }
  const ownerSlot=id=>"study:profile:"+id;
  const empty=()=>({cards:{},events:[],active:null,lastNext:defaultNext,updated:0});
  const read=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback;}catch{return fallback;}};
  let user=read(ownerKey,null), mode="login", notice="",status="",offlineReady=false, newVersion=false;
  let busy=false,again=false,timer=0,waitForSync=null,authBusy=false,formKey="",generation=0;
  const slot=()=>user?ownerSlot(user.id):key;
  const readModel=()=>({...empty(),...read(slot(),{})});
  model=readModel();
  function write(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{memoryOnly=true;return false;}}
  function remove(k){try{localStorage.removeItem(k);}catch{memoryOnly=true;}}
  function paint(){
    const msg=memoryOnly?"本机存储不可用，请保持联网同步":status||(user?"正在核对账号进度":"本机学习 · 可登录同步");
    document.querySelector("#storage").textContent=msg;
    const el=document.querySelector("#sync-detail");if(el)el.textContent=msg;
    const cache=document.querySelector("#cache-detail");if(cache)cache.textContent=offlineReady?"本设备离线资源已就绪":"首次缓存需要联网，可稍后再次查看";
    const update=document.querySelector("#update-info");if(update)update.hidden=!newVersion;
  }
  function setStatus(s){status=s;paint();}
  function refresh(){if(location.hash==="#account")render();paint();}
  function preserve(){write(slot(),model);}
  const eventKey=e=>e.id||JSON.stringify([e.when,e.date,e.type,e.label]);
  function newest(a,b,prop="updated"){
    if(!a)return b;if(!b)return a;
    const av=a[prop]||0,bv=b[prop]||0;
    if(av!==bv)return av>bv?a:b;
    return JSON.stringify(a)>JSON.stringify(b)?a:b;
  }
  function merge(a,b){
    a=a||empty();b=b||empty();
    const cards={};
    const online=importedCards([...(a.events||[]),...(b.events||[])]);
    for(const id of [...new Set([...Object.keys(a.cards||{}),...Object.keys(b.cards||{})])].sort()){
      if(!online.has(id)&&(!Object.hasOwn(decks,catOf(id))||!cardBy(id)))continue;
      cards[id]=newest(a.cards?.[id],b.cards?.[id]);
    }
    const events=new Map();
    for(const e of [...(a.events||[]),...(b.events||[])])events.set(eventKey(e),e);
    const byTime=[...events.values()].sort((x,y)=>x.when-y.when||eventKey(x).localeCompare(eventKey(y)));
    const pick=newest({updated:a.updated||0,active:a.active,lastNext:a.lastNext},{updated:b.updated||0,active:b.active,lastNext:b.lastNext});
    return {cards,events:byTime,active:pick.active||null,lastNext:pick.lastNext||defaultNext,updated:pick.updated};
  }
  async function api(route,body){
    let res;
    const headers={};
    if(body)headers["Content-Type"]="application/json";
    if(apiBase&&bearer)headers.Authorization="Bearer "+bearer;
    try{res=await fetch(apiBase+"/api/"+route,{method:body?"POST":"GET",headers,credentials:apiBase?"omit":"same-origin",cache:"no-store",signal:AbortSignal.timeout(12000),...(body?{body:JSON.stringify(body)}:{})});}
    catch{throw Object.assign(Error("当前无法连接，联网后会重试。"),{code:0});}
    let data;try{data=await res.json();}catch{throw Object.assign(Error("未能连接账号服务。"),{code:502});}
    if(!res.ok)throw Object.assign(Error(data.error||"同步暂不可用。"),{code:res.status});
    if(apiBase&&["register","login"].includes(route)&&data.session)keepSession(data.session);
    if(apiBase&&route==="logout")keepSession("");
    return data;
  }
  function attach(next){
    generation++; window.notebook?.reset();user=next; if(user)write(ownerKey,user);else remove(ownerKey);
    model=readModel();notice="";formKey="";status="";refresh();if(location.hash!=="#account")render();
  }
  function applyRemote(state){
    const joined=merge(model,state);
    const activeChanged=JSON.stringify(model.active)!==JSON.stringify(joined.active);
    const contentChanged=JSON.stringify(model)!==JSON.stringify(joined);
    model=joined;preserve();
    if(contentChanged&&["#ideas","#history","#cards","#desk",""].includes(location.hash))render();
    if(activeChanged&&location.hash==="#session")render();
  }
  async function syncLoop(){
    const gen=generation;
    try{
      do{
        again=false;
        const remote=await api("state");
        if(gen!==generation)return false;
        if(!user){attach(remote.user);schedule(0);return true;}
        if(remote.user.id!==user.id){setStatus("账号已切换，重新载入以继续");attach(remote.user);schedule(0);return false;}
        const editing=document.activeElement?.matches("#memo,#next,#tiny");
        if(editing && remote.state?.updated>model.updated){
          setStatus("另一设备有新进度，结束本次输入后合并");return false;
        }
        applyRemote(remote.state);
        const payload=JSON.stringify(model),remotePayload=JSON.stringify(merge(remote.state,null));
        if(payload!==remotePayload){
          try{await api("state",{owner:user.id,revision:remote.revision,state:model});}
          catch(err){if(err.code===409){again=true;continue;}throw err;}
        }
        if(gen!==generation)return false;
        if(JSON.stringify(model)!==payload)again=true;
      }while(again);
      setStatus("已同步 · "+new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}));return true;
    }catch(err){
      if(gen!==generation)return false;
      if(err.code===401){if(user){setStatus("登录已过期 · 本机进度保留，请重新登录");if(!document.querySelector("#reauth")&&location.hash==="#account")refresh();}else setStatus("本机学习 · 可登录同步");}
      else setStatus((user?"待同步 · ":"本机学习 · ")+err.message);
      return false;
    }
  }
  function sync(){
    if(busy){again=true;return waitForSync;}
    busy=true;waitForSync=syncLoop().finally(()=>{busy=false;});return waitForSync;
  }
  function schedule(delay=550){clearTimeout(timer);timer=setTimeout(sync,delay);}
  function changed(){
    const saved=read(slot(),null);
    model.updated=Math.max(Date.now(),(model.updated||0)+1,(saved?.updated||0)+1);
    model=merge(model,saved);preserve();
    if(user){setStatus(navigator.onLine?"本机已保存 · 待同步":"离线学习 · 联网后同步");schedule();}
    else paint();
  }
  function makeSecret(){return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replaceAll("+","-").replaceAll("/","_");}
  const hasWork=m=>m&&(m.events?.length||Object.keys(m.cards||{}).length||m.active);
  function accountForm(){
    const reg=mode==="register";
    if(reg&&!formKey)formKey=makeSecret();
    return '<div class="section-head"><h2>'+(reg?'注册独立账号':'登录独立账号')+'</h2>'+button("auth-mode",reg?"已有账号，去登录":"注册新账号","textlink")+'</div>'+
      '<form id="account-form"><label class="label" for="username">用户名</label><input id="username" name="username" type="text" autocomplete="username" required minlength="3" maxlength="32" placeholder="3 至 32 位，可用中文、字母、数字、下划线">'+
      '<label class="label" for="secret">登录密钥</label><input id="secret" name="password" type="'+(reg?'text':'password')+'" '+(reg?'readonly value="'+formKey+'"':'required maxlength="32"')+' autocomplete="'+(reg?'new-password':'current-password')+'">'+
      (reg?'<p>这是随机生成的 32 位密钥。请保存到密码管理器，另一设备也用它登录。本站不收集邮箱或手机号，遗失密钥无法找回。</p>'+button("copy","复制密钥","secondary"):'')+
      '<div class="actions"><button class="primary" type="submit">'+(reg?'我已保存密钥，注册':'登录并同步')+'</button></div></form>';
  }
  function page(){
    const pendingLogin=user&&status.startsWith("登录已过期");
    return '<section class="panel"><span class="kicker">账号与设备</span><h1>'+(user?safe(user.username):'我的学习账号')+'</h1>'+
      '<section class="device-settings"><h2>外观与手机版</h2>'+window.studyAppearance.picker()+'<p class="small">网页第 5 版 · 外观选择保存在这台设备。</p><details><summary>添加到手机主屏幕</summary><p>安卓：在 Chrome 菜单中选择「安装应用」或「添加到主屏幕」。</p><p>iPhone：在 Safari 中点「分享」→「添加到主屏幕」。如有「作为网页 App 打开」，将它开启。</p><p>已添加的图标继续使用原网址。联网打开，检查更新后点「载入新版」即可。</p></details></section>'+
      (user?'<p id="sync-detail" role="status">'+safe(status)+'</p><div class="actions">'+button("sync-now","立即同步")+button("logout","退出此设备","secondary")+'</div>':'<p>同一个用户名和登录密钥，可在手机和电脑间同步足迹、批注、复习日期和当前练习。</p>')+
      (!user||pendingLogin?'<div id="reauth">'+accountForm()+'</div>':'')+
      (user&&hasWork(read(key,null))?'<div class="note"><b>本浏览器还有未归入账号的记录</b><p>确认是你自己的学习记录后，可以合并到当前账号。</p>'+button("import","合并本机旧记录","secondary")+'</div>':'')+
      '<p id="auth-notice" role="status">'+safe(notice)+'</p><div class="note"><b>离线与题库</b><p id="cache-detail">'+(offlineReady?'本设备离线资源已就绪':'首次缓存需要联网，可稍后再次查看')+'</p><p>当前内置 '+categories.reduce((n,k)=>n+decks[k].items.length,0)+' 张卡。打开网页或回到前台时检查已发布的新版；离线时使用上次缓存。</p><p id="update-info" '+(newVersion?'':'hidden')+'>新版本已缓存。'+button("reload","载入新版","secondary")+'</p>'+button("check-version","检查网页和题库更新","secondary")+'</div></section>';
  }
  function tell(msg){notice=msg;const el=document.querySelector("#auth-notice");if(el)el.textContent=msg;}
  root.addEventListener("submit",async e=>{
    if(e.target.id!=="account-form")return;e.preventDefault();if(authBusy)return;authBusy=true;
    const form=e.target,submit=form.querySelector('[type="submit"]');submit.disabled=true;
    try{
      const username=form.elements.username.value.trim(),secret=form.elements.password.value.trim();
      const result=await api(mode,{username,secret});
      attach(result.user);mode="login";await sync();refresh();
    }catch(err){tell(err.message);}finally{authBusy=false;submit.disabled=false;}
  });
  root.addEventListener("click",async e=>{
    const b=e.target.closest("[data-do]");if(!b)return;
    switch(b.dataset.do){
      case "auth-mode":mode=mode==="login"?"register":"login";notice="";refresh();break;
      case "copy":try{await navigator.clipboard.writeText(formKey);tell("密钥已复制，请妥善保存。");}catch{document.querySelector("#secret").select();tell("密钥已选中，可手动复制。");}break;
      case "sync-now":await sync();break;
      case "import":{
        if(!user)return;const legacy=read(key,null);if(!hasWork(legacy))return;
        // Newer account progress takes precedence over undated legacy drafts.
        model=merge(model,legacy);if(!write(slot(),model)){tell("本机空间不足，旧记录仍保留。");break;}
        remove(key);await sync();refresh();break;
      }
      case "logout":{
        if(authBusy)return;authBusy=true;
        try{const expired=status.startsWith("登录已过期");if(!expired&&!(await sync())){tell("请先联网完成同步，退出后就能在其他设备继续。");break;}
          await api("logout",{});if(!expired)remove(slot());attach(null);mode="login";refresh();
        }catch(err){tell(err.message);}finally{authBusy=false;}break;
      }
      case "check-version":await checkUpdate(true);break;
      case "reload":location.reload();break;
    }
  });
  let registration=null;
  function cachedBuild(){
    const worker=navigator.serviceWorker?.controller;
    if(!worker)return Promise.resolve(null);
    return new Promise(resolve=>{
      const channel=new MessageChannel();
      const done=value=>{clearTimeout(timeout);channel.port1.close();resolve(value);};
      const timeout=setTimeout(()=>done(null),1000);
      channel.port1.onmessage=e=>done(e.data);worker.postMessage("study-build",[channel.port2]);
    });
  }
  async function checkUpdate(manual=false){
    try{
      if(registration)await registration.update();
      const res=await fetch("./catalog-version.json",{cache:"no-store"});if(!res.ok)throw Error();
      const info=await res.json();
      newVersion=info.version!==build&&(!navigator.serviceWorker?.controller||await cachedBuild()===info.version);
      paint();
      if(manual)tell(info.version===build?"已是最新发布版本。":newVersion?"新版已就绪，可点「载入新版」。":"检测到新版，正在下载离线资源。");
    }
    catch{if(manual)tell("当前无法检查更新，可以继续使用本机题库。");}
  }
  async function offline(){
    if(!("serviceWorker" in navigator))return;
    try{
      registration=await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});
      const ready=await navigator.serviceWorker.ready;offlineReady=!!ready.active;paint();
      navigator.serviceWorker.addEventListener("controllerchange",async()=>{
        try{const info=await (await fetch("./catalog-version.json",{cache:"no-store"})).json();newVersion=info.version!==build;paint();}catch{}
      });
      await checkUpdate();
    }catch{paint();}
  }
  window.addEventListener("online",()=>{schedule(0);checkUpdate();});
  window.addEventListener("offline",()=>{setStatus(user?"离线学习 · 联网后同步":"离线学习 · 保存在本机");});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){schedule(0);checkUpdate();}});
  root.addEventListener("focusout",()=>{if(user)schedule(800);});
  window.addEventListener("storage",e=>{
    if(e.key===ownerKey){location.reload();return;}
    if(e.key===slot()&&e.newValue){const latest=read(slot(),null);if(latest)applyRemote(latest);}
  });
  window.studyAccount={save:changed,page,currentId:()=>user?.id};
  render();paint();offline();sync().finally(()=>window.notebook?.receiveToday());
  setInterval(()=>{if(user&&!document.hidden&&navigator.onLine)schedule(0);},30000);
})();

