// Retire legacy offline caches: never cache API responses or private pages.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('nova-ui-'))await caches.delete(key);await self.clients.claim();})()));
