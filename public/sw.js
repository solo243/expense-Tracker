// Ledger service worker. Build script injects the exact version and UI assets.
const VERSION = "__LEDGER_VERSION__";
const PRECACHE = /*__LEDGER_ASSETS__*/ ["/manifest.webmanifest","/favicon.svg","/ashta.svg","/icons/ashta-180.png","/icons/ashta-192.png","/icons/ashta-512.png"];
const PREFIX="ledger-shell-",CACHE=PREFIX+VERSION,SHELL="/__ledger_offline_shell__";
const origin=self.location.origin;
function validAsset(url){return url.origin===origin&&(url.pathname.startsWith("/assets/")||PRECACHE.includes(url.pathname))}
async function storeAsset(path){
 const cache=await caches.open(CACHE);
 if(await cache.match(path))return true;
 try{
  const r=await fetch(path,{credentials:"same-origin",cache:"reload"});
  if(!r.ok||r.redirected||new URL(r.url||new URL(path,origin)).origin!==origin)return false;
  await cache.put(path,r);return true;
 }catch{return false}
}
async function storeShell(response){
 if(!response.ok||response.redirected||!(response.headers.get("content-type")||"").includes("text/html"))return false;
 if(response.url&&new URL(response.url).origin!==origin)return false;
 const html=await response.clone().text();
 // The server-rendered page contains the public UI only; data is fetched separately.
 // Never retain sign-in screens, error pages, authentication routes or API responses.
 if(!html.includes("Ledger")||!html.includes("/assets/"))return false;
 const cache=await caches.open(CACHE);await cache.put(SHELL,response.clone());return true;
}
async function cacheReady(){
 const cache=await caches.open(CACHE);
 if(!await cache.match(SHELL))return false;
 return (await Promise.all(PRECACHE.map(p=>cache.match(p)))).every(Boolean);
}
let preparing;
async function prepare(){
 if(preparing)return preparing;
 preparing=(async()=>{
  try{
   await Promise.all(PRECACHE.map(storeAsset));
   const cache=await caches.open(CACHE);
   if(!await cache.match(SHELL)){
    try{const r=await fetch("/",{credentials:"same-origin",cache:"no-store",redirect:"follow"});await storeShell(r)}catch{}
   }
   return await cacheReady();
  }finally{preparing=undefined}
 })();
 return preparing;
}
async function trimCaches(){
 if(!await cacheReady())return;
 const keys=(await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE);
 // Retain one prior version for any currently open tab with older hashed assets.
 for(const key of keys.slice(0,-1))await caches.delete(key);
}
self.addEventListener("install",event=>{event.waitUntil((async()=>{await prepare();await self.skipWaiting()})())});
self.addEventListener("activate",event=>{event.waitUntil((async()=>{await self.clients.claim();await trimCaches()})())});
self.addEventListener("message",event=>{
 if(event.data?.type==="PREPARE_OFFLINE"){
  event.waitUntil((async()=>{const ready=await prepare();if(ready)await trimCaches();event.source?.postMessage({type:"LEDGER_CACHE_READY",ready})})());
 }
});
async function cachedShell(){
 const cache=await caches.open(CACHE);
 const match=await cache.match(SHELL);
 if(match)return match;
 const keys=(await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE).reverse();
 for(const key of keys){const previous=await caches.open(key),shell=await previous.match(SHELL);if(shell)return shell}
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ledger offline</title><style>body{background:#000;color:#f5f6f8;font:16px -apple-system,sans-serif;padding:32px;line-height:1.5}button{background:#a9c7ff;border:0;padding:12px 20px;border-radius:10px;font-size:16px;color:#081321}</style><h1>Ledger is offline</h1><p>Open Ledger online once to prepare this device for offline use.</p><button onclick="location.reload()">Try again</button></html>',{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"},status:503});
}
async function navigation(request){
 try{
  const response=await fetch(request);
  if(response.ok){await storeShell(response);return response}
  if(response.status>=500)return await cachedShell();
  return response;
 }catch{return cachedShell()}
}
async function asset(request){
 const cache=await caches.open(CACHE),stored=await cache.match(request);
 if(stored)return stored;
 // A current tab may still reference the previous release's hashed assets.
 const keys=(await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE);
 for(const key of keys){const old=await (await caches.open(key)).match(request);if(old)return old}
 const r=await fetch(request);
 if(r.ok&&!r.redirected&&(!r.url||new URL(r.url).origin===origin)){try{await cache.put(request,r.clone())}catch{}}
 return r;
}
self.addEventListener("fetch",event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=="GET"||url.origin!==origin||url.pathname.startsWith("/api/"))return;
 // Do not cache authentication, redirects or other paths. Only the app shell.
 if(req.mode==="navigate"&&url.pathname==="/"){event.respondWith(navigation(req));return}
 if(validAsset(url))event.respondWith(asset(req));
});
