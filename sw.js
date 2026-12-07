// Service worker: app dibuka serta-merta dari cache (boleh guna offline),
// dan fail app dikemas kini di belakang tabir bila ada internet.
// Butang Segarkan dalam app memaksa semakan versi baharu serta-merta.
const VERSION = "penulisan-v23-snapshot1";
const FILES = ["./", "./index.html", "./manifest.json", "./fx.js", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  // Jangan cache panggilan API Supabase; hanya fail app dan skrip supabase-js dari CDN.
  const same = u.origin === location.origin;
  if (!same && u.hostname !== "cdn.jsdelivr.net") return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit && !same) return hit; // skrip CDN berversi tetap
    const net = fetch(e.request).then((res) => {
      if (res && (res.ok || res.type === "opaque")) c.put(e.request, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || (await c.match("./index.html")) || Response.error();
  })());
});

// Dari butang Segarkan: ambil fail terkini, beritahu app kalau index.html berubah.
self.addEventListener("message", (e) => {
  if (e.data !== "refresh") return;
  const port = e.ports && e.ports[0];
  e.waitUntil((async () => {
    let changed = false;
    try {
      const c = await caches.open(VERSION);
      for (const f of ["./index.html", "./", "./manifest.json", "./fx.js"]) {
        const res = await fetch(f, { cache: "reload" });
        if (!res.ok) continue;
        if (f === "./index.html") {
          const old = await c.match(f);
          if (!old || (await old.clone().text()) !== (await res.clone().text())) changed = true;
        }
        await c.put(f, res);
      }
    } catch (err) {
      if (port) port.postMessage({ error: true });
      return;
    }
    if (port) port.postMessage({ changed });
  })());
});
