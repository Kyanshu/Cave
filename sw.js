const CACHE="cave-shell-v1.0.2";
const SDK="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js";
const SHELL=["./","./index.html","./style.css","./app.js","./config.js","./manifest.webmanifest","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png"];
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(SHELL);try{await c.add(new Request(SDK,{mode:"cors",credentials:"omit"}))}catch{}await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith("cave-shell-")&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener("fetch",e=>{
 const r=e.request;if(r.method!=="GET")return;
 const u=new URL(r.url),scope=new URL(self.registration.scope);
 // Never cache authentication, REST API, private photos or pages outside Cave.
 if(r.url!==SDK&&(u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname)))return;
 if(r.url!==SDK&&!SHELL.some(p=>new URL(p,scope).pathname===u.pathname)&&r.mode!=="navigate")return;
 e.respondWith((async()=>{const c=await caches.open(CACHE);
 try{const res=await fetch(r);if(res.ok)await c.put(r,res.clone());return res}catch{const hit=await c.match(r);if(hit)return hit;if(r.mode==="navigate")return await c.match("./index.html");return Response.error()}
 })())
});
