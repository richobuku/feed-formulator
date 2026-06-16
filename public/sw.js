const CACHE = "hnf-v2";
const APP_SHELL = ["/", "/ingredients", "/formulate", "/nirs", "/verify"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const { method, url } = e.request;
  if (method !== "GET") return;

  if (url.includes("/api/")) {
    e.respondWith(
      fetch(e.request).catch(
        () =>
          new Response(JSON.stringify({ error: "You are offline. Connect to the internet to calculate formulas." }), {
            headers: { "Content-Type": "application/json" },
          })
      )
    );
    return;
  }

  // Stale-while-revalidate for all other GET requests
  e.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(e.request).then((cached) => {
        const fresh = fetch(e.request).then((res) => {
          if (res.ok) cache.put(e.request, res.clone());
          return res;
        });
        return cached || fresh;
      })
    )
  );
});
