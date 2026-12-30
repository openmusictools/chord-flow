import React from 'react'
import {keys} from './preference.js'
import {meterText} from './meter.js'
export function Changes({grid,changes,save,player,manual}:any){
 if(!grid?.bars.length)return null
 const options=grid.bars.slice(1)
 function commit(items:any[]){
  save({changes:items.sort((a,b)=>a.time-b.time)})
 }
 function add(){
  const free=options.filter(t=>!changes.some(c=>c.time===t))
  const time=free.find(t=>t>=player.current.currentTime)??free[0]
  if(time!=null)commit([...changes,{time,key:changes[0].key}])
 }
 return <details><summary>מעברי סולם ומשקל · {changes.length-1} מעברי סולם</summary>
 {grid.runs?.map(r=><button key={r.time} onClick={()=>player.current.currentTime=r.time}>{r.time.toFixed(1)}s · {meterText(r)}</button>)}
 <p>סולם הפתיחה <bdi>{changes[0].key}</bdi>. תיקון סולם המקור זמין במסך הנגינה.</p>
 {changes.slice(1).map((c,j)=>{
  function update(p:any){commit(changes.map((v,i)=>i===j+1?{...v,...p,suspect:false}:v))}
  return <div className="sectionEdit" key={c.time}>
   <button onClick={()=>player.current.currentTime=c.time}>מעבר ל־{c.time.toFixed(1)} שנ׳</button>
   <select aria-label="תחילת מעבר" value={c.time} onChange={e=>update({time:+e.target.value})}>{options.map((t,i)=><option key={t} value={t} disabled={t!==c.time&&changes.some(x=>x.time===t)}>תיבה {i+2}</option>)}</select>
   <select aria-label="סולם מקומי" value={c.key} onChange={e=>update({key:e.target.value})}>{keys.map(k=><option key={k}>{k}</option>)}</select>
   {c.suspect&&<button onClick={()=>update({})}>מעבר בספק · אישור</button>}
   <button onClick={()=>commit(changes.filter(v=>v!==c))}>מחיקה</button></div>
 })}
 <button disabled={changes.length>=grid.bars.length} onClick={add}>הוספת מעבר</button>
 {manual&&<button onClick={()=>save({changes:undefined})}>שחזור הזיהוי האוטומטי</button>}</details>
}
