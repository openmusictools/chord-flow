import {predict} from './quick.js'
import {night,type Source} from './platform'
import {attachNativeDetails,savedSong,associate,acceptNightResult,version} from './cache.js'
import type {Segment} from './music'

// Android owns decoding, inference, both decoders and persistence. These
// listeners are only observers. No browser event is needed to finish a song.
export async function nativeSong(file:File&{source:Source,digest:string},signal:AbortSignal,
 msg:(s:string)=>void,show:(rows:Segment[])=>void,remember:(key:string)=>void,
 storage:(s:string)=>void,refresh:boolean,beforeWork:()=>void,preview?:(rows:Segment[],rhythm?:any)=>void){
 const {source,digest:hash}=file
 let prior
 const cached=await savedSong(hash,(hasChords,raw)=>{
  if(hasChords)preview=undefined
  prior=raw
 }).catch(()=>null)
 signal.throwIfAborted()
 const key=version+':'+hash
 if(cached&&!refresh){
  try{await associate(key,file)}catch(e){storage(String(e))}
  signal.throwIfAborted()
  show(cached.rows);remember(key);msg('')
  return cached.raw
 }
 beforeWork()
 return new Promise<any>((resolve,reject)=>{
  let ready=false,displayed=false,closed=false,checking=false,again=false
  function finish(){
   closed=true
   signal.removeEventListener('abort',abort)
   document.removeEventListener('visibilitychange',check)
   window.removeEventListener('flow-night',check)
   clearInterval(poll)
  }
  function abort(){finish();void night('Pause');reject(signal.reason)}
  async function check(){
   if(closed||!ready||document.hidden)return
   if(checking){again=true;return}
   checking=true
   try{
    const status=await night('Status')
    if(closed)return
    const item=status.singleJobs[0]
    if(item?.hash!==hash)throw Error('הקובץ הוחלף')
    if(!displayed&&preview&&status.quick?.hash===hash){
     preview(predict(status.quick.frames) as Segment[],prior)
     preview=undefined
    }
    const complete=!status.singleActive
    if(status.singleStage)msg(status.singleStage)
    if(complete||(!displayed&&status.singleStage==='ניתוח קצב')){
     const result=await night('Result',{hash})
     if(closed)return
     if(result?.chords&&!displayed){attachNativeDetails(hash,result);show(result.chords);remember(key);displayed=true}
     if(!complete)return
     if(!result?.chords)throw Error(status.singleStage||'ניתוח השיר הופסק. בדקו את הגישה לקובץ.')
     try{await acceptNightResult(hash,source,result)}catch(e){storage(String(e))}
     if(closed)return
     if(!result.beats||result.rhythmVersion!==2||!result.accents)throw Error('ניתוח הקצב הופסק')
     finish()
     msg('')
     resolve({accents:result.accents,detail:result.detail,duration:result.duration,beats:result.beats,downbeats:result.downbeats})
    }
   }catch(e){finish();reject(e)}
   finally{checking=false;if(again){again=false;void check()}}
  }
  const poll=setInterval(check,2000)
  signal.addEventListener('abort',abort,{once:true})
  document.addEventListener('visibilitychange',check)
  window.addEventListener('flow-night',check)
  night('Status').then(status=>{
   if(closed||status.singleActive&&status.singleJobs?.[0]?.hash===hash)return
   return night('Start',{single:true,items:[{...source,hash,quick:!!preview,state:'ממתין'}],hidden:localStorage.getItem('private')==='yes'})
  }).then(()=>{ready=true;void check()}).catch(e=>{finish();reject(e)})
 })
}
