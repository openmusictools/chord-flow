import {createRequire} from 'node:module'
globalThis.__dirname=process.cwd()
globalThis.require=createRequire(import.meta.url)
// Package the pinned LV sparse kernels as a single self-contained binary per tuning.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createSoxr} from '../../public/lv/soxr.js'
import factory from '../../public/lv/assets/soxr-factory.mjs'
import {createHash} from 'node:crypto'
const target=process.argv[2]
mkdirSync(target,{recursive:true})
const src='public/lv/'
const json=p=>JSON.parse(readFileSync(src+p,'utf8'))
const buf=v=>Buffer.from(v.buffer,v.byteOffset,v.byteLength)
const sample=await createSoxr(factory,readFileSync(src+'assets/soxr.wasm'))
// Store both phases of the fixed 2:1 half-rate filter. No JS runtime on device.
const taps=new Float32Array(1025)
for(let p=0;p<2;p++){
 const impulse=new Float32Array(8192)
 impulse[4096+p]=1
 const response=sample(impulse)
 for(let i=-512+p;i<=512;i+=2)taps[512+i]=response[2048+(p-i)/2]
}
writeFileSync(target+'/half.bin',buf(taps))
const labels=json('chords.json')
writeFileSync(target+'/names.json',JSON.stringify(labels.map(v=>v.name)))
writeFileSync(target+'/dict.bin',buf(Int32Array.from(labels.flatMap(v=>v.array))))
for(let i=0;i<100;i++){
 const plan=json('dsp/plan-'+String(i).padStart(2,'0')+'.json')
 const data=readFileSync(src+'dsp/'+plan.dataFile)
 if(createHash('sha256').update(data).digest('hex')!==plan.dataSha256)throw Error('DSP asset mismatch')
 const parts=[]
 for(const b of plan.branches){
  parts.push(buf(Int32Array.from([b.n_fft,b.hop,b.startBin,b.rows,b.indices.length])))
  for(const k of ['indices','indptr','real','imag','denominator']){
   const a=b[k]
   parts.push(data.subarray(a.offset,a.offset+a.length*Number(a.dtype.at(-1))))
  }
 }
 writeFileSync(target+'/p'+i+'.bin',Buffer.concat(parts))
}
