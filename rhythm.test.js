import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {lookup,lookupRhythm} from './src/cache.js'
import {activeIndex,rhythmGrid,validRhythm} from './src/rhythm.js'
const beats=Array.from({length:24},(_,i)=>i/2)
const raw={beats,downbeats:[0,2,4,6,8,10],duration:12}
test('120 BPM, triple and quadruple meter, offset and terminal peak',()=>{
 assert.deepEqual(rhythmGrid(raw).bars,raw.downbeats)
 const triple=rhythmGrid({...raw,downbeats:[.5,2,3.5,5,6.5,8,9.5,11]})
 assert.equal(triple.meter,3)
 assert.equal(triple.bpm,120)
 assert.equal(triple.bars[0],.5)
 assert.equal(activeIndex(triple.bars,.49),-1)
 assert.equal(activeIndex(triple.bars,2),1)
 assert.equal(rhythmGrid(raw,4,6).bars[0],1)
 assert.equal(rhythmGrid({...raw,beats:[...beats,11.98]}).bars.length,6)
})
test('rest and incomplete meter evidence',()=>{
 assert.equal(rhythmGrid({duration:8,beats:[],downbeats:[]}).bpm,null)
 assert.equal(rhythmGrid({...raw,downbeats:[0]}).meter,0)
 assert.equal(validRhythm({...raw,downbeats:[.2]}),false)
 assert.equal(validRhythm({...raw,beats:[1,1]}),false)
})
test('existing chord cache gets rhythm independently and survives cancellation',async()=>{
 const bytes=new Uint8Array([11])
 const saved=await lookup(bytes,async()=>[[0,12,'C']])
 const abort=new AbortController()
 await assert.rejects(lookupRhythm(saved.key,async()=>{abort.abort();return raw},abort.signal))
 assert.equal((await lookup(bytes,assert.fail)).cached,true)
 let calls=0
 const run=()=>lookupRhythm(saved.key,async()=>{calls++;return raw})
 await Promise.all([run(),run()])
 assert.equal(calls,1)
 assert.equal((await lookupRhythm('updated:'+saved.key.split(':')[1],assert.fail)).cached,true)
})

import {beatSpan} from './src/rhythm.js'
test('local tempo, pickups and rounded beat durations',()=>{
 assert.equal(beatSpan([1,1.5,2,3,4],1,3),3)
 assert.equal(beatSpan([1,1.5,2,3,4],1.25,3),3)
 assert.equal(beatSpan([1,1.5,2,3,4],1.25,1.4),0)
 assert.equal(beatSpan([1,1.5],0,.5),null)
 assert.equal(beatSpan([],0,9),null)
})
test('windowed retry never replaces full rhythm',async()=>{
 const a=await lookupRhythm('test:separate',async()=>raw,undefined,true)
 const b=await lookupRhythm('test:separate',async()=>raw)
 assert.notEqual(a.key,b.key)
 assert.equal(b.cached,false)
})
test('meter survives an early outlier, equal evidence remains unknown',()=>{
 const grid=rhythmGrid({...raw,downbeats:[.5,2,4,6,8,10]})
 assert.equal(grid.meter,4)
 assert.deepEqual(grid.bars,[0,2,4,6,8,10])
 assert.equal(rhythmGrid({...raw,downbeats:[0,1.5,3.5]}).meter,0)
})

import {beatCells,degree} from './src/rhythm.js'
test('sum identical chord spans inside each beat, independently of measures',()=>{
 const rows=[[0,.25,'C'],[.25,.7,'D'],[.7,1.1,'C'],[1.1,1.8,'G'],[1.8,2,'D']]
 assert.deepEqual(beatCells(rows,{beats:[0,1],duration:2}).map(x=>x.c),['C','G'])
 assert.equal(beatCells(rows,null).length,5)
 assert.equal(degree('Am',9),'I')
 assert.equal(degree('Am',4),'V')
 assert.equal(degree('C',8),'V#')
 assert.equal(degree('F',8),'III♭')
 assert.equal(degree('Am',10),'I#')
 assert.equal(degree('—',0),'')
})
