import {HEADS} from './lv/artifacts.js'
import {windows} from './inference.js'

class Tensor {
 constructor(type,data,dims){Object.assign(this,{type,data,dims})}
 dispose(){}
}

export function nativeRuntime(rhythm,compact){
 const name=rhythm?'spect':'cqt'
 const outputs=rhythm?[['beat',1],['downbeat',1]]:HEADS
 async function run(feeds){
  const input=feeds[name]
  const rows=input.dims[rhythm?1:0]
  const packet=new ArrayBuffer(8+input.data.byteLength)
  new Int32Array(packet,0,2)[1]=rhythm?2:1
  new Float32Array(packet,8).set(input.data)
  const response=await new Promise((resolve,reject)=>{
   self.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data)
   postMessage({packet},[packet])
  })
  const result={}
  let offset=4
  for(const [key,width] of outputs){
   const data=new Float32Array(response,offset,rows*width)
   offset+=data.byteLength
   result[key]=new Tensor('float32',data,rhythm?[1,rows]:[rows,width])
  }
  if(offset!==response.byteLength)throw Error('Unexpected native output size')
  return result
 }
 return {Tensor,InferenceSession:{async create(){
  return {inputNames:[name],outputNames:outputs.map(([key])=>key),release(){},
   run:feeds=>windows({Tensor},{run},feeds,compact?240:rhythm?1200:1024,compact?64:128)}
 }}}
}
