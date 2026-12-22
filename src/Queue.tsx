import React,{useEffect,useState} from 'react'
import {background,windows,hot,installed,sources,readSource,isCharging,notify,type Source} from './platform'
import {analyze} from './analysis'
type Item=Source&{state:string}
const key='flow-queue-1'
let entries:Item[]=JSON.parse(localStorage.getItem(key)||'[]')
let preventSleep=localStorage.getItem('flow-awake')==='yes'
let held=false
function hold(on:boolean){
 if(held===on)return
 held=on
 void background(on,preventSleep).catch(()=>{held=false;progress='לא ניתן להפעיל עיבוד ברקע';update()})
}
window.addEventListener('flow-stop',()=>{running=false;controller?.abort();hold(false);update()})
window.addEventListener('flow-power',async()=>{
 if(charging&&running){
  if(!(await isCharging()))controller?.abort()
  else void pump()
 }
})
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
export function resumeChargingQueue(){
 if(installed()&&charging&&entries.some(e=>e.state===pending)){running=true;void pump()}
}
export function foregroundAnalysis(on:boolean){
 foreground=on
 if(!on&&!processing&&!running)hold(false)
 if(on){hold(true);controller?.abort()}
 else void pump()
}
async function pump(){
 if(!running||processing||foreground)return
 processing=true
 try{
  while(running&&!foreground){
   const item=entries.find(e=>e.state===pending)
   if(!item){
    running=false
    void notify('queue','התור הסתיים. '+summary())
    break
   }
   if(await hot()){
    progress='ממתין להתקררות המכשיר'
    setTimeout(pump,30000)
    break
   }
   if(charging&&!(await isCharging())){
    progress='ממתין לחיבור מטען'
    setTimeout(pump,15000)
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
    if(storageProblem){running=false;item.state='שגיאת אחסון'}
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
 <nav><button onClick={add}>הוסף</button>
 <button onClick={()=>set(checked.length?[]:entries.map(e=>e.path))}>{checked.length?'בטל בחירה':'בחר הכול'}</button>
 <button disabled={!checked.length} onClick={()=>{
  if(active&&checked.includes(active.path))controller?.abort()
  entries=entries.filter(e=>!checked.includes(e.path));set([]);update()
 }}>מחק מהתור</button></nav>
 <label><input type="checkbox" checked={charging} onChange={e=>{
  charging=e.target.checked;localStorage.setItem('charging',charging?'yes':'no')
  if(charging&&entries.some(e=>e.state===pending))running=true
  update();void pump()
 }}/> הפעל ניתוח בעת טעינה בלבד</label>
 {windows&&<label><input type="checkbox" checked={preventSleep} onChange={e=>{
  preventSleep=e.target.checked;localStorage.setItem('flow-awake',preventSleep?'yes':'no')
  if(held)void background(true,preventSleep)
  update()
 }}/> מניעת שינה בזמן עיבוד בלבד</label>}
 <button className="primary" disabled={!entries.length} onClick={()=>{
  running=!running
  if(!running){progress='';controller?.abort()}
  else void pump()
  update()
 }}>{running?'השהה':'הפעל ניתוח כעת'}</button>
 <progress max={entries.length||1} value={doneCount()}/>
 <p>{summary()}</p><p>{foreground?'ממתין לניתוח ידני':progress}</p>
 {entries.map((e,i)=><div className="queueRow" key={e.path}>
  <label><input type="checkbox" checked={checked.includes(e.path)} onChange={ev=>set(ev.target.checked?[...checked,e.path]:checked.filter(p=>p!==e.path))}/>{e.name}</label>
  <small>{active===e?'מנתח':e.state}</small>
  {i>0&&<button onClick={()=>{entries.splice(i,1);entries.unshift(e);update()}}>לראש התור</button>}
  {(done(e)||e.state==='אקורדים בלבד')&&<button onClick={async()=>{
   try{open(await readSource(e))}catch{alert('הקובץ אינו זמין. יש לפתוח אותו ידנית.')}
  }}>פתיחה</button>}
  {!done(e)&&e.state!==pending&&<button onClick={()=>{e.state=pending;update()}}>נסה שוב</button>}
 </div>)}
 </>
}
