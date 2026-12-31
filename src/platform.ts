import {notifyUI} from './Feedback'
import {invoke} from '@tauri-apps/api/core'
import {listen} from '@tauri-apps/api/event'
const w=window as any
const mobile=w.FlowFiles
const desktop=!!w.__TAURI_INTERNALS__&&!mobile&&/Windows/.test(navigator.userAgent)
export type Source={path:string,name:string}
let serial=0
const requests=new Map<number,{parts:ArrayBuffer[],resolve:(a:any)=>void}>()
if(mobile)mobile.onmessage=({data}:MessageEvent)=>{
 if(typeof data==='string'){
  const {id,value}=JSON.parse(data)
  requests.get(id)?.resolve(value)
  requests.delete(id)
 }else requests.get(new Int32Array(data,0,1)[0])?.parts.push(data.slice(4))
}
function call(op:string,params:object={}):Promise<any>{
 return new Promise((resolve,reject)=>{
  const id=++serial,parts:ArrayBuffer[]=[]
  requests.set(id,{parts,resolve:value=>value===false&&op!=='charging'&&op!=='hot'?reject(Error('גישה לא זמינה')):resolve(op==='read'?{parts,digest:value}:value)})
  mobile.postMessage(JSON.stringify({id,op,...params}))
 })
}
export const permissions=mobile?['media','battery','notifications']:[]
export const permission=(op:string)=>call(op)
export const installed=()=>getComputedStyle(document.documentElement).getPropertyValue('--install').trim()==='true'
export const nativeFiles=Boolean(mobile||desktop)
export const isCharging=async()=>mobile?call('charging'):desktop?invoke<boolean>('flow_power'):(await w.navigator.getBattery?.())?.charging??false
export async function notify(kind:string,text:string){
 try{if(mobile)await call('notify',{kind,text});else if(desktop)await invoke('flow_notify',{message:text})}catch{}
}
export async function sources(op:string,multiple=false):Promise<Source[]>{
 if(mobile)return call(op,{multiple})
 const paths=await invoke<string[]>('flow_'+op,{multiple})
 return paths.map(path=>({path,name:path.split(/[\\/]/).pop()!}))
}
export async function readSource(source:Source,metadataOnly=nativeQueue){
 let file:File,digest:string
 if(mobile){
  const result=await call('read',{path:source.path,metadataOnly})
  digest=result.digest
  file=new File(result.parts,source.name)
 }else{
  const buffer=await invoke<ArrayBuffer>('flow_read',{path:source.path})
  digest=Array.from(new Uint8Array(buffer,0,32),n=>n.toString(16).padStart(2,'0')).join('')
  file=new File([new Uint8Array(buffer,32)],source.name)
 }
 if(!file.size&&!(metadataOnly&&typeof digest==='string'&&digest.length===64))throw Error('קובץ ריק')
 return Object.assign(file,{source,digest})
}
export type Target=Source&{route:'queue'|'failed'|'saved'|'song'|'player'}
export async function connect(open:(f:File)=>void,navigate:(target:Target)=>void){
 const receive=async()=>{
  try{
   const incoming=await sources('open')
   const list=incoming.filter(f=>!('route' in f))
   const target=incoming.find(f=>'route' in f) as Target|undefined
   if(target)navigate(target)
   if(list.length>1&&installed())window.dispatchEvent(new CustomEvent('flow-enqueue',{detail:list}))
   else if(list.length)open(await readSource(list[list.length-1]))
  }
  catch{notifyUI('אין גישה לקובץ. יש לפתוח אותו ידנית.')}
 }
 if(desktop){
  w.FlowORT={postMessage(packet:ArrayBuffer){
   const id=new Int32Array(packet,0,1)[0]
   invoke<ArrayBuffer>('flow_infer',packet).then(data=>{if(data.byteLength)w.FlowORT.onmessage?.({data})})
    .catch(e=>w.FlowORT.onmessage?.({data:id+':'+String(e)}))
  }}
  await listen('flow-open',receive)
 }
 if(mobile||desktop){
  if(mobile||await invoke('flow_installed'))document.documentElement.style.setProperty('--install','true')
  window.addEventListener('flow-open',receive)
  await receive()
 }
 w.launchQueue?.setConsumer(async({files}:any)=>{if(files.length)open(await files[0].getFile())})
}

export async function saveText(name:string,text:string){
 try{
  name=name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')
  if(mobile){
   const result=await call('save',{name,text})
   if(result==='saved')notifyUI('הקובץ נשמר','success')
  }else if(desktop){
   if(await invoke('flow_save',{name,text}))notifyUI('הקובץ נשמר','success')
  }else{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}))
   a.download=name
   document.body.appendChild(a)
   a.click()
   a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  }
 }catch{notifyUI('השמירה נכשלה. בדקו מקום פנוי ובחרו תיקייה עם הרשאת כתיבה.')}
}
export async function background(active:boolean,preventSleep=false){
 if(mobile)await call('background',{active})
 if(desktop)await invoke('flow_sleep',{active:active&&preventSleep})
}

export const hot=async()=>mobile?Boolean(await call('hot')):false
export const windows=desktop
export const mediaCommand=(params:object)=>call('player',params)
export const android=!!mobile
export const nativeQueue=android&&import.meta.env.VITE_FLOW_NATIVE==='1'
export const night=(op:string,args:object={})=>call('night'+op,args)

export async function displayLock(){
 if(mobile||desktop){
  const request=(active:boolean)=>mobile?call('screen',{active}):invoke('flow_display',{active})
  await request(true)
  return ()=>{void request(false).catch(()=>{})}
 }
 const lock=await navigator.wakeLock.request('screen')
 return ()=>{void lock.release()}
}

export async function sendSheet(name:string,text:string,mode:string){
 if(mobile)return call('save',{name:name.replace(/[\\/:*?"<>|]/g,'_'),text,pdfAction:mode})
 const url=URL.createObjectURL(new Blob([text],{type:'application/pdf'}))
 const frame=document.createElement('iframe')
 frame.style.cssText='position:fixed;left:-100vw;width:1px;height:1px;opacity:0;pointer-events:none'
 frame.onload=()=>{try{frame.contentWindow!.print()}catch{void saveText(name,text)}}
 frame.src=url
 document.body.append(frame)
 setTimeout(()=>{frame.remove();URL.revokeObjectURL(url)},120000)
}
