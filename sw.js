/* حاسبة تقطيع الدرج - عامل الخدمة
   مع كل بناء جديد: غيّر VERSION و BUILD. الاتنين بيدخلوا في اسم الكاش.
   اسم الكاش مختلف عن كاش تطبيق المحل (amanah-pos-...) عشان ما يحصلش تعارض. */
const VERSION = "v2";
const BUILD = "2026-12-26";
const CACHE = "drawer-calc-" + VERSION + "-" + BUILD;
const ASSETS = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const tmp = CACHE + "-tmp";
    const staged = await caches.open(tmp);
    await staged.addAll(ASSETS);
    if (!(await staged.match("./index.html"))) throw new Error("index.html مش في الكاش");
    // نحط الملفات في الكاش النهائي، وبس لما نتأكد إنها كلها موجودة نفعّل
    const final = await caches.open(CACHE);
    for (const asset of ASSETS) {
      const res = await staged.match(asset);
      if (!res) throw new Error("ملف ناقص: " + asset);
      await final.put(asset, res);
    }
    if (!(await final.match("./index.html"))) throw new Error("نقل الكاش فشل");
    await caches.delete(tmp);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // ناخد الصفحات الأول، وبعدين نمسح كاش النسخ القديمة
    await self.clients.claim();
    const cache = await caches.open(CACHE);
    const ready = await cache.match("./index.html");
    if (!ready) return;
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(k => k !== CACHE && k.indexOf("drawer-calc-") === 0).map(k => caches.delete(k))
    );
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const net = await Promise.race([
          fetch(req),
          new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3000))
        ]);
        if (net && net.ok) { cache.put("./index.html", net.clone()); return net; }
        throw new Error("bad response");
      } catch (e) {
        const hit = (await cache.match(req)) || (await cache.match("./index.html"));
        if (hit) return hit;
        return new Response("مش متصل بالنت، وملفات التطبيق مش محفوظة.", {
          status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    try {
      const net = await fetch(req);
      const active = self.registration && self.registration.active;
      if (net && net.ok && url.origin === self.location.origin && (!active || active === self)) {
        cache.put(req, net.clone());
      }
      return net;
    } catch (e) {
      return new Response("", { status: 504 });
    }
  })());
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "build-info" && event.source) {
    event.source.postMessage({ type: "build-info", version: VERSION, build: BUILD, cache: CACHE });
  }
});
