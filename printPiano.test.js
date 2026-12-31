import test from 'node:test'
import assert from 'node:assert/strict'
import {keyboardLayout,drawKeyboard} from './src/printPiano.js'

test('keyboard places accidentals between natural keys and preserves bass and root',()=>{
 const keys=[{midi:40,note:'E',isBass:true},{midi:48,note:'C',isRoot:true},{midi:51,note:'Eb'}]
 const layout=keyboardLayout({keyLow:40,keyHigh:52,keys})
 assert.equal(layout.white[0].note,keys[0])
 assert.equal(layout.white.find(k=>k.midi===48).note,keys[1])
 assert.equal(layout.dark.at(-1).note,keys[2])
 assert.equal(layout.dark.at(-1).center,layout.white.at(-1).center-.5)
 assert.equal(layout.white.length,8)
})

test('piano diagrams stay within the PDF column and label each pressed key',()=>{
 for(let start=0;start<12;start++){
  const keys=[0,4,7,10,14].map((v,i)=>({midi:48+start+v,note:String(i),isRoot:i===0}))
  const black=n=>[1,3,6,8,10].includes(n%12)
  const chord={keys,keyLow:keys[0].midi-Number(black(keys[0].midi)),keyHigh:keys.at(-1).midi+Number(black(keys.at(-1).midi))}
  const labels=[]
  const ctx={save(){},restore(){},strokeRect(){},fillRect(x,y,w,h){
   assert.ok(x>=-170.01&&x+w<=170.01&&y+h<=144)
  },fillText(t){labels.push(t)}}
  drawKeyboard(ctx,chord,0,0)
  assert.equal(labels.length,keys.length*2)
  assert.ok(labels.includes('◎'))
  for(const k of keys)assert.ok(labels.includes(k.note))
 }
})
