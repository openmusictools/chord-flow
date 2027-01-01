// The web packaging script prepends the content revision and relative file list.
const prefix='chord-flow:'+self.registration.scope+':'
const name=prefix+revision
const urls=new Set(files.map(file=>new URL(file,self.registration.scope).href))
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(name)
    const optional=new Set(files.filter(path=>/^guides\/[^/]+\.mp4$/i.test(path))
      .map(path=>new URL(path,self.registration.scope).href))
    const required=[...urls].filter(url=>!optional.has(url))
    await cache.addAll(required.map(url=>new Request(url,{cache:'reload'})))
    // A blocked guide must not prevent activation or cancel another guide.
    await Promise.allSettled([...optional].map(async url=>{
      const controller=new AbortController()
      const timeout=setTimeout(()=>controller.abort(),30000)
      try{await cache.add(new Request(url,{cache:'reload',signal:controller.signal}))}
      finally{clearTimeout(timeout)}
    }))
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith(prefix)&&key!==name)await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return
  const url=new URL(event.request.url)
  url.search=''
  if(url.href===self.registration.scope)url.pathname+='index.html'
  if(!urls.has(url.href))return
  event.respondWith(caches.open(name).then(async cache=>
    await cache.match(url.href)||fetch(event.request)))
})
