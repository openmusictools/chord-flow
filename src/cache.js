import {validScore,high,record} from './quiz.js'
import {keys as tonalKeys} from './preference.js'
import {validRhythm,rhythmVersion,legacyRhythmVersion} from './rhythm.js'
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
export async function lookup(bytes, analyze, engine=version,signal,refresh=false) {
  const digest=typeof bytes==='string'&&/^[0-9a-f]{64}$/.test(bytes)?bytes:
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
  const key=engine+':'+digest
  const r=await cachedResult(key,()=>analyze(digest),valid,signal,refresh)
  return {...r,chords:r.value}
}
export function lookupRhythm(chordKey,analyze,signal,compact=false,refresh=false){
  const digest=chordKey.slice(chordKey.lastIndexOf(':')+1)
  return cachedResult((compact?rhythmVersion+"-window-400-80":rhythmVersion)+':'+digest,analyze,validRhythm,signal,refresh)
}
async function cachedResult(key,analyze,validate,signal,refresh){
  signal?.throwIfAborted()
  if(owners.get(key)?.aborted){pending.delete(key);owners.delete(key)}
  if(!pending.has(key)){
    const run=async()=>{
      let cached,storageError
      try{cached=await database(db=>request(db.transaction('analysis').objectStore('analysis').get(key)))}
      catch(e){storageError=String(e)}
      signal?.throwIfAborted()
      cached=unpack(cached)
      if(validate(cached)&&(!refresh||(cached.detail&&(Array.isArray(cached)||cached.accents))))return {key,value:cached,cached:true}
      const value=await analyze()
      signal?.throwIfAborted()
      if(!validate(value))throw Error('תוצאת ניתוח לא תקינה')
      try{await database(db=>write(db,s=>s.put(pack(value),key),signal))}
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

// IndexedDB keeps typed arrays as binary. Frame boundaries are shared between
// adjacent chords, so only end times and dictionary indices are needed.
export function pack(value){
 if(Array.isArray(value)){
  const dictionary=[...new Set(value.map(r=>r[2]))]
  const ids=new Map(dictionary.map((c,i)=>[c,i]))
  return {v:1,detail:value.detail,type:'chords',dictionary,ends:Float64Array.from(value,r=>r[1]),ids:Uint16Array.from(value,r=>ids.get(r[2]))}
 }
 return {v:1,detail:value.detail,type:'rhythm',...(value.accents?{accents:Uint32Array.from(value.accents)}:{}),duration:value.duration,beats:Float64Array.from(value.beats),downbeats:Float64Array.from(value.downbeats)}
}
export function unpack(r){
 if(r?.v!==1)return r
 if(r.type==='chords')return Object.assign(Array.from(r.ends,(end,i)=>[i?r.ends[i-1]:0,end,r.dictionary[r.ids[i]]]),r.detail?{detail:r.detail}:{})
 return {...(r.detail?{detail:r.detail}:{}),...(r.accents?{accents:Array.from(r.accents)}:{}),duration:r.duration,beats:Array.from(r.beats),downbeats:Array.from(r.downbeats)}
}
export async function associate(key,file){
 const digest=key.split(':').pop()
 const id='file:'+digest
 await database(db=>write(db,s=>{
  const req=s.get(id)
  req.onsuccess=()=>{
   const info=req.result??{paths:[]}
   info.name=file.name.split(/[\\/]/).pop()
   if(file.source?.path&&!info.paths.includes(file.source.path))info.paths.push(file.source.path)
   s.put(info,id)
  }
 }))
}
const read=(db,k)=>request(db.transaction('analysis').objectStore('analysis').get(k))
export async function library(){
 return database(async db=>{
  const keys=await request(db.transaction('analysis').objectStore('analysis').getAllKeys())
  const digests=new Set(keys.filter(k=>!k.startsWith('file:')).map(k=>k.split(':').pop()))
  return Promise.all([...digests].map(async digest=>({digest,paths:[],name:digest.slice(0,12),...await read(db,'file:'+digest)})))
 })
}
// Keep legacy backups importable. Lookups only use the current rhythm key.
const engines=[version,'lv-window-400-80-v1',rhythmVersion,rhythmVersion+'-window-400-80',legacyRhythmVersion,legacyRhythmVersion+'-window-400-80']
// Only portable per-song preferences are restored from old and new backups.
export function songSettings({source,words,piano,guitar}={}){
 return {source,words,piano,guitar}
}
export async function exportLibrary(includeScores=false){
 const list=await library()
 return database(async db=>({format:'flow-1',songs:await Promise.all(list.map(async({digest,name})=>{
  const units=[]
  for(const engine of engines){
   if(engine.startsWith(legacyRhythmVersion)&&units.some(u=>u.engine===engine.replace(legacyRhythmVersion,rhythmVersion)))continue
   const value=await read(db,engine+':'+digest)
   if(value){
    const data=unpack(value)
    delete data.detail
    units.push({engine,version:1,data})
   }
  }
  const extras={}
  for(const prefix of ['flow2:','beat-edits:']){
   try{
    const value=JSON.parse(globalThis.localStorage?.getItem(prefix+digest)||'null')
    if(value)extras[prefix]=prefix==='flow2:'?songSettings(value):value
   }catch{}
  }
  return {digest,name,units,...(includeScores&&high(digest)!=null?{bestScore:high(digest)}:{}),...(Object.keys(extras).length?{extras}:{})}
 }))}))
}
export async function importLibrary(doc){
 const invalid=()=>{throw Error('קובץ ניתוחים לא תקין או גרסה לא נתמכת')}
 if(doc?.format!=='flow-1'||!Array.isArray(doc.songs))invalid()
 const entries=[],personal=[],scores=[]
 for(const {digest,name,units,extras,bestScore} of doc.songs){
  if(bestScore!==undefined){
   if(!validScore(bestScore))invalid()
   scores.push([digest,bestScore])
  }
  const sec=t=>Number.isFinite(t)&&t>=0
  const song=extras?.['flow2:'],edits=extras?.['beat-edits:']
  if(song){
   if(typeof song!=='object'||Array.isArray(song))invalid()
   const {source,words,piano,guitar}=songSettings(song)
   if(source!==undefined&&!tonalKeys.includes(source))invalid()
   if([piano,guitar].some(n=>n!==undefined&&(!Number.isInteger(n)||Math.abs(n)>12)))invalid()
   if(words!==undefined&&(!words||typeof words!=='object'||Array.isArray(words)||Object.entries(words).some(([k,v])=>!/^\d+$/.test(k)||typeof v!=='string')))invalid()
   personal.push(['flow2:'+digest,songSettings(song)])
  }
  if(edits){
   if(!Array.isArray(edits)||edits.some(r=>!Array.isArray(r)||r.length!==3||!sec(r[0])||!sec(r[1])||r[0]>=r[1]||typeof r[2]!=='string'||!/^[-A-Za-z0-9:#/(),+*.]{1,64}$/.test(r[2])))invalid()
   personal.push(['beat-edits:'+digest,edits])
  }
  if(!/^[a-f0-9]{64}$/.test(digest)||typeof name!=='string'||!Array.isArray(units)||!units.length)invalid()
  for(const unit of units){
   const i=engines.indexOf(unit.engine)
   if(i<0||unit.version!==1)invalid()
   if(i<2){
    if(!valid(unit.data)||unit.data.length>100000||unit.data.some(row=>!/^[-A-Za-z0-9:#/(),+*.]{1,64}$/.test(row[2])))invalid()
   }else if(!validRhythm(unit.data)||unit.data.beats.length>100000)invalid()
   entries.push([unit.engine+':'+digest,pack(unit.data)])
  }
  entries.push(['file:'+digest,{paths:[],name:name.split(/[\\/]/).pop().slice(0,255)}])
 }
 await database(db=>write(db,s=>{
  for(const [key,data] of entries){
   const req=s.get(key)
   req.onsuccess=()=>{if(!req.result)s.put(data,key)}
  }
 }))
 for(const [digest,score] of scores)record(digest,score)
 for(const [k,v] of personal){
  if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(v))
 }
}

// Persist the native service's completed work under the same content key.
// A previous full result (including frame-level output) always wins.
export async function acceptNightResult(digest,source,value){
 if(!/^[0-9a-f]{64}$/.test(digest)||!valid(value.chords))throw Error('Invalid native result')
 attachNativeDetails(digest,value)
 const units=[{engine:version,version:1,data:value.chords}]
 if(value.beats&&value.rhythmVersion===2&&value.accents){
  const {beats,downbeats,duration}=value
  units.push({engine:rhythmVersion,version:1,data:{beats,downbeats,duration,accents:value.accents,detail:value.detail}})
 }
 await importLibrary({format:'flow-1',songs:[{digest,name:source.name,units}]})
 await associate(version+':'+digest,{name:source.name,source})
}

// Read only an existing, matching analysis. Never start a rhythm job for a preview.
export async function savedRhythm(digest,compact=false){
 const engine=compact?rhythmVersion+'-window-400-80':rhythmVersion
 return database(async db=>{
  const raw=unpack(await read(db,engine+':'+digest))
  return validRhythm(raw)?raw:null
 })
}

export async function savedSong(digest,partial=undefined){
 const key=version+':'+digest
 return database(async db=>{
  const rows=unpack(await read(db,key))
  const raw=unpack(await read(db,rhythmVersion+':'+digest))
  if(valid(rows)&&validRhythm(raw))return {rows,raw,key}
  if(partial)partial(valid(rows),validRhythm(raw)?raw:null)
  return null
 })
}

export function attachNativeDetails(hash,value){
 if(!value.frames)return
 const frames=value.frames,seconds=512/22050
 value.chords.detail={native:hash,frames,frameDurationSeconds:seconds,durationSeconds:value.duration,
  analyzedDurationSeconds:frames*seconds,sampleRate:22050,tuning:value.tuning,dictionary:'submission'}
 if(value.beatFrames)value.detail={native:hash,frames:value.beatFrames,fps:50,durationSeconds:value.duration}
}
