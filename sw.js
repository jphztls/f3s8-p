const CACHE="provafont-v12";
const FILES=["./","index.html","custom.js","manifest.webmanifest","icon-180.png","icon-192.png","icon-512.png","gz/tokens.css","gz/bundle.css","bitmap-fonts.json","extra-fonts.json","google-fonts.json","fonts/gz/NimbusSans-Regular.woff2?m=98","fonts/gz/NimbusSans-Italic.woff2?m=98","fonts/gz/XanhMono-Regular.woff2","fonts/gz/XanhMono-Italic.woff2"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:"reload"})))).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);if(u.origin!==location.origin)return;
e.respondWith(fetch(r,{cache:"no-cache"}).then(res=>{if(res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r,{ignoreSearch:true})))});
