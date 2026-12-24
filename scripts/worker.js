const prefix = "ghanchi-shell:" + self.registration.scope + ":";
const version = prefix + "BUILD_ID";
const files = ["BUILD_FILES"];
const urls = new Set(files.map(path => new URL(path, self.registration.scope).href));

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type:"window", includeUncontrolled:true }).then(windows => {
    const app = windows.find(client => client.url.startsWith(self.registration.scope));
    return app ? app.focus() : self.clients.openWindow(self.registration.scope);
  }));
});

self.addEventListener("install", event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(files)));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.hash = "";
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    const base = new URL(self.registration.scope).pathname;
    if (url.pathname !== base && url.pathname !== base + "index.html") return;
    url.pathname = base + "index.html";
    url.search = "";
  }
  if (!urls.has(url.href)) return;
  event.respondWith(caches.open(version).then(async cache => {
    const cached = await cache.match(url.href);
    if (request.mode !== "navigate") return cached || fetch(request);
    return fetch(request).catch(() => cached);
  }));
});
