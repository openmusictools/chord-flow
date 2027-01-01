import {runtime} from './inference.js'
import * as ort from './ort/ort.min.mjs'
import {createLVChordia} from './lv/index.js'
import {ARTIFACTS} from './lv/artifacts.js'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./ort/',location.href).href
const artifacts=Object.fromEntries(Object.entries(ARTIFACTS).map(([k,a])=>[k,{...a,url:new URL('./lv/'+a.url.split('/').slice(k==='dspIndex'?-2:-1).join('/'),location.href).href}]))
self.onmessage=async({data})=>{
 const pcm=data.pcm??data
 try{
  const backend=runtime(ort,data.compact)
  const engine=createLVChordia({ort:backend,artifacts})
  let result
  try{
   result=await engine.analyze(pcm,{onProgress:({stage,fraction})=>postMessage({stage,fraction})})
  }finally{await engine.dispose().catch(()=>{})}
  const {rawChords,chords, ...detail}=result
  postMessage({chords:rawChords,detail,pcm},[pcm.buffer,...Object.values(detail.probabilities).map(v=>v.buffer)])
 }catch(e){postMessage({error:String(e),stack:e?.stack?.slice(0,650)})}
}
