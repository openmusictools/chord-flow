import Button from '@mui/material/Button'
import ButtonGroup from '@mui/material/ButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import {move} from './preference.js'
import React,{useEffect,useRef,useState} from 'react'
import {estimate,type Segment} from './music'
import {displayLock} from './platform'
export function Tip({id,children}:{id:string,children:React.ReactNode}){
 const key='tip-1-'+id
 const [seen,set]=useState(()=>!!localStorage.getItem(key))
 useEffect(()=>{
  function reset(){set(false)}
  window.addEventListener('tips-reset',reset)
  return ()=>window.removeEventListener('tips-reset',reset)
 },[])
 return seen?null:<div className="hint"><span>{children}</span><Button onClick={()=>{localStorage.setItem(key,'1');set(true)}}>הבנתי</Button></div>
}
export function useDisplay(on:boolean){
 useEffect(()=>{
  if(!on)return
  let token=0,release:(()=>void)|undefined
  async function update(){
   const request=++token
   release?.();release=undefined
   if(document.hidden||localStorage.keepScreen==='off')return
   try{
    const stop=await displayLock()
    if(token!==request)stop()
    else release=stop
   }catch{}
  }
  void update()
  document.addEventListener('visibilitychange',update)
  window.addEventListener('screen-setting',update)
  return ()=>{token++;release?.();document.removeEventListener('visibilitychange',update);window.removeEventListener('screen-setting',update)}
 },[on])
}
export function Keys({source,rows,shift,change}:{source:string,rows:Segment[],shift:number,change:(n:number)=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  function back(e:Event){if(ref.current?.open){e.preventDefault();ref.current.close()}}
  window.addEventListener('flow-back',back)
  return ()=>window.removeEventListener('flow-back',back)
 },[])
 return <div className="keyButtons" dir="ltr">
  <ButtonGroup size="small" aria-label="טרנספוזיציה">
   <Button aria-label="הורדה בחצי טון" onClick={()=>change(shift===-6?5:shift-1)}>−</Button>
   <Tooltip title="בחירת סולם יעד" describeChild><Button aria-label="בחירת סולם יעד" onClick={()=>ref.current?.showModal()}><span className="shiftValue" key={shift}>{shift}</span></Button></Tooltip>
   <Button aria-label="העלאה בחצי טון" onClick={()=>change(shift===6?-5:shift+1)}>+</Button>
  </ButtonGroup>
  <dialog dir="rtl" className="choices" ref={ref}>
   <nav><Button aria-label="סגירה" onClick={()=>ref.current?.close()}>×</Button><strong>בחירת סולם יעד</strong></nav>
   <p>בחרו סולם לנגינה. המספר ליד כל סולם מציין בכמה חצאי טון הוא שונה מהמקור.</p>
   <div className="keyGrid" dir="ltr">{Array.from({length:12},(_,i)=>i<6?i:i===6&&shift>=0?6:i-12).map(n=>
    <Button key={n} aria-pressed={n===shift} onClick={()=>{change(n);ref.current?.close()}}>
     {move(source,n)} <small>{n===0?'מקור':(n>0?'+':'')+n}</small>
    </Button>)}</div>
  </dialog>
 </div>
}
