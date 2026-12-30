window.studyApiBase="https://huixue-studio-8k2v.limberseed32.chatgpt.site";
"use strict";
(() => {
  const storeKey="study:appearance";
  const media=window.matchMedia("(prefers-color-scheme: dark)");
  const labels={system:"跟随系统",light:"浅色",dark:"深色"};
  let choice="system";
  try{const stored=localStorage.getItem(storeKey);if(Object.hasOwn(labels,stored))choice=stored;}catch{}
  function apply(){
    const dark=choice==="dark"||(choice==="system"&&media.matches);
    document.documentElement.dataset.theme=dark?"dark":"light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content",dark?"#151e1a":"#f8f8f2");
    for(const el of document.querySelectorAll("[data-appearance]"))el.value=choice;
  }
  function picker(){
    return '<label class="appearance-label">外观模式 <select data-appearance>'+Object.entries(labels).map(([id,text])=>'<option value="'+id+'" '+(id===choice?"selected":"")+'>'+text+'</option>').join("")+'</select></label>';
  }
  document.addEventListener("change",e=>{
    if(!e.target.matches("[data-appearance]")||!Object.hasOwn(labels,e.target.value))return;
    choice=e.target.value;try{localStorage.setItem(storeKey,choice);}catch{}apply();
  });
  window.addEventListener("storage",e=>{if(e.key===storeKey){choice=Object.hasOwn(labels,e.newValue)?e.newValue:"system";apply();}});
  media.addEventListener("change",apply);
  document.addEventListener("DOMContentLoaded",()=>{const footer=document.querySelector("#theme-setting");if(footer)footer.innerHTML=picker();});
  window.studyAppearance={picker};apply();
})();
