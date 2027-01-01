import test from 'node:test'
import assert from 'node:assert/strict'
import {serialize} from './src/export.ts'
import {estimate,label} from './src/music.ts'
test('flat roots and inversions transpose consistently',()=>{
 assert.equal(label('Eb:min/b3',2),'Fm/G#')
 assert.equal(estimate([[0,1,'Bb:maj']],2),'C')
})
test('exports retain silence, times and untransposed JSON source',()=>{
 const rows=[[0,1,'Bb:min7'],[1,2,'N']]
 const save=f=>serialize(f,'שיר',rows,2,true)
 assert.deepEqual(JSON.parse(save('json')).rows,rows)
 assert.equal(save('lab'),'0\t1\tCm\n1\t2\tN\n')
 assert.match(save('txt'),/Cm/)
 assert.match(save('csv'),/0,1,"Cm"/)
})

import {chordRuns} from './src/rhythm.js'
test('training groups adjacent simplified names and preserves rests across all transpositions',()=>{
 const cells=['A:min7','A:min/b3','N','A:min','C:maj7','C:maj'].map((c,a)=>({a,b:a+1,c}))
 for(let i=0;i<12;i++){
  assert.equal(chordRuns(cells,c=>label(c,i,false)).length,6)
  assert.deepEqual(chordRuns(cells,c=>label(c,i,true)),[[0,2,'A:min7'],[2,3,'N'],[3,4,'A:min'],[4,6,'C:maj7']])
 }
})
