import * as ort from './ort/ort.min.mjs'
import {createBeatThis, MODELS} from './beat/index.js'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./ort/',location.href).href
self.onmessage=async({data})=>{
 try{
  const tracker=createBeatThis({ort,modelUrl:new URL('./beat/small.onnx',location.href).href,
    modelSha256:MODELS.small0.sha256,postprocessing:'dbn'})
  const {beats,downbeats}=await tracker.analyze(data,{onProgress:({stage,fraction})=>{
    if(stage==='inference')postMessage({fraction})
  }})
  postMessage({rhythm:{beats,downbeats,duration:data.length/22050}})
 }catch(e){postMessage({error:String(e)})}
}
