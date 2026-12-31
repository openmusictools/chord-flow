import LinearProgress from '@mui/material/LinearProgress'
import Button from '@mui/material/Button'
import React,{useEffect,useRef,useState} from 'react'
import {night} from './platform'
import {choices} from './choices.js'
import {label,type Segment} from './music'

export function Choices({a,b,c,start,end,count,lv,shift,finish}:{a:number,b:number,c:string,start:number,end:number,count:number,lv:any,shift:number,finish:(edit?:Segment)=>void}){
 const [group,scope]=useState(false)
 const from=group?start:a,to=group?end:b
 const dialog=useRef<HTMLDialogElement>(null)
 const [result,set]=useState<{name:string,percent:number}[]>([])
 const [notice,msg]=useState('מחפש אקורדים מתאימים…')
 useEffect(()=>{
  const d=dialog.current!
  if(!d.open)d.showModal()
  let live=true
  function back(e:Event){e.preventDefault();d.close()}
  window.addEventListener('flow-back',back)
  async function run(){
   if(!lv)throw Error()
   const templates=await (await fetch('./lv/chords.json')).json()
   const items=await choices(lv,from,to,templates,(start:number,count:number)=>night('Frame',{hash:lv.native,lv:start,count,bt:0}))
   if(live){set(items);msg(items.length?'':'אין הצעות מעל 2%')}
  }
  run().catch(()=>{if(live)msg('כדי לקבל הצעות, פתחו את ״פרטי השיר״ ובחרו בניתוח מחדש.')})
  return ()=>{live=false;window.removeEventListener('flow-back',back)}
 },[from,to,lv])
 return <dialog ref={dialog} className="choices" aria-label="בחירת אקורד" onClose={()=>finish()}>
  <nav><Button aria-label="סגירה" onClick={()=>finish()}>×</Button><strong>בחירת אקורד</strong></nav>
  <nav>{[false,true].map(v=><Button key={String(v)} disabled={v&&count===1} aria-pressed={group===v} onClick={()=>{
   if(v!==group){set([]);msg('מחפש אקורדים מתאימים…');scope(v)}
  }}>{v?'לכל הרצף ('+count+' פעימות)':'לפעימה הזו בלבד'}</Button>)}</nav>
  <p>כעת <b dir="ltr">{label(c,shift)}</b> · האחוזים עוזרים להשוות בין האפשרויות. האקורד בטבלה נקבע גם לפי מה שמתנגן לפניו ואחריו.</p>
  {notice&&<p role="status">{notice}</p>}
  {result.map(({name,percent})=><Button className="candidate" aria-pressed={c===name} dir="ltr" key={name} onClick={()=>finish([from,to,name])}><b>{label(name,shift)}</b><LinearProgress aria-label={label(name,shift)} variant="determinate" value={Math.min(100,percent)} sx={{flex:1,height:7,borderRadius:4}}/><span>{percent.toFixed(1)}%</span></Button>)}
 </dialog>
}
