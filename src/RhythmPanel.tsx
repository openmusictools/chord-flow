import React from 'react'
import {activeIndex} from './rhythm.js'

type Props={
 grid:{beats:number[],bars:number[],duration:number,bpm:number|null,meter:number},
 time:number, jump:(t:number)=>void, override:number, setMeter:(meter:number)=>void,
 setFirst:(i:number|null)=>void, corrected:boolean
}
export default function Rhythm({grid,time,jump,override,setMeter,setFirst,corrected}:Props){
 const {beats,bars,bpm,meter,duration}=grid
 if(!bpm)return <p>לא זוהו מספיק פעימות להערכת הקצב</p>
 const active=activeIndex(beats,time)
 const bar=activeIndex(bars,time)
 const offset=Math.max(0,Math.min(bar-1,bars.length-4))
 const start=bar<0?0:activeIndex(beats,bars[bar])
 const current=active>=0&&time<duration
 return <div className="rhythm">
  <nav aria-label="קצב ומשקל">
   <b dir="ltr">≈ {bpm} BPM</b>
   <select aria-label="משקל" value={override} onChange={e=>setMeter(Number(e.target.value))}>
    <option value="0">{override?'משקל אוטומטי':meter?'משקל משוער '+meter+'/4':'משקל לא ידוע'}</option>
    {[2,3,4,5,7].map(n=><option key={n} value={n}>{n}/4</option>)}
   </select>
   <span>פעימה {current?(meter?active-start+1:active+1):'—'}</span>
   {!!meter&&<span>תיבה {current&&bar>=0?bar+1:'—'} מתוך {bars.length}</span>}
   <button disabled={!current||!meter} onClick={()=>setFirst(active)}>כאן מתחילה תיבה</button>
   {corrected&&<button onClick={()=>{setFirst(null);setMeter(0)}}>איפוס</button>}
  </nav>
  <div className="pulse" dir="ltr">
   {meter?bars.slice(offset,offset+4).map((t,i)=>{
    const k=activeIndex(beats,t)
    return <div key={t} className={current&&offset+i===bar?'playing':''}>
     <button aria-label={'תיבה '+(offset+i+1)} onClick={()=>jump(t)}>{offset+i+1}</button>
     {beats.slice(k,k+meter).map((v,j)=><button key={v} title={v.toFixed(2)+'s'}
       aria-label={'תיבה '+(offset+i+1)+' פעימה '+(j+1)}
       aria-current={current&&k+j===active} onClick={()=>jump(v)}>●</button>)}
    </div>
   }):beats.slice(Math.max(0,active-3),Math.max(0,active-3)+8).map(t=>
    <button key={t} aria-label={t.toFixed(2)+'s'} aria-current={beats[active]===t} onClick={()=>jump(t)}>●</button>)}
  </div>
 </div>
}
