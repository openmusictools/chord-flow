import {runtime} from './inference.js'
import * as ort from './ort/ort.min.mjs'
import {createBeatThis, MODELS} from './beat/index.js'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./ort/',location.href).href
self.onmessage=async({data})=>{
 const pcm=data.pcm??data
 try{
  const backend=runtime(ort,data.compact)
  const engine=createBeatThis({ort:backend,modelUrl:new URL('./beat/small.onnx',location.href).href,modelSha256:MODELS.small0.sha256,postprocessing:'dbn'})
  let result
  try{
   result=await engine.analyze(pcm,{onProgress:({stage,fraction})=>postMessage({stage,fraction})})
  }finally{await engine.dispose().catch(()=>{})}
  const {beats,downbeats,accents,...detail}=result
  postMessage({rhythm:{beats,downbeats,accents,duration:pcm.length/22050,detail}},[detail.beatLogits.buffer,detail.downbeatLogits.buffer])
 }catch(e){postMessage({error:String(e),stack:e?.stack?.slice(0,650)})}
}
