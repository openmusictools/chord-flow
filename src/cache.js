// Bump only for changes to inference, preprocessing, or raw output semantics.
export const version = 'lv-91f77c5f-onnx-30ca3b29-pcm-v1'
const pending = new Map()
function request(req) {
  return new Promise((resolve,reject)=>{
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
async function stored(key, analyze) {
  const open=indexedDB.open('chord-flow',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('analysis')
  const db=await request(open)
  try {
    const cached=await request(db.transaction('analysis').objectStore('analysis').get(key))
    if(cached) return {key, chords:cached, cached:true}
    const chords=await analyze()
    if(!Array.isArray(chords)||!chords.length||!chords.every(([a,b,c])=>Number.isFinite(a)&&a>=0&&Number.isFinite(b)&&b>a&&typeof c==='string'&&c.length)) throw Error('תוצאת ניתוח לא תקינה')
    const tx=db.transaction('analysis','readwrite',{durability:'strict'})
    tx.objectStore('analysis').put(chords,key)
    await new Promise((resolve,reject)=>{
      tx.oncomplete=resolve
      tx.onabort=()=>reject(tx.error)
    })
    return {key,chords,cached:false}
  } finally { db.close() }
}
export async function lookup(bytes, analyze, engine=version) {
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  const key=engine+':'+Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('')
  if(!pending.has(key)){
    const run=()=>stored(key,analyze)
    const result=navigator.locks?navigator.locks.request(key,run):run()
    pending.set(key,result.finally(()=>pending.delete(key)))
  }
  return structuredClone(await pending.get(key))
}
