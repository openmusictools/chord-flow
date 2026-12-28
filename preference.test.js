import assert from 'node:assert/strict'
import {move,preferred} from './src/preference.js'
const p={level:2,instrument:'piano',capo:5}
assert.equal(move('Cm',-3),'Am')
assert.equal(preferred('Cm',p,false),2)
assert.equal(preferred('Cm',{...p,instrument:'guitar'},false),-3)
assert.equal(preferred('Cm',{...p,instrument:'guitar',capo:2},false),0)
assert.equal(preferred('D#m',p,false),-1)
assert.equal(preferred('D#m',{...p,level:4},false),0)
assert.equal(preferred('C#',{...p,manual:true,chosen:[9]},false),-1)
