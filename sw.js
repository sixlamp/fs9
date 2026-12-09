/* Service worker of the locked copy (lock/publish.cjs fills in the cache version and the file list).
   It replaces the plain build's Workbox worker at the same address (/fs9/sw.js), so phones that installed the old app
   move to the locked one and drop its cache (which held the plain, readable bundle).
   - the page (/fs9/) and users.json: network first, the cached copy when offline
   - everything else (app.enc?v=…, pictures, fonts, icons): cache first; their names change with their content */
const CACHE = "fs9-29a9bcc10b";
const PRECACHE = ["/fs9/","/fs9/app.enc?v=c52ef02a49","/fs9/apple-touch-icon.png","/fs9/assets/0-Db75T-nb.webp","/fs9/assets/1-BRbbpxlx.webp","/fs9/assets/10-CS3pjhBY.webp","/fs9/assets/11-BpJZQzS5.webp","/fs9/assets/2-BwX6leSy.webp","/fs9/assets/3-F8J_hUpk.webp","/fs9/assets/4-D4RW6lDA.webp","/fs9/assets/5-De-l3Ulx.webp","/fs9/assets/6-CYReXDTz.webp","/fs9/assets/7-CtxTUs-1.webp","/fs9/assets/8--5xc8qyf.webp","/fs9/assets/9-DHjkir8u.webp","/fs9/assets/prompt-latin-400-normal-BQ9zjSN8.woff2","/fs9/assets/prompt-latin-400-normal-CxU4ec_r.woff","/fs9/assets/prompt-latin-500-normal-B1edBDQ9.woff","/fs9/assets/prompt-latin-500-normal-CxzxEHZc.woff2","/fs9/assets/prompt-latin-600-normal-CSDDLorv.woff","/fs9/assets/prompt-latin-600-normal-hKZWXsc1.woff2","/fs9/assets/prompt-latin-700-normal-BfbftDSq.woff","/fs9/assets/prompt-latin-700-normal-I2gc831J.woff2","/fs9/assets/prompt-latin-ext-400-normal-1pHbN9uy.woff","/fs9/assets/prompt-latin-ext-400-normal-DdSafGZ9.woff2","/fs9/assets/prompt-latin-ext-500-normal--EZ1um7s.woff2","/fs9/assets/prompt-latin-ext-500-normal-D-lI1EVT.woff","/fs9/assets/prompt-latin-ext-600-normal-C8b50x67.woff","/fs9/assets/prompt-latin-ext-600-normal-Cg9L7iJU.woff2","/fs9/assets/prompt-latin-ext-700-normal-BkJrvM1L.woff2","/fs9/assets/prompt-latin-ext-700-normal-iiM_gSWc.woff","/fs9/assets/prompt-thai-400-normal-BrkKv8cO.woff2","/fs9/assets/prompt-thai-400-normal-DJypnfr3.woff","/fs9/assets/prompt-thai-500-normal-C18pDUoL.woff2","/fs9/assets/prompt-thai-500-normal-D7YNqUJD.woff","/fs9/assets/prompt-thai-600-normal-CYPViXds.woff","/fs9/assets/prompt-thai-600-normal-MrdfU7zR.woff2","/fs9/assets/prompt-thai-700-normal-Cb5ilR-c.woff","/fs9/assets/prompt-thai-700-normal-Cg4aQ0Nn.woff2","/fs9/assets/prompt-vietnamese-400-normal-BCPzsgPT.woff2","/fs9/assets/prompt-vietnamese-400-normal-D4pLyeNK.woff","/fs9/assets/prompt-vietnamese-500-normal-DmzxmPwa.woff2","/fs9/assets/prompt-vietnamese-500-normal-w_sS_j2F.woff","/fs9/assets/prompt-vietnamese-600-normal-1dyohtNh.woff","/fs9/assets/prompt-vietnamese-600-normal-7QWjJBsF.woff2","/fs9/assets/prompt-vietnamese-700-normal-Bop7lSxF.woff","/fs9/assets/prompt-vietnamese-700-normal-CGnCqMm1.woff2","/fs9/favicon.svg","/fs9/fonts/prompt-latin-400-normal.woff2","/fs9/fonts/prompt-latin-600-normal.woff2","/fs9/fonts/prompt-thai-400-normal.woff2","/fs9/fonts/prompt-thai-600-normal.woff2","/fs9/gate.css?v=d4d4eb460a","/fs9/gate.js?v=d4d4eb460a","/fs9/manifest.webmanifest","/fs9/pwa-192.png","/fs9/pwa-512.png","/fs9/pwa-maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function networkFirst(req, key) {
  const c = await caches.open(CACHE);
  try {
    const r = await fetch(req);
    if (r.ok) await c.put(key, r.clone());
    return r;
  } catch (e) {
    const hit = await c.match(key);
    if (hit) return hit;
    throw e;
  }
}
async function cacheFirst(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) await c.put(req, r.clone());
  return r;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin !== location.origin || !u.pathname.startsWith("/fs9/")) return;
  if (req.mode === "navigate" || u.pathname === "/fs9/" || u.pathname === "/fs9/index.html")
    e.respondWith(networkFirst(req, "/fs9/"));
  else if (u.pathname === "/fs9/users.json") e.respondWith(networkFirst(req, "/fs9/users.json"));
  else e.respondWith(cacheFirst(req));
});
