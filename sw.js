const build="5c03d78096c848";
const scope=self.registration.scope;
const prefix="study-pages:"+new URL(scope).pathname+":";
const name=prefix+build;
const hashes={
  "index.html": "720e0af728acd58deb520390235cb96197ef304c593e88995c3ced378234ae69",
  "appearance.js": "418b6f0aad06097e0adfef4b0ed45e77777cf7de6f343954dce066354a608337",
  "style.css": "74aea206eecc72f1bc74211454ad900b6e593198e5283616d1c9486d2bcece77",
  "cards.js": "4498d70700491672a2107b9e3de6e65174e931dbaf7457bdba2ed4051a515128",
  "app.js": "5c3300a126d4cd4f5e81a00d71ea64edd756fb36b7086db6cc1adeead204126d",
  "notebook.js": "8abbf74cd350d489a1090735f094224998977c1ba630fa17dd279925c74e8a92",
  "account.js": "ae6cb0f3b1595c51e7c496ed4537177fc55552bf63afb445d111b77f84f083c3",
  "app.webmanifest": "5d27b717ce2bd660433654578fe66f6c36647382687cfc9bd76712477fb0165e",
  "icon-180.png": "7ba35b44813021e4855d8d70cd6b7ff2a14612c14c10f52200341ee79e32b4a8",
  "icon-192.png": "4698a4ba2052e7734161c722221d1fd19f2efefc3cea69b8f02103a677a88dff",
  "icon-512.png": "ffab96049593520b97c0fa8232aac91feb7dee9df2a2ab37196ef8f97e3c7772"
};
self.addEventListener("message",e=>{if(e.data==="study-build")e.ports[0]?.postMessage(build);});
self.addEventListener("install",e=>e.waitUntil((async()=>{
  const cache=await caches.open(name);
  await Promise.all(Object.entries(hashes).map(async([file,expected])=>{
    const url=new URL(file,scope),response=await fetch(url,{cache:"reload",redirect:"error"});
    if(!response.ok)throw Error("Missing asset");
    const bytes=await response.clone().arrayBuffer(),digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    if(Array.from(digest,n=>n.toString(16).padStart(2,"0")).join("")!==expected)throw Error("Incomplete release");
    await cache.put(url,response);
  }));
  await self.skipWaiting();
})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==name)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  const u=new URL(e.request.url),root=new URL(scope);
  if(u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return;
  const file=u.pathname.slice(root.pathname.length)||"index.html";
  if(!Object.hasOwn(hashes,file))return;
  e.respondWith((async()=>await (await caches.open(name)).match(new URL(file,scope))||fetch(e.request))());
});