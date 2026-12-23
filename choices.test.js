import {choices,corrected} from './src/choices.js'
import test from 'node:test'
import assert from 'node:assert/strict'
const widths=[73,13,4,4,3,3]
const names=['triad','bass','seventh','ninth','eleventh','thirteenth']
const fixture=widths.map(n=>new Float32Array(2*n).fill(1))
const template=['C:maj','G:maj'].map((name,i)=>({name,array:[1,i,0,0,0,0]}))
const lv={frames:2,frameDurationSeconds:1,probabilities:Object.fromEntries(names.map((n,i)=>[n,fixture[i]]))}
test('partial frame weights and all six output heads, same on native',async()=>{
 fixture[1][1]=.9;fixture[1][2]=.1;fixture[1][14]=.1;fixture[1][15]=.9
 const a=await choices(lv,.5,2,template)
 assert.equal(a[0].name,'G:maj')
 assert.ok(Math.abs(a[0].percent-63.3333)<.01)
 assert.deepEqual(a,await choices({...lv,native:'hash'},.5,2,template,()=>({lv:fixture})))
 for(let i=0;i<6;i++){
  const templates=structuredClone(template)
  templates[1].array=[...templates[0].array]
  templates[1].array[i]++
  const off=templates[0].array[i]+(i===1?1:0)
  const data=structuredClone(lv)
  data.probabilities[names[i]][off]=.999
  data.probabilities[names[i]][off+1]=.001
  assert.equal((await choices(data,0,1,templates)).length,1)
 }
 assert.equal((await choices(lv,0,1,Array(20).fill(template[0]))).length,15)
})
test('replace just a single beat across a transition without changing source',()=>{
 const rows=[[0,2,'C:maj'],[2,4,'G:maj']]
 const changed=corrected(rows,[[1.5,2.5,'D:maj']])
 assert.deepEqual([...changed],[[0,1.5,'C:maj'],[1.5,2.5,'D:maj'],[2.5,4,'G:maj']])
 assert.deepEqual(corrected(rows,[]),rows)
})
