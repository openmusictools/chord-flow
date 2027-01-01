import test from 'node:test'
import assert from 'node:assert/strict'
import {scoreLines,questionSpan} from './src/rhythm.js'
test('pickup and ending reserve space, meter changes keep complete measures',()=>{
 const grid={meter:4,beats:[0,1,2],bars:[2]}
 assert.deepEqual(scoreLines([[0,1],[2,3,4,5],[6,7,8],[9,10,11,12],[13,14]],8,grid),[[-1,-1,0,1,2,3,4,5],[6,7,8,9,10,11,12,-1],[13,14,-1,-1,-1,-1,-1,-1]])
})
test('only the exact overlap is marked including sub-beat questions',()=>{
 const cell={a:1,b:2}
 assert.deepEqual(questionSpan(cell,{start:1.25,end:1.5}),{left:25,width:25})
 assert.deepEqual(questionSpan(cell,{start:.1,end:1.25}),{left:0,width:25})
 assert.equal(questionSpan(cell,{start:2,end:4}),null)
 assert.equal(questionSpan(cell,{start:0,end:1}),null)
})

import {beatCells,chordRuns} from './src/rhythm.js'
test('ninth beat keeps a single slot on a new line',()=>{
 assert.deepEqual(scoreLines([[0,1,2,3],[4,5,6,7],[8]],9,{meter:4,bars:[0],beats:[0]}),[[0,1,2,3,4,5,6,7],[8,-1,-1,-1,-1,-1,-1,-1]])
})
test('quiz follows winning beats across bars, excludes transient chords and respects rests',()=>{
 const score=beatCells([[0,4.2,'Am'],[4.2,4.3,'Dm'],[4.3,5.9,'E'],[5.9,9,'C'],[9,10,'N'],[10,11,'C']],{beats:Array.from({length:11},(_,i)=>i),duration:11})
 assert.deepEqual(chordRuns(score),[[0,4,'Am'],[4,6,'E'],[6,9,'C'],[9,10,'N'],[10,11,'C']])
})
