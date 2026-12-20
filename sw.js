// Retire the former root-scoped offline worker. The new worker lives in app/.
self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim()
  for(const key of await caches.keys()){
    if(key.startsWith('chord-flow:'+self.registration.scope+':'))await caches.delete(key)
  }
  await self.registration.unregister()
  for(const page of await self.clients.matchAll({type:'window'})){
    if(page.url===self.registration.scope)await page.navigate(page.url)
  }
})()))
