import test from 'node:test'
import assert from 'node:assert/strict'
import {scoreLines,questionSpan} from './src/rhythm.js'
test('pickup and ending reserve space, meter changes keep complete measures',()=>{
 const grid={meter:4,beats:[0,1,2],bars:[2]}
 assert.deepEqual(scoreLines([[0,1],[2,3,4,5],[6,7,8],[9,10,11,12],[13,14]],8,grid),[[-1,-1,0,1,2,3,4,5],[6,7,8,9,10,11,12],[13,14,-1,-1,-1,-1,-1,-1]])
})
test('only the exact overlap is marked including sub-beat questions',()=>{
 const cell={a:1,b:2}
 assert.deepEqual(questionSpan(cell,{start:1.25,end:1.5}),{left:25,width:25})
 assert.deepEqual(questionSpan(cell,{start:.1,end:1.25}),{left:0,width:25})
 assert.equal(questionSpan(cell,{start:2,end:4}),null)
 assert.equal(questionSpan(cell,{start:0,end:1}),null)
})
