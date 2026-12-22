import React,{useEffect,useState} from 'react'
import {night,nativeQueue,background,windows,hot,installed,sources,readSource,isCharging,notify,type Source} from './platform'
import {acceptNightResult} from './cache.js'
import {analyze} from './analysis'
type Item=Source&{state:string,hash?:string}
const key='flow-queue-1'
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
let nightActive=false,refreshing=false,refreshAgain=false
async function syncNight(){
 if(!nativeQueue)return
 if(refreshing){refreshAgain=true;return}
 refreshing=true
 try{
  const status=await night('Status')
  if(status.singleActive||foreground)return
  for(const item of status.jobs as Item[]){
   const e=entries.find(x=>x.path===item.path)
   if(!e||e.state!==pending||item.state===pending)continue
   if(item.hash){
    const result=await night('Result',{hash:item.hash})
    if(result)await acceptNightResult(item.hash,e,result)
    e.hash=item.hash
   }
   e.state=item.state
  }
  nightActive=status.running
  active=entries.find(e=>e.path===status.current)
  if(status.running){running=true;progress=status.progress}
  else if(!foreground){running=false;progress=status.progress}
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
 if(nativeQueue){void night('Pause');nightActive=false;active=undefined}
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
 const count=(status:string)=>entries.filter(e=>e.state===status).length
 return [doneCount()+' מתוך '+entries.length+' הושלמו',...['כבר נשמר','אקורדים בלבד','נכשל','שגיאת אחסון'].filter(count).map(s=>s+' · '+count(s))].join('  |  ')
}
const doneCount=()=>entries.filter(done).length
function update(){
 localStorage.setItem(key,JSON.stringify(entries))
 window.dispatchEvent(new Event('queue-change'))
}
window.addEventListener('flow-enqueue',e=>{
 for(const item of (e as CustomEvent<Source[]>).detail){
  if(!entries.some(old=>old.path===item.path))entries.push({...item,state:pending})
 }
 update()
 resumeChargingQueue()
})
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
if(windows)setInterval(()=>{if(charging&&entries.some(e=>e.state===pending))void resumeChargingQueue()},10000)
export function foregroundAnalysis(on:boolean){
 foreground=on
 if(!on&&!processing&&!running)hold(false)
 if(on){
  if(nativeQueue&&nightActive){void night('Pause');nightActive=false}
  if(!nativeQueue)hold(true)
  controller?.abort()
 }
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
  }catch{nightActive=false;running=false;progress='לא ניתן להפעיל את שירות הלילה. פתחו את האפליקציה ולחצו על הפעלה.';update()}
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
    if(storageProblem){pauseQueue();item.state='שגיאת אחסון'}
    if(!signal.aborted)void notify('item',(localStorage.getItem('private')==='yes'?'Chord Flow':item.name)+' · '+item.state)
    active=undefined;controller=undefined;progress='';update()
   }
  }
 }catch{running=false;progress='בדיקת מצב המכשיר נכשלה'}finally{processing=false;if(!foreground)hold(false);update()}
}
export function Queue({open}:{open:(file:File)=>void}){
 const [,refresh]=useState(0)
 const [checked,set]=useState<string[]>([])
 useEffect(()=>{
  const change=()=>refresh(n=>n+1)
  window.addEventListener('queue-change',change)
  return ()=>window.removeEventListener('queue-change',change)
 },[])
 async function add(){
  try{
   for(const item of await sources('pick',true)){
    if(!entries.some(e=>e.path===item.path))entries.push({...item,state:pending})
   }
   update()
   resumeChargingQueue()
  }catch{alert('לא ניתן לגשת לקבצים')}
 }
 return <>
 <p>ניתוח ללא השמעה, שיר אחד בכל פעם. יש להשאיר את היישום פתוח. כיבוי המסך עשוי להשהות את העיבוד.</p>
 <nav><button disabled={nativeQueue&&running} onClick={add}>הוסף</button>
 <button onClick={()=>set(checked.length?[]:entries.map(e=>e.path))}>{checked.length?'בטל בחירה':'בחר הכול'}</button>
 <button disabled={!checked.length||(nativeQueue&&running)} onClick={()=>{
  if(active&&checked.includes(active.path))controller?.abort()
  entries=entries.filter(e=>!checked.includes(e.path));set([]);update()
 }}>מחק מהתור</button></nav>
 <label><input type="checkbox" checked={charging} onChange={e=>{
  charging=e.target.checked;localStorage.setItem('charging',charging?'yes':'no')
  if(!charging&&automatic&&nativeQueue)pauseQueue()
  if(!charging)automatic=false
  paused=false;localStorage.removeItem('queue-paused')
  update();void resumeChargingQueue()
 }}/> הפעלה אוטומטית בחיבור למטען</label>
 {windows&&<label><input type="checkbox" checked={preventSleep} onChange={e=>{
  preventSleep=e.target.checked;localStorage.setItem('flow-awake',preventSleep?'yes':'no')
  if(held)void background(true,preventSleep)
  update()
 }}/> מניעת שינה בזמן עיבוד בלבד</label>}
 <button className="primary queueAction" disabled={!running&&!entries.some(e=>e.state===pending)}
 onClick={()=>running?pauseQueue():startQueue()}>
 <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
 {running?<path d="M4 3h4v14H4zM12 3h4v14h-4z"/>:<path d="M5 2l13 8-13 8z"/>}</svg>
 {running?'השהה':'הפעל ניתוח כעת'}</button>
 {charging&&<small>{running?(automatic?'הופעל אוטומטית · יושהה בניתוק המטען':'הופעל ידנית · ימשיך גם ללא מטען'):paused?'מושהה עד להפעלה ידנית או חיבור מחדש':!connected?'אפשר להפעיל ידנית גם ללא מטען':''}</small>}
 <progress max={entries.length||1} value={doneCount()}/>
 <p>{summary()}</p><p>{foreground?'ממתין לניתוח ידני':progress}</p>
 {entries.map((e,i)=><div className="queueRow" key={e.path}>
  <label><input type="checkbox" checked={checked.includes(e.path)} onChange={ev=>set(ev.target.checked?[...checked,e.path]:checked.filter(p=>p!==e.path))}/>{e.name}</label>
  <small>{active===e?'מנתח':e.state}</small>
  {i>0&&!(nativeQueue&&running)&&<button onClick={()=>{entries.splice(i,1);entries.unshift(e);update()}}>לראש התור</button>}
  {(done(e)||e.state==='אקורדים בלבד')&&<button onClick={async()=>{
   try{open(await readSource(e))}catch{alert('הקובץ אינו זמין. יש לפתוח אותו ידנית.')}
  }}>פתיחה</button>}
  {!done(e)&&e.state!==pending&&!(nativeQueue&&running)&&<button onClick={()=>{e.state=pending;update()}}>נסה שוב</button>}
 </div>)}
 </>
}
