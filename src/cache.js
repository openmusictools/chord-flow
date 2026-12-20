import {validRhythm,rhythmVersion} from './rhythm.js'
// Bump only for changes to inference, preprocessing, or raw output semantics.
export const version = 'lv-91f77c5f-onnx-30ca3b29-pcm-v1'
const pending = new Map()
const owners = new Map()
function request(req) {
  return new Promise((resolve,reject)=>{
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
async function database(action) {
  const open=indexedDB.open('chord-flow',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('analysis')
  const db=await request(open)
  try {return await action(db)} finally {db.close()}
}
function valid(rows){
  return Array.isArray(rows) && rows.length>0 && rows.every((row,i)=>
    Array.isArray(row) && row.length===3 && row[0]===(i?rows[i-1][1]:0) &&
    Number.isFinite(row[1]) && row[1]>row[0] && typeof row[2]==='string' && row[2].trim())
}
function write(db,action,signal){
  signal?.throwIfAborted()
  const tx=db.transaction('analysis','readwrite',{durability:'strict'})
  const abort=()=>{try{tx.abort()}catch{/* already committed */}}
  signal?.addEventListener('abort',abort)
  return new Promise((resolve,reject)=>{
    tx.oncomplete=resolve
    tx.onabort=()=>reject(signal?.reason||tx.error)
    action(tx.objectStore('analysis'))
  }).finally(()=>signal?.removeEventListener('abort',abort))
}
export const clearCache=()=>database(db=>write(db,s=>s.clear()))
export const cacheCount=()=>database(db=>request(db.transaction('analysis').objectStore('analysis').count()))
export async function lookup(bytes, analyze, engine=version,signal) {
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  const key=engine+':'+Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('')
  const r=await cachedResult(key,analyze,valid,signal)
  return {...r,chords:r.value}
}
export function lookupRhythm(chordKey,analyze,signal,compact=false){
  const digest=chordKey.slice(chordKey.lastIndexOf(':')+1)
  return cachedResult((compact?rhythmVersion+"-window-400-80":rhythmVersion)+':'+digest,analyze,validRhythm,signal)
}
async function cachedResult(key,analyze,validate,signal){
  signal?.throwIfAborted()
  if(owners.get(key)?.aborted){pending.delete(key);owners.delete(key)}
  if(!pending.has(key)){
    const run=async()=>{
      let cached,storageError
      try{cached=await database(db=>request(db.transaction('analysis').objectStore('analysis').get(key)))}
      catch(e){storageError=String(e)}
      signal?.throwIfAborted()
      if(validate(cached))return {key,value:cached,cached:true}
      const value=await analyze()
      signal?.throwIfAborted()
      if(!validate(value))throw Error('תוצאת ניתוח לא תקינה')
      try{await database(db=>write(db,s=>s.put(value,key),signal))}
      catch(e){signal?.throwIfAborted();storageError=String(e)}
      return {key,value,cached:false,storageError}
    }
    const result=navigator.locks?navigator.locks.request(key,signal?{signal}:{},run):run()
    owners.set(key,signal)
    const task=result.finally(()=>{if(pending.get(key)===task){pending.delete(key);owners.delete(key)}})
    pending.set(key,task)
  }
  return structuredClone(await pending.get(key))
}
