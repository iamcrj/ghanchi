// Replace the old Pages offline worker without caching any new pages.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil((async()=>{
  const prefix = "ghanchi-shell:" + self.registration.scope + ":";
  for (const name of await caches.keys()) if (name.startsWith(prefix)) await caches.delete(name);
  await self.clients.claim();
  await self.registration.unregister();
})()));
