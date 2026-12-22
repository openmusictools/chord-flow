import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {createRequire} from 'node:module'
import {estimateTuning} from '../public/lv/tuning.js'
import {hybridCqt,hydratePlan} from '../public/lv/cqt.js'
import {createSoxr} from '../public/lv/soxr.js'
import factory from '../public/lv/assets/soxr-factory.mjs'
import {logMelSpectrogram} from '../public/beat/mel.js'
import {decodeRaw} from '../public/lv/decoder.js'
import {dbnBeatsFromLogits} from '../public/beat/dbn.js'
globalThis.require=createRequire(import.meta.url)
globalThis.__dirname=process.cwd()
const d=process.argv[2]+'/'
const data=file=>new Uint8Array(read(file)).buffer
const json=file=>JSON.parse(read(file))
if(process.argv[3]==='input'){
 const pcm=new Float32Array(data(d+'pcm'))
 const tune=estimateTuning(pcm).binIndex
 const path='public/lv/dsp/plan-'+String(tune).padStart(2,'0')
 const plan=hydratePlan(json(path+'.json'),data(path+'.bin'))
 const resample=await createSoxr(factory,data('public/lv/assets/soxr.wasm'))
 write(d+'tune',String(tune))
 write(d+'cqt',Buffer.from(hybridCqt(pcm,plan,resample).data.buffer))
 write(d+'mel',Buffer.from(logMelSpectrogram(pcm).buffer))
}else{
 const widths=[73,13,4,4,3,3]
 const heads=widths.map((_,i)=>new Float32Array(data(d+i)))
 const raw=decodeRaw(heads,widths.map((w,i)=>[heads[i].length/w,w]),json('public/lv/chords.json'))
 const beat=dbnBeatsFromLogits(...['beat','downbeat'].map(name=>new Float32Array(data(d+name))))
 write(d+'out.json',JSON.stringify({raw,beat}))
}
