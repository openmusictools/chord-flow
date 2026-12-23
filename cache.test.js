import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {lookup} from './src/cache.js'
test('identical files share a run, edits stay separate, version and content invalidate',async()=>{
 let calls=0
 const run=async()=>{calls++;return [[0,1,'C']]}
 const files=['שיר','copy'].map(name=>new File(['same'],name))
 const [a,b]=await Promise.all(files.map(async f=>lookup(await f.arrayBuffer(),run)))
 a.chords[0][2]='D'
 assert.equal(b.chords[0][2],'C')
 const bytes=await files[0].arrayBuffer()
 const saved=await lookup(bytes,run)
 assert.equal(saved.cached,true)
 assert.equal(saved.chords[0][2],'C')
 assert.equal(calls,1)
 await lookup(bytes,run,'v2')
 await lookup(new Uint8Array([1]),run)
 assert.equal(calls,3)
})
test('failed or incomplete analysis is retryable',async()=>{
 const bytes=new Uint8Array([2])
 await assert.rejects(lookup(bytes,async()=>{throw Error('cancel')}))
 await assert.rejects(lookup(bytes,async()=>[]))
 assert.equal((await lookup(bytes,async()=>[[0,1,'N']])).cached,false)
})
import {clearCache,cacheCount} from './src/cache.js'
test('cancelled and discontinuous results never persist, clearing permits retry',async()=>{
 await clearCache()
 const bytes=new Uint8Array([9])
 const controller=new AbortController()
 const rows=[[0,1,'C']]
 await assert.rejects(lookup(bytes,async()=>{controller.abort();return rows},undefined,controller.signal),{name:'AbortError'})
 for(const bad of [[null],[[0,1,' ']],[[1,2,'C']],[...rows,[2,3,'D']],[...rows,[0,2,'D']]]){
   await assert.rejects(lookup(bytes,async()=>bad))
 }
 assert.equal(await cacheCount(),0)
 await lookup(bytes,async()=>rows)
 assert.equal(await cacheCount(),1)
 await clearCache()
 assert.equal((await lookup(bytes,async()=>rows)).cached,false)
})

test('a reselected file does not inherit a cancelled analysis',async()=>{
 const controller=new AbortController()
 const bytes=new Uint8Array([62])
 let resume,started
 const ready=new Promise(resolve=>started=resolve)
 const slow=lookup(bytes,()=>new Promise(resolve=>{resume=resolve;started()}),undefined,controller.signal)
 await ready
 controller.abort()
 const retry=lookup(bytes,async()=>[[0,1,'Am']])
 resume([[0,1,'C']])
 await assert.rejects(slow,{name:'AbortError'})
 assert.equal((await retry).chords[0][2],'Am')
})
test('unavailable storage does not discard computed chords',async()=>{
 const old=globalThis.indexedDB
 try{
  globalThis.indexedDB={open(){throw Error('storage unavailable')}}
  const value=await lookup(new Uint8Array([63]),async()=>[[0,1,'D']])
  assert.match(value.storageError,/storage unavailable/)
  assert.equal(value.chords[0][2],'D')
 }finally{globalThis.indexedDB=old}
})

import {associate, library, exportLibrary, importLibrary} from './src/cache.js'
test('native SHA-256 shares cache with web bytes, keeps binary model data and never exports paths',async()=>{
 await clearCache()
 const bytes=new TextEncoder().encode('same bytes')
 const digest=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex')
 const rows=Object.assign([[0,1,'C:maj']],{detail:{frames:1,probabilities:{bass:Float32Array.of(.25,.75)}}})
 const initial=await lookup(bytes,async()=>rows)
 const second=await lookup(digest,async()=>{throw Error('unexpected native reanalysis')})
 assert.equal(second.key,initial.key)
 assert.deepEqual(second.chords.detail,rows.detail)
 for(const path of ['content://music/priv1','C:/priv2/song.wav']){
  await associate(initial.key,{name:'song.wav',source:{path}})
 }
 assert.equal((await library())[0].paths.length,2)
 const json=JSON.stringify(await exportLibrary())
 assert(!json.includes('priv1')&&!json.includes('priv2'))
 await clearCache()
 await importLibrary(JSON.parse(json))
 assert.deepEqual((await library())[0].paths,[])
 assert.equal((await lookup(bytes,async()=>[])).cached,true)
})
test('explicit details refresh leaves an older cache usable after interruption',async()=>{
 const bytes=new Uint8Array([77])
 const basic=await lookup(bytes,async()=>[[0,1,'C']])
 await assert.rejects(lookup(bytes,async()=>{throw Error('cancel')},undefined,undefined,true))
 assert.deepEqual((await lookup(bytes,assert.fail)).chords,basic.chords)
 const fresh=await lookup(bytes,async()=>Object.assign([[0,1,'C']],{detail:{frames:43}}),undefined,undefined,true)
 assert.equal(fresh.chords.detail.frames,43)
 assert.equal((await lookup(bytes,assert.fail,undefined,undefined,true)).cached,true)
})

import {acceptNightResult,lookupRhythm as nightRhythm} from './src/cache.js'
test('offline native job is reusable after wake without another inference',async()=>{
 await clearCache()
 const digest='f'.repeat(64)
 await acceptNightResult(digest,{name:'לילה.wav',path:'content://night/2'},{rhythmVersion:2,accents:Array(24).fill(0),chords:[[0,2,'A:min']],beats:[0,.5,1,1.5],downbeats:[0],duration:2})
 const hit=await lookup(digest,assert.fail)
 assert.equal(hit.cached,true)
 assert.equal((await nightRhythm(hit.key,assert.fail)).cached,true)
 assert.deepEqual((await library())[0].paths,['content://night/2'])
})

import {legacyRhythmVersion,rhythmVersion} from './src/rhythm.js'
import {version,savedSong} from './src/cache.js'
test('dev8 library reuses chords and upgrades rhythm once, without losing old backup on failure',async()=>{
 await clearCache()
 const digest='e'.repeat(64)
 const old={duration:2,beats:[0,.5,1,1.5],downbeats:[0]}
 await importLibrary({format:'flow-1',songs:[{digest,name:'song.wav',units:[
  {engine:version,version:1,data:[[0,2,'G:maj']]},
  {engine:legacyRhythmVersion,version:1,data:old}
 ]}]})
 assert.equal(await savedSong(digest),null)
 const hit=await lookup(digest,assert.fail)
 assert.equal(hit.cached,true)
 await assert.rejects(nightRhythm(hit.key,async()=>{throw Error('interrupted')}))
 assert.equal((await exportLibrary()).songs[0].units[1].engine,legacyRhythmVersion)
 const updated={...old,accents:Array(24).fill(12)}
 assert.equal((await nightRhythm(hit.key,async()=>updated)).cached,false)
 assert.equal((await nightRhythm(hit.key,assert.fail)).cached,true)
 assert.deepEqual((await savedSong(digest)).raw.accents,updated.accents)
 assert.deepEqual((await exportLibrary()).songs[0].units.map(x=>x.engine),[version,rhythmVersion])
})

test('stale native queue events cannot suppress a new rhythm analysis',async()=>{
 await clearCache()
 const digest='a'.repeat(64)
 const source={name:'intro.wav',path:'content://test/1'}
 const data={duration:2,beats:[0,.5,1,1.5],downbeats:[0],chords:[[0,2,'C:maj']]}
 await acceptNightResult(digest,source,data)
 assert.equal(await savedSong(digest),null)
 assert((await lookup(digest,assert.fail)).cached)
 const current={...data,accents:Array(24).fill(51),rhythmVersion:2}
 await acceptNightResult(digest,source,current)
 assert.deepEqual((await savedSong(digest)).raw.accents,current.accents)
 await acceptNightResult(digest,source,data)
 assert.deepEqual((await savedSong(digest)).raw.accents,current.accents)
})
