import {notifyUI} from './Feedback'
import Checkbox from '@mui/material/Checkbox'
import Switch from '@mui/material/Switch'
import Button from '@mui/material/Button'
import {Tip} from './Practice'
import React,{useEffect,useState} from 'react'
import {night,nativeQueue,background,windows,hot,installed,sources,readSource,isCharging,notify,type Source} from './platform'
import {acceptNightResult} from './cache.js'
import {analyze} from './analysis'
type Item=Source&{state:string,hash?:string,request?:string}
const key='flow-queue-1'
const requestId=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
let entries:Item[]=JSON.parse(localStorage.getItem(key)||'[]')
let preventSleep=localStorage.getItem('flow-awake')==='yes'
let held=false
function hold(on:boolean){
 if(held===on)return
 held=on
 void background(on,preventSleep).catch(()=>{held=false;progress='לא ניתן להפעיל עיבוד ברקע';update()})
}
let automatic=false,connected:boolean|undefined,paused=localStorage.getItem('queue-paused')==='yes'
let probe=0
let interrupted=false,nightActive=false,refreshing=false,refreshAgain=false
export async function syncNight(){
 if(!nativeQueue)return
 if(refreshing){refreshAgain=true;return}
 refreshing=true
 try{
  const status=await night('Status')
  if(status.singleActive||foreground)return
  for(const item of status.jobs as Item[]){
   const e=entries.find(x=>x.path===item.path)
   if(!e||e.request!==item.request||e.state!==pending||item.state===pending)continue
   if(item.hash){
    const result=await night('Result',{hash:item.hash})
    if(result)await acceptNightResult(item.hash,e,result)
    e.hash=item.hash
   }
   e.state=item.state
  }
  if(foreground)return
  const missing=entries.some(e=>e.state===pending&&!status.jobs.some((j:Item)=>j.path===e.path&&j.request===e.request))
  const restart=running&&!status.running&&(interrupted||missing&&nightActive&&!status.progress)
  interrupted=false
  nightActive=status.running
  active=entries.find(e=>e.path===status.current)
  if(status.running){running=true;automatic=!!status.automatic;progress=status.progress}
  else if(!foreground){running=false;progress=status.progress}
  if(restart&&!paused)startQueue(automatic)
  update()
 }catch{progress='סנכרון תוצאות הלילה נכשל. התוצאות נשמרו במכשיר';update()}
 finally{refreshing=false;if(refreshAgain){refreshAgain=false;void syncNight()}}
}
export async function initQueue(){
 if(nativeQueue){
  await syncNight()
  window.addEventListener('flow-night',syncNight)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void syncNight()})
 }
 await resumeChargingQueue()
}
function pauseQueue(){
 if(nativeQueue){interrupted=false;void night(foreground?'NoResume':'Pause');nightActive=false;active=undefined}
 paused=true;localStorage.setItem('queue-paused','yes')
 running=false;automatic=false;progress='התור מושהה'
 controller?.abort();update()
}
function startQueue(auto=false){
 if(running||!entries.some(e=>e.state===pending))return
 paused=false;localStorage.removeItem('queue-paused')
 automatic=auto;running=true;progress='מכין את התור…'
 update();void pump()
}
window.addEventListener('flow-stop',()=>{pauseQueue();hold(false)})
window.addEventListener('flow-power',()=>void resumeChargingQueue())
window.addEventListener('focus',()=>void resumeChargingQueue())
let running=false,foreground=false,processing=false
let charging=localStorage.getItem('charging')==='yes'
let active:Item|undefined,controller:AbortController|undefined
let progress=''
const pending='ממתין'
const done=(e:Item)=>['הושלם','כבר נשמר'].includes(e.state)
function summary(){
 return "נותרו "+entries.filter(e=>e.state===pending).length+" שירים"
}
let lastPlan=''
function update(){
 entries=entries.filter(e=>!done(e))
 localStorage.setItem(key,JSON.stringify(entries))
 if(nativeQueue&&!running&&!foreground){
  const plan={enabled:charging&&!paused,items:entries.filter(e=>e.state===pending),hidden:localStorage.getItem('private')==='yes'}
  const snapshot=JSON.stringify(plan)
  if(lastPlan!==snapshot){
   lastPlan=snapshot
   void night('Plan',plan).catch(()=>{lastPlan='';progress='תזמון התור נכשל. אפשר להפעיל ידנית';window.dispatchEvent(new Event('queue-change'))})
  }
 }
 window.dispatchEvent(new Event('queue-change'))
}
async function enqueue(items:Source[]){
 const added:Item[]=[]
 for(const item of items){
  if(!entries.some(old=>old.path===item.path)){
   const entry={...item,state:pending,request:requestId()}
   entries.push(entry);added.push(entry)
  }
 }
 update()
 if(nativeQueue&&running&&added.length){
  try{await night('Append',{items:added});await syncNight()}catch{progress='השירים נשמרו להפעלה הבאה';update()}
 }
 await resumeChargingQueue()
}
window.addEventListener('flow-enqueue',e=>void enqueue((e as CustomEvent<Source[]>).detail))
export async function resumeChargingQueue(){
 const current=++probe
 if(!installed()||!charging)return
 try{
  const power=await isCharging()
  if(current!==probe||!charging)return
  if(connected===false&&power){paused=false;localStorage.removeItem('queue-paused')}
  connected=power
  if(!power){
   paused=false;localStorage.removeItem('queue-paused')
   if(automatic){running=false;automatic=false;controller?.abort()}
  }else if(!paused)startQueue(true)
  update()
 }catch{progress='לא ניתן לבדוק חיבור למטען. אפשר להפעיל ידנית';update()}
}
if(windows||nativeQueue)setInterval(()=>{if(charging&&entries.some(e=>e.state===pending))void resumeChargingQueue()},10000)
export function foregroundAnalysis(on:boolean){
 foreground=on
 if(!on&&!processing&&!running)hold(false)
 if(!on)update()
 if(on){
  if(nativeQueue&&nightActive){interrupted=true;void night('Pause',{interrupt:true});nightActive=false;active=undefined}
  if(!nativeQueue)hold(true)
  update()
  controller?.abort()
 }
 else if(nativeQueue&&interrupted)void syncNight()
 else void pump()
}
async function pump(){
 if(!running||processing||foreground)return
 if(nativeQueue){
  if(nightActive)return
  nightActive=true
  try{
   await night('Start',{items:entries,automatic,hidden:localStorage.getItem('private')==='yes'})
   await syncNight()
  }catch{nightActive=false;running=false;progress='פתחו את ״תור ניתוח״ ולחצו על ״הפעלת התור״ כדי להתחיל ידנית.';update()}
  finally{if(!foreground)hold(false)}
  return
 }
 processing=true
 try{
  while(running&&!foreground){
   const item=entries.find(e=>e.state===pending)
   if(!item){
    running=false;automatic=false;progress=''
    void notify('queue','התור הסתיים. '+summary())
    break
   }
   if(await hot()){
    progress='ממתין להתקררות המכשיר'
    setTimeout(pump,30000)
    break
   }
   if(!running||foreground||!entries.includes(item))continue
   hold(true)
   active=item
   const signal=(controller=new AbortController()).signal
   let savedKey='',storageProblem=false,cached=false
   try{
    const file=await readSource(item)
    for(const compact of [false,true]){
     try{
      await analyze(file,signal,s=>{progress=s;update()},()=>{},compact,savedKey,k=>savedKey=k,()=>storageProblem=true,()=>cached=true)
      item.state=cached?'כבר נשמר':'הושלם'
      break
     }catch(e){
      if(signal.aborted||compact||storageProblem)throw e
     }
    }
   }catch{
    if(!signal.aborted)item.state=savedKey?'אקורדים בלבד':'נכשל'
   }finally{
    if(storageProblem){pauseQueue();item.state='לא ניתן לשמור את התוצאה'}
    if(!signal.aborted&&!cached)void notify('item',(localStorage.getItem('private')==='yes'?'Chord Flow':item.name)+' · '+item.state)
    active=undefined;controller=undefined;progress='';update()
   }
  }
 }catch{running=false;progress='בדיקת מצב המכשיר נכשלה'}finally{processing=false;if(!foreground)hold(false);update()}
}
export function QueueSettings(){
 useQueueRefresh()
 return <>
 <label><Switch checked={charging} onChange={e=>{
  charging=e.target.checked;localStorage.setItem('charging',charging?'yes':'no')
  if(!charging&&automatic&&nativeQueue)pauseQueue()
  if(!charging)automatic=false
  paused=false;localStorage.removeItem('queue-paused')
  update();void resumeChargingQueue()
 }}/> הפעלה אוטומטית בחיבור למטען</label>
 {windows&&<label><Switch checked={preventSleep} onChange={e=>{
  preventSleep=e.target.checked;localStorage.setItem('flow-awake',preventSleep?'yes':'no')
  if(held)void background(true,preventSleep)
  update()
 }}/> מניעת שינה בזמן עיבוד בלבד</label>}
 </>
}

function useQueueRefresh(){
 const [,refresh]=useState(0)
 useEffect(()=>{
  const change=()=>refresh(n=>n+1)
  window.addEventListener('queue-change',change)
  return ()=>window.removeEventListener('queue-change',change)
 },[])
}

export function Queue({failed,showFailed}:{failed:boolean,showFailed:(v:boolean)=>void}){
 useQueueRefresh()
 const [checked,set]=useState<string[]>([])
 async function add(){
  try{
   await enqueue(await sources('pick',true))
  }catch{notifyUI('לא ניתן לגשת לקבצים')}
 }
 const failures=entries.filter(e=>e.state!==pending)
 const visible=failed?failures:entries.filter(e=>e.state===pending)
 const selected=visible.filter(e=>checked.includes(e.path))
 function retry(list:Item[]){
  for(const e of list){e.state=pending;e.request=requestId();delete e.hash}
  set([]);showFailed(false);update()
  if(!running)startQueue()
  else if(nativeQueue)void night('Append',{items:list}).then(syncNight).catch(()=>{progress='השירים ימתינו להפעלה הבאה';update()})
 }
 return <>
 {!failed&&<Tip id="queue">בחרו ״הוספת שירים״ ואז ״הפעלת התור״. רוצים להתחיל כשהמכשיר נטען? הפעילו את האפשרות בתפריט ההגדרות.</Tip>}
 <nav>{failed?<Button onClick={()=>{set([]);showFailed(false)}}>חזרה לתור</Button>:<>
 <Button onClick={add}>הוספת שירים</Button>
 <Button onClick={()=>{set([]);showFailed(true)}}>שירים שהניתוח שלהם נכשל ({failures.length})</Button></>}</nav>
 {failed&&<nav>
 <Button disabled={!failures.length} onClick={()=>retry(failures)}>ניסיון חוזר לכולם</Button>
 <Button disabled={!selected.length} onClick={()=>retry(selected)}>ניסיון חוזר לשירים שנבחרו</Button></nav>}
 {!failed&&<>
 <Button className="primary queueAction" disabled={!running&&!entries.some(e=>e.state===pending)}
 onClick={()=>running?pauseQueue():startQueue()}>
 <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
 {running?<path d="M4 3h4v14H4zM12 3h4v14h-4z"/>:<path d="M5 2l13 8-13 8z"/>}</svg>
 {running?'השהיית התור':'הפעלת התור'}</Button>
 {charging&&<small>{running?(automatic?'הופעל אוטומטית · יושהה בניתוק המטען':'הופעל ידנית · ימשיך גם ללא מטען'):paused?'מושהה עד להפעלה ידנית או חיבור מחדש':!connected?'אפשר להפעיל ידנית גם ללא מטען':''}</small>}
 <p aria-live="polite">{summary()} · {foreground?'ממתין לסיום ניתוח השיר':progress}</p>
 <small>שירים שהושלמו עוברים לניתוחים שמורים</small></>}
 {!!visible.length&&<nav>
 <Button onClick={()=>set(selected.length?[]:visible.map(e=>e.path))}>{selected.length?'ביטול הבחירה':'בחירת הכול'}</Button>
 <Button disabled={!selected.length||nativeQueue&&running} onClick={()=>{
  if(active&&selected.includes(active))controller?.abort()
  entries=entries.filter(e=>!selected.includes(e));set([]);update()
 }}>הסרה מהתור</Button></nav>}
 <table className="data"><tbody>{visible.map((e,i)=><tr className="queueEntry" key={e.path}>
  <td><label><Checkbox checked={checked.includes(e.path)} onChange={ev=>set(ev.target.checked?[...checked,e.path]:checked.filter(p=>p!==e.path))}/><bdi>{e.name}</bdi></label>
  <small> · {active===e?'מנתח':e.state}</small>
  {!failed&&i>0&&!(nativeQueue&&running)&&<Button onClick={()=>{entries.splice(entries.indexOf(e),1);entries.unshift(e);update()}}>לראש התור</Button>}</td>
 </tr>)}</tbody></table>
 </>
}
