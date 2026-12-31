import {chroma,predict} from './quick.js'
import {nativeSong} from './nativeSong'
import {nativeQueue,readSource,type Source} from './platform'
import {lookup,lookupRhythm,associate,savedRhythm} from './cache.js'
import type {Segment} from './music'

const stages:Record<string,string>={
 model:'טוען את כלי הזיהוי',initialize:'מתכונן לניתוח',tuning:'מזהה גובה צליל',cqt:'מזהה צלילים בשיר',
 inference:'מנתח',decoding:'מסדר את האקורדים לפי זמן',spectrogram:'מזהה צלילים בשיר',complete:'מסיים'
}
export const nativeEngine=import.meta.env.VITE_FLOW_NATIVE==='1'
let nextJob=0
function run(path:string,pcm:Float32Array,signal:AbortSignal,compact:boolean,progress:(text:string)=>void){
 return new Promise<any>((resolve,reject)=>{
  signal.throwIfAborted()
  const bridge=nativeEngine?(window as any).FlowORT:null
  if(nativeEngine&&!bridge)throw Error('חיבור למנוע המקומי אינו זמין. יש לבדוק את גרסת WebView ואת התקנת האפליקציה')
  const job=++nextJob
  const worker=new Worker(path,{type:'module'})
  let timer:ReturnType<typeof setTimeout>
  if(bridge)bridge.onmessage=({data}:MessageEvent)=>{
   if(typeof data==='string'){
    if(!data.startsWith(job+':'))return
    clearTimeout(timer)
    worker.postMessage({error:data.slice(data.indexOf(':')+1)})
   }else if(new Int32Array(data,0,1)[0]===job){
    clearTimeout(timer)
    worker.postMessage(data,[data])
   }
  }
  function close(){
   clearTimeout(timer)
   if(bridge){
    bridge.onmessage=null
    bridge.postMessage(new Int32Array([job,0]).buffer)
   }
   signal.removeEventListener('abort',abort)
   worker.terminate()
  }
  function abort(){close();reject(signal.reason)}
  signal.addEventListener('abort',abort,{once:true})
  worker.onerror=e=>{close();reject(Error(e.message||'Worker failed'))}
  worker.onmessage=({data})=>{
   if(data.packet){
    new Int32Array(data.packet,0,1)[0]=job
    timer=setTimeout(()=>{close();reject(Error('Native inference timed out'))},120000)
    try{bridge.postMessage(data.packet)}catch(e){close();reject(e)}
    return
   }
   if(data.stage){
    const pct=path.includes('rhythm')&&data.stage==='inference'&&data.fraction>0
    if(data.fraction!==1||pct)progress((stages[data.stage]??data.stage)+(pct?' '+Math.round(data.fraction*100)+'%':'…'))
    return
   }
   close()
   if(data.error)reject(Error([data.error,data.stack].filter(Boolean).join('\n')))
   else resolve(data)
  }
  try{worker.postMessage({pcm,compact},[pcm.buffer])}catch(e){close();reject(e)}
 })
}

// decodeAudioData cannot be cancelled. Serialize decodes across rapid file changes.
let decoding=Promise.resolve()
function decode(bytes:ArrayBuffer,signal:AbortSignal){
 const task=decoding.then(async()=>{
  signal.throwIfAborted()
  const audio=await new OfflineAudioContext(1,1,22050).decodeAudioData(bytes)
  signal.throwIfAborted()
  if(audio.duration>1800)throw Error('ניתן לנתח עד 30 דקות')
  const pcm=audio.getChannelData(0)
  for(let i=1;i<audio.numberOfChannels;i++){
   const channel=audio.getChannelData(i)
   for(let j=0;j<pcm.length;j++)pcm[j]+=channel[j]
  }
  if(audio.numberOfChannels>1)for(let j=0;j<pcm.length;j++)pcm[j]/=audio.numberOfChannels
  return pcm
 })
 decoding=task.then(()=>{},()=>{})
 return task
}

export async function analyze(file:File,signal:AbortSignal,msg:(s:string)=>void,show:(rows:Segment[])=>void,
 compact=false,retryKey='',remember=(key:string)=>{},storage=(error:string)=>{},fromCache=()=>{},refresh=false,beforeWork=()=>{},preview?:(rows:Segment[],rhythm?:any)=>void){
 const sourceFile=file as File&{source:Source,digest:string}
 if(nativeQueue&&sourceFile.source&&!compact)return nativeSong(sourceFile,signal,msg,show,remember,storage,refresh,beforeWork,preview)
 if(nativeQueue&&sourceFile.source&&compact&&!file.size)file=await readSource(sourceFile.source,false)
 let samples:Float32Array|undefined
 let hit=false
 let key=retryKey
 if(!key){
  const digest=(file as File&{digest?:string}).digest
  const bytes=typeof digest==='string'&&/^[0-9a-f]{64}$/.test(digest)?digest:await file.arrayBuffer()
  signal.throwIfAborted()
  const result=await lookup(bytes,async(digest:string)=>{
   beforeWork()
   const prior=preview?savedRhythm(digest,compact).catch(()=>null):null
   msg('מכין את השיר לניתוח…')
   const pcm=await decode(typeof bytes==='string'?await file.arrayBuffer():bytes,signal)
   if(preview){
    signal.throwIfAborted()
    const early=predict(chroma(pcm)) as Segment[]
    preview(early)
    // Do not delay inference for storage. A late response cannot replace the full result.
    prior?.then(raw=>{if(raw&&!signal.aborted)preview(early,raw)})
   }
   const duration=pcm.length/22050
   msg('מתחיל לזהות אקורדים…')
   const data=await run('./worker.js',pcm,signal,compact,s=>msg('אקורדים · '+s))
   samples=data.pcm
   const chords=data.chords.map(([a,b,c]:Segment)=>[a,Math.min(b,duration),c]).filter(([a,b]:Segment)=>b>a)
   return Object.assign(chords,{detail:data.detail})
  },compact?'lv-window-400-80-v1':undefined,signal,refresh)
  signal.throwIfAborted()
  hit=result.cached
  key=result.key
  remember(key)
  try{await associate(key,file)}catch(e){storage(String(e))}
  signal.throwIfAborted()
  if(result.storageError)storage(result.storageError)
  show(result.chords)
 }
 msg('מחפש ניתוח קצב שמור…')
 const rhythm=await lookupRhythm(key,async()=>{
  beforeWork()
  msg('קצב · מכין שמע…')
  const pcm=samples??await decode(await file.arrayBuffer(),signal)
  msg('מתחיל לזהות פעימות…')
  return (await run('./rhythm-worker.js',pcm,signal,compact,s=>msg('קצב · '+s))).rhythm
 },signal,compact,refresh)
 signal.throwIfAborted()
 if(hit&&rhythm.cached)fromCache()
 if(rhythm.storageError)storage(rhythm.storageError)
 msg('')
 return rhythm.value
}
