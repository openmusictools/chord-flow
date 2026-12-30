import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {owner,high,record,result} from './src/quiz.js'
import {exportLibrary,importLibrary,version} from './src/cache.js'
import {serialize} from './src/export.ts'
test('a beat straddling a question belongs to the dominant segment',()=>{
 const rows=[[0,.7,'C'],[.7,2,'D'],[2,3,'C']]
 assert.equal(owner(rows,0,1,'C'),0)
 assert.equal(owner(rows,2,3,'C'),2)
 assert.equal(result(2,4),50)
 assert.equal(result(0,0),null)
})
test('personal records are opt-in and restore only higher scores',async()=>{
 const store=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}})
 const digest='a'.repeat(64),data=[[0,1,'C:maj']]
 await importLibrary({format:'flow-1',songs:[{digest,name:'a',units:[{engine:version,version:1,data}]}]})
 record(digest,0)
 assert.equal(high(digest),0)
 record(digest,75)
 assert.ok(!('bestScore' in (await exportLibrary()).songs[0]))
 const doc=await exportLibrary(true)
 assert.equal(doc.songs[0].bestScore,75)
 store.clear()
 await importLibrary(doc)
 assert.equal(high(digest),75)
 record(digest,90)
 await importLibrary(doc)
 assert.equal(high(digest),90)
 doc.songs[0].bestScore=101
 await assert.rejects(importLibrary(doc))
 assert.equal(JSON.parse(serialize('json','a',data,0,false)).bestScore,undefined)
 assert.equal(JSON.parse(serialize('json','a',data,0,false,null,{},75)).bestScore,75)
})
