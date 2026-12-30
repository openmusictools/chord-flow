import assert from 'node:assert/strict'
import {chroma,predict} from './src/quick.js'
import shapes from './src/shapes.json' with {type:'json'}
assert.deepEqual(predict(chroma(new Float32Array(22050))),[])
for(const [third,quality] of [[3,'min'],[4,'maj']]){
 const pcm=Float32Array.from({length:22050},(_,i)=>[0,third,7].reduce((x,k)=>x+Math.sin(i/22050*2*Math.PI*220*2**(k/12)),0))
 const rows=predict(chroma(pcm))
 assert.ok(rows.length&&rows.every(r=>r[2]==='A:'+quality))
}
const notes='C C# D D# E F F# G G# A A# B'.split(' ')
for(const [name,list] of Object.entries(shapes))for(const [frets] of list){
 const bass=Math.min(...frets.map((n,i)=>n<0?Infinity:n+[40,45,50,55,59,64][i]))
 assert.equal(notes[bass%12],name.split('/')[1]||name.match(/^[A-G]#?/)[0])
}
