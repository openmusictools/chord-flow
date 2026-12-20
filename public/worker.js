import * as ort from './ort/ort.min.mjs'
import {createLVChordia} from './lv/index.js'
import {ARTIFACTS} from './lv/artifacts.js'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./ort/',location.href).href
const artifacts=Object.fromEntries(Object.entries(ARTIFACTS).map(([k,a])=>[k,{...a,url:new URL('./lv/'+a.url.split('/').slice(k==='dspIndex'?-2:-1).join('/'),location.href).href}]))
self.onmessage=async({data})=>{
 try{
 const engine=createLVChordia({ort,artifacts})
 const result=await engine.analyze(data,{onProgress:({fraction})=>postMessage({fraction})})
 postMessage({chords:result.rawChords,pcm:data},[data.buffer])
 }catch(e){postMessage({error:String(e)})}
}
