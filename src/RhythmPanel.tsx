import {meterText} from './meter.js'
import {LocalPlayer,type PlayerRef} from './Player'
import React,{useMemo,useEffect,useRef} from 'react'
import {activeIndex,beatCells,degree} from './rhythm.js'
import {notation,label,estimate,rootIndex,type Segment} from './music'

type Props={
 degrees:boolean,player:PlayerRef,sol:boolean,
 grid:{beats:number[],bars:number[],duration:number,bpm:number|null,meter:number,numerator:number,denominator:number}|null,
 rows:Segment[], index:number, shift:number, simple:boolean,
 time:number, jump:(t:number)=>void, override:number, setMeter:(meter:number)=>void
}
export default function Rhythm({grid,time,jump,override,setMeter,rows,index,shift,simple,player,sol,degrees}:Props){
 const rail=useRef<HTMLDivElement>(null)
 const [width,resize]=React.useState(300)
 const meter=grid?.meter||1
 const columns=meter*Math.max(1,Math.min(meter===1?16:4,Math.floor(width/(meter*66))))
 const cells=useMemo(()=>{
  const key=degrees?estimate(rows,shift):''
  return (beatCells(rows,grid) as {a:number,b:number,c:string}[]).map(({a,b,c})=>({a,b,c,name:notation(label(c,shift,simple),sol),number:degrees?degree(key,rootIndex(c,shift)):''}))
 },[rows,grid,shift,simple,sol,degrees])
 const first=grid?.bars.length?grid.beats.indexOf(grid.bars[0])%meter:0
 const padding=(meter-first)%meter
 const lines=useMemo(()=>Array.from({length:Math.ceil((padding+cells.length)/columns)},(_,i)=>
  Array.from({length:columns},(_,j)=>i*columns+j-padding)),[cells,columns,padding])
 const active=grid?.beats.length?activeIndex(grid.beats,time):index
 useEffect(()=>{
  const el=rail.current!
  const observer=new ResizeObserver(()=>resize(el.clientWidth))
  observer.observe(el)
  return ()=>observer.disconnect()
 },[])
 useEffect(()=>{
  const el=rail.current!, audio=player.current!
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let frame=0,hold=0,prev=-1
  const times=cells.map(c=>c.a)
  const buttons=el.querySelectorAll<HTMLElement>('.chord')
  function draw(){
   cancelAnimationFrame(frame)
   const t=audio.currentTime,k=activeIndex(times,t)
   const button=buttons[k]
   if(button){
    const {a,b}=cells[k]
    if(!reduced.matches)button.style.setProperty('--fill',Math.min(100,100*(t-a)/(b-a))+'%')
    if(prev!==k&&performance.now()>hold){
     const top=button.offsetTop
     if(top<el.scrollTop||top+button.offsetHeight>el.scrollTop+el.clientHeight)
      el.scrollTo({top:top-(el.clientHeight-button.offsetHeight)/2,behavior:reduced.matches?'auto':'smooth'})
     prev=k
    }
   }
   if(!audio.paused&&!audio.ended)frame=requestAnimationFrame(draw)
  }
  function suspend(){hold=performance.now()+1800}
  function resume(){hold=0;prev=-1;draw()}
  for(const event of ['play','seeked','pause','ended'])audio.addEventListener(event,resume)
  for(const event of ['pointerdown','touchmove','wheel'])el.addEventListener(event,suspend,{passive:true})
  draw()
  return ()=>{
   cancelAnimationFrame(frame)
   for(const event of ['play','seeked','pause','ended'])audio.removeEventListener(event,resume)
   for(const event of ['pointerdown','touchmove','wheel'])el.removeEventListener(event,suspend)
  }
 },[cells,lines,player])
 return <>
 {grid&&<div className="rhythm">{grid.bpm?<nav aria-label="קצב ומשקל">
  <b dir="ltr">≈ {grid.bpm} BPM</b>
  <select aria-label="משקל" value={override} onChange={e=>setMeter(Number(e.target.value))}>
   <option value="0">{override?'משקל אוטומטי':(grid.denominator?'משקל משוער ':'')+meterText(grid)}</option>
   {[2,3,4,5,7].map(n=><option key={n} value={n}>{n}/4</option>)}
   {[6,9,12].map(n=><option key={n} value={n}>{n}/8</option>)}
  </select>
  {!!override&&<button onClick={()=>setMeter(0)}>איפוס</button>}
 {grid.denominator===8&&<small>{grid.meter} פעימות בתיבה · 3 שמיניות בפעימה</small>}
 </nav>:<span>לא זוהו מספיק פעימות להערכת הקצב</span>}</div>}
 <div className="track score" ref={rail} dir="ltr">
 <table aria-label={grid?.beats.length?'טבלת פעימות':'אקורדים לפי סדר הנגינה'}><tbody>{lines.map((line,r)=>
  <tr key={r}>{line.map((k,j)=>{
   const cell=cells[k]
   if(!cell)return <td key={j}/>
   const repeat=!!grid?.beats.length&&j>0&&cells[k-1]?.c===cell.c
   return <td key={j} className={j&&meter>1&&j%meter===0?'measure':''}>
   <button className="chord" aria-label={cell.name+' · '+(k+1)} aria-current={active===k&&time<cell.b} onClick={()=>jump(cell.a)}>
   {!repeat&&cell.number&&<small>{cell.number}</small>}
   <span style={{fontSize:Math.min(22,Math.max(9,width/columns/Math.max(3,cell.name.replace(/[\u2067\u2069]/g,'').length)*1.23))}}>{repeat?'/':cell.name}</span>
   </button></td>
  })}</tr>)}</tbody></table></div></>
}
