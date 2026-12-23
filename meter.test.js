import test from 'node:test'
import assert from 'node:assert/strict'
import {accents} from './public/beat/accents.js'
import {logMelSpectrogram} from './public/beat/mel.js'
import {rhythmGrid,validRhythm} from './src/rhythm.js'
import {meterText} from './src/meter.js'
import {pack,unpack} from './src/cache.js'

function fixture(count,division){
 const n=count*6,duration=n*.6
 const beats=Array.from({length:n},(_,i)=>i*.6)
 const pcm=new Float32Array(Math.round(duration*22050))
 // Repeating click accents, including a weaker attack between pulses.
 for(let i=0;i<n*division;i++){
  const start=Math.round(i*.6*22050/division)
  const gain=i%(count*division)===0?1:i%division===0?.18:.12
  for(let j=0;j<1300;j++)pcm[start+j]=gain*Math.exp(-j/180)*Math.cos(j*.134)
 }
 return {beats,downbeats:beats.filter((_,i)=>i%4===0),duration,accents:accents(logMelSpectrogram(pcm),beats,pcm)}
}
for(const signature of [2,3,4,5,7,6,9,12]){
 const compound=signature%3===0&&signature>3
 const count=compound?signature/3:signature
 test('mel to meter '+signature,()=>{
  const data=fixture(count,compound?3:2)
  assert(validRhythm(data))
  const grid=rhythmGrid(unpack(pack(data)))
  assert.equal(meterText(grid),signature+(compound?'/8':'/4'))
  assert.equal(grid.bars.length,6)
  assert.equal(grid.beatsPerBar,count)
  assert.equal(grid.bpm,100)
 })
}
test('no division without evidence, manual grouping and reset',()=>{
 const raw=fixture(4,1)
 raw.accents.fill(0)
 assert.equal(rhythmGrid(raw).denominator,0)
 assert.equal(meterText(rhythmGrid(raw,6)),'6/8')
 assert.equal(rhythmGrid(raw,6).bars.length,12)
 assert.equal(rhythmGrid(raw,3).bars.length,8)
 assert.equal(rhythmGrid(raw).bars.length,6)
 assert(!validRhythm({...raw,accents:[1,2,3]}))
})

test('recover two dotted pulses from a three-pulse grid, keep original for reset',()=>{
 const beats=Array.from({length:36},(_,i)=>i/2)
 const a=[1300,1400,5500,1400,1100,6500]
 const raw={beats,downbeats:beats.filter((_,i)=>i%3===0),duration:18,
   accents:beats.flatMap((_,i)=>[a[i*2%6],0,0,a[(i*2+1)%6],0,0])}
 const grid=rhythmGrid(raw)
 assert.equal(meterText(grid),'6/8')
 assert.equal(grid.bpm,80)
 assert.equal(grid.beats[1]-grid.beats[0],.75)
 assert.equal(rhythmGrid(raw,3).bpm,120)
 assert.equal(raw.beats.length,36)
 assert.equal(rhythmGrid(raw,6).bpm,80)
})

test('uniform eighths do not justify naming a denominator',()=>{
 const raw=fixture(4,2)
 raw.accents=raw.beats.flatMap(()=>[500,0,0,500,0,0])
 assert.equal(meterText(rhythmGrid(raw)),'4 פעימות בתיבה')
 assert.equal(rhythmGrid(raw,9).beatsPerBar,3)
 assert.equal(rhythmGrid(raw,12).beatsPerBar,4)
})
