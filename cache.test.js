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
