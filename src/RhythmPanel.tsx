import React,{useMemo,useEffect,useRef} from 'react'
import {activeIndex,beatSpan} from './rhythm.js'
import {label,type Segment} from './music'

type Props={
 grid:{beats:number[],bars:number[],duration:number,bpm:number|null,meter:number}|null,
 rows:Segment[], index:number, shift:number, simple:boolean,
 time:number, jump:(t:number)=>void, override:number, setMeter:(meter:number)=>void
}
export default function Rhythm({grid,time,jump,override,setMeter,rows,index,shift,simple}:Props){
 const rail=useRef<HTMLDivElement>(null)
 const active=grid?activeIndex(grid.beats,time):-1
 const cards=useMemo(()=>rows.map(([a,b,c])=>{
  const marks=[]
  const count=grid?beatSpan(grid.beats,a,b):null
  if(grid){
   const {beats,bars}=grid
   for(let k=Math.max(0,activeIndex(beats,a));k<beats.length&&beats[k]<b;k++){
    if(beats[k]<a)continue
    const bar=activeIndex(bars,beats[k])
    const first=bar<0?0:activeIndex(beats,bars[bar])
    marks.push({k,t:beats[k],bar:bar+1,num:k-first+1})
   }
  }
  return {a,b,name:label(c,shift,simple),marks,count}
 }),[rows,grid,shift,simple])
 useEffect(()=>{
  const el=rail.current
  const target=el?.querySelector<HTMLElement>('[aria-current=true]')??el?.querySelector<HTMLElement>('#current')
  if(!el||!target)return
  const pos=target.getBoundingClientRect().left-el.getBoundingClientRect().left
  if(pos<12||pos+target.offsetWidth>el.clientWidth-12||!active)
   el.scrollLeft+=pos+(target.offsetWidth-el.clientWidth)/2
 },[index,active,grid])
 return <>
 {grid&&<div className="rhythm">{grid.bpm?<nav aria-label="קצב ומשקל">
  <b dir="ltr">≈ {grid.bpm} BPM</b>
  <select aria-label="משקל" value={override} onChange={e=>setMeter(Number(e.target.value))}>
   <option value="0">{override?'משקל אוטומטי':grid.meter?'משקל משוער '+grid.meter+'/4':'משקל לא ידוע'}</option>
   {[2,3,4,5,7].map(n=><option key={n} value={n}>{n}/4</option>)}
  </select>
  {!!override&&<button onClick={()=>setMeter(0)}>איפוס</button>}
 </nav>:<span>לא זוהו מספיק פעימות להערכת הקצב</span>}</div>}
 <div className="track" ref={rail} dir="ltr">{cards.map(({a,b,name,marks,count},i)=>
  <div key={a} id={i===index?'current':undefined} className="segment" style={{minWidth:Math.max(108,(b-a)*42,marks.length*32)}}>
   <button className="chord" onClick={()=>jump(a)}>{name}
    <small dir="rtl"><bdi>{(b-a).toFixed(2)}s</bdi>{count!==null&&(' · '+(count===0?'פחות מפעימה':count===1?'פעימה אחת':count+' פעימות'))}</small>
   </button>
   <div className="marks">{marks.map(({k,t,bar,num})=>
    <button key={k} onClick={()=>jump(t)} aria-current={active===k&&time<grid!.duration}
     aria-label={(bar?'תיבה '+bar+' ':'')+'פעימה '+num}
     className={bar&&num===1?'bar':''}>●{bar>0&&num===1&&<sup>{bar}</sup>}</button>)}</div>
  </div>)}</div></>
}
