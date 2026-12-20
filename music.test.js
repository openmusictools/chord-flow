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
