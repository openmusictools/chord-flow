import test from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import {mainChords,trackPlayback,previewMeter} from './src/preview.js'
import {lookup,lookupRhythm,savedRhythm,savedSong,version} from './src/cache.js'

test('only playback on the current file retains its estimate, including after pause',()=>{
 const p=Object.assign(new EventTarget(),{paused:true})
 const controller=new AbortController()
 const guard=trackPlayback(p,controller.signal)
 assert.equal(guard.retain('Am'),'')
 p.paused=false;p.dispatchEvent(new Event('play'))
 p.paused=true;p.dispatchEvent(new Event('pause'))
 assert.equal(guard.retain('Am'),'Am')
 assert.equal(guard.retain('—'),'')
 controller.abort()
 assert.equal(guard.retain('Am'),'')
 const second=trackPlayback(p,new AbortController().signal)
 assert.equal(second.retain('G'),'')
 second.stop()
 p.dispatchEvent(new Event('play'))
 assert.equal(second.retain('G'),'')
})
test('longest combined duration wins and silent portions are excluded',()=>{
 const rows=[[0,1,'C'],[1,6,'G'],[6,7,'C'],[7,20,'N']]
 assert.deepEqual(mainChords(rows),['G','C'])
 assert.equal(mainChords(Array.from({length:10},(_,i)=>[i,i+1,String(i)])).length,6)
})
test('only show a usable meter from the same saved analysis',async()=>{
 const digest='a'.repeat(64), key=version+':'+digest
 const raw={duration:16,beats:Array.from({length:32},(_,i)=>i*.5),downbeats:[0,2,4,6,8,10,12,14]}
 assert.equal(previewMeter(null),'')
 assert.equal(previewMeter({duration:1,beats:[],downbeats:[]}),'')
 await lookupRhythm(key,async()=>raw)
 assert.equal(await savedRhythm('b'.repeat(64)),null)
 assert.equal(await savedRhythm(digest,true),null)
 const existing=await savedRhythm(digest)
 assert.match(previewMeter(existing),/^4/)
 assert.doesNotMatch(previewMeter(existing),/BPM/)
 let partial
 await savedSong(digest,(hasChords,r)=>{partial=[hasChords,r]})
 assert.deepEqual(partial,[false,existing])
 let calls=0
 const compute=async id=>{calls++;assert.equal(id,digest);return [[0,16,'C:maj']]}
 await lookup(digest,compute)
 await lookup(digest,compute)
 assert.equal(calls,1)
 assert.ok(await savedSong(digest,()=>assert.fail('complete results need no preview')))
})
