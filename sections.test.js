import test from 'node:test'
import assert from 'node:assert/strict'
import {measures,linesOf,rhythmGrid,meterAt} from './src/rhythm.js'
import {voicing,fingering} from './src/voicing.js'
import {serialize} from './src/export.ts'
test('the same transpose applies to the whole song, including the last bars',()=>{
 const rows=[[0,16,'A:min'],[16,32,'B:min']]
 const doc=JSON.parse(serialize('json','song',rows,2,false,{bars:[0,16]},{source:'Am'}))
 assert.equal(doc.key,'Bm')
 assert.deepEqual(doc.displayed,[[0,16,'Bm'],[16,32,'C#m']])
 assert.match(serialize('csv','test',rows,0,false),/16,32,"Bm"/)
})
test('stable meter changes preserve whole bars and manual override wins',()=>{
 const raw={duration:22,beats:Array.from({length:22},(_,i)=>i),downbeats:[0,4,8,12,15,18,21]}
 const grid=rhythmGrid(raw)
 assert.deepEqual(grid.bars,raw.downbeats)
 assert.equal(meterAt(grid.runs,11).meter,4)
 assert.equal(meterAt(grid.runs,12).meter,3)
 assert.deepEqual(linesOf(measures(grid,22),8).map(l=>l.length),[8,7,7])
 assert.equal(rhythmGrid(raw,4).runs.length,0)
})
test('bass is the lowest note on either instrument',()=>{
 assert.deepEqual(voicing('C/E'),[4,7,12])
 const [f]=fingering('C/E')
 assert.equal(Math.min(...f.map((v,i)=>v<0?Infinity:v+[40,45,50,55,59,64][i]))%12,4)
})
import 'fake-indexeddb/auto'
import {exportLibrary,importLibrary,version} from './src/cache.js'
test('backups restore personal changes without overwriting local choices',async()=>{
 const map=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}})
 const digest='a'.repeat(64),key='flow2:'+digest
 const song={source:'Am',piano:2,guitar:-1,words:{0:'בדיקה'},align:true,changes:[{time:2,key:'Bm'}]}
 const extras={'flow2:':song,'beat-edits:':[[0,1,'A:min']]}
 await importLibrary({format:'flow-1',songs:[{digest,name:'a',units:[{engine:version,version:1,data:[[0,1,'C:maj']]}],extras}]})
 const clean={source:song.source,piano:2,guitar:-1,words:song.words}
 assert.deepEqual(JSON.parse(map.get(key)),clean)
 map.set(key,JSON.stringify(song))
 assert.deepEqual((await exportLibrary()).songs[0].extras,{...extras,'flow2:':clean})
 map.set(key,'{}')
 const doc=await exportLibrary()
 doc.songs[0].extras=extras
 await importLibrary(doc)
 assert.equal(map.get(key),'{}')
 song.source='bad'
 await assert.rejects(importLibrary(doc))
})
import {stableUpdate,releases} from './src/releases.js'
test('missed downbeat preserves the meter change across two short runs',()=>{
 const raw={duration:36,beats:Array.from({length:36},(_,i)=>i),downbeats:[0,4,8,16,20,24,27,30,33]}
 assert.deepEqual(rhythmGrid(raw).bars,[0,4,8,12,16,20,24,27,30,33])
})
test('release check filters prereleases, old versions and external links',()=>{
 const data={tag_name:'v2.0.0',assets:[{name:'app.apk',browser_download_url:'https://example.org/app.apk'}]}
 const test=version=>stableUpdate(data,version,'android')
 assert.equal(test('2.0.0-beta.5').newer,true)
 assert.equal(test('2.0.1').newer,false)
 assert.equal(test('2.0.0').direct,false)
 data.assets[0].browser_download_url=releases+'/download/v2.0.0/app.apk'
 assert.equal(test('1.0.0').direct,true)
 data.prerelease=true
 assert.throws(()=>test('1.0.0'))
})
