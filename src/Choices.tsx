import React,{useEffect,useRef,useState} from 'react'
import {night} from './platform'
import {choices} from './choices.js'
import {label,type Segment} from './music'

export function Choices({a,b,lv,shift,finish}:{a:number,b:number,lv:any,shift:number,finish:(edit?:Segment)=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [result,set]=useState<{name:string,percent:number}[]>([])
 const [notice,msg]=useState('מחשב התאמה…')
 useEffect(()=>{
  const d=dialog.current!
  d.showModal()
  let live=true
  function back(e:Event){e.preventDefault();d.close()}
  window.addEventListener('flow-back',back)
  async function run(){
   if(!lv)throw Error()
   const templates=await (await fetch('./lv/chords.json')).json()
   const items=await choices(lv,a,b,templates,(start:number,count:number)=>night('Frame',{hash:lv.native,lv:start,count,bt:0}))
   if(live){set(items);msg(items.length?'':'אין הצעות מעל 2%')}
  }
  run().catch(()=>{if(live)msg('נתוני המודל חסרים. ניתן לנתח מחדש דרך פרטי השיר.')})
  return ()=>{live=false;window.removeEventListener('flow-back',back)}
 },[])
 return <dialog ref={dialog} className="choices" onClose={()=>finish()}>
  <nav><button aria-label="סגירה" onClick={()=>finish()}>×</button><strong>בחירת אקורד לפעימה</strong></nav>
  <small>אחוזי התאמה יחסיים לפי נתוני המודל. אין בהם ודאות שהאקורד נכון.</small>
  {notice&&<p>{notice}</p>}
  {result.map(({name,percent})=><button dir="ltr" key={name} onClick={()=>finish([a,b,name])}><b>{label(name,shift)}</b><meter min={0} max={100} value={percent}/>{percent.toFixed(1)}%</button>)}
 </dialog>
}
