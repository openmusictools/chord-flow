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
