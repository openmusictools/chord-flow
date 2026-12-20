import {lookup,lookupRhythm} from './cache.js'
import type {Segment} from './music'

function run(path:string,pcm:Float32Array,signal:AbortSignal,progress:(fraction:number)=>void){
 return new Promise<any>((resolve,reject)=>{
  signal.throwIfAborted()
  const worker=new Worker(path,{type:'module'})
  function close(){
   signal.removeEventListener('abort',abort)
   worker.terminate()
  }
  function abort(){close();reject(signal.reason)}
  signal.addEventListener('abort',abort,{once:true})
  worker.onerror=e=>{close();reject(Error(e.message))}
  worker.onmessage=({data})=>{
   if(Number.isFinite(data.fraction)){progress(data.fraction);return}
   close()
   if(data.error)reject(Error(data.error))
   else resolve(data)
  }
  worker.postMessage(pcm,[pcm.buffer])
 })
}
async function decode(bytes:ArrayBuffer,signal:AbortSignal){
 const audio=await new OfflineAudioContext(1,1,22050).decodeAudioData(bytes)
 signal.throwIfAborted()
 if(audio.duration>1800)throw Error('ניתן לנתח עד 30 דקות')
 const pcm=new Float32Array(audio.length)
 for(let i=0;i<audio.numberOfChannels;i++){
  const channel=audio.getChannelData(i)
  for(let j=0;j<pcm.length;j++)pcm[j]+=channel[j]/audio.numberOfChannels
 }
 return pcm
}
export async function analyze(file:File,signal:AbortSignal,msg:(s:string)=>void,show:(rows:Segment[])=>void){
 const bytes=await file.arrayBuffer()
 let samples:Float32Array|undefined
 const result=await lookup(bytes,async()=>{
  msg('מכין שמע לניתוח…')
  const pcm=await decode(bytes,signal)
  const duration=pcm.length/22050
  msg('מזהה אקורדים…')
  const data=await run('./worker.js',pcm,signal,f=>msg('מנתח אקורדים '+Math.round(f*100)+'%'))
  samples=data.pcm
  return data.chords.map(([a,b,c]:Segment)=>[a,Math.min(b,duration),c]).filter(([a,b]:Segment)=>b>a)
 },undefined,signal)
 signal.throwIfAborted()
 show(result.chords)
 const status=result.cached?'נטען ניתוח שמור':'האקורדים נשמרו במכשיר'
 try{
  const rhythm=await lookupRhythm(result.key,async()=>{
   msg(status+' · מזהה פעימות ותיבות…')
   const pcm=samples??await decode(bytes,signal)
   const data=await run('./rhythm-worker.js',pcm,signal,f=>msg('מנתח קצב '+Math.round(f*100)+'%'))
   return data.rhythm
  },signal)
  signal.throwIfAborted()
  msg(status+(rhythm.cached?' · קצב מהמטמון':' · ניתוח הקצב הושלם'))
  return rhythm.value
 }catch(e){
  msg(signal.aborted?'ניתוח הקצב בוטל · האקורדים נשמרו':'ניתוח הקצב נכשל · האקורדים זמינים')
  return null
 }
}
