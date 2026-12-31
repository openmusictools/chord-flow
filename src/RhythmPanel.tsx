import {Choice,Option} from './Choice'
import Button from '@mui/material/Button'
import {owner} from './quiz.js'
import {Choices} from './ChordPicker'
import {meterText} from './meter.js'
import {LocalPlayer,type PlayerRef} from './Player'
import React,{useMemo,useEffect,useRef} from 'react'
import {meterAt,measures,scoreLines,questionSpan,activeIndex,beatCells,degree} from './rhythm.js'
import {notation,label,estimate,rootIndex,type Segment} from './music'

type Props={quiz?:{start:number,end:number,until:number},target:string,words:any,write:any,
 degrees:boolean,player:PlayerRef,edit:(e:Segment)=>void,
 grid:{runs?:any[],beats:number[],bars:number[],duration:number,bpm:number|null,meter:number,numerator:number,denominator:number}|null,
 rows:Segment[], index:number, shift:number, simple:boolean,
 time:number, jump:(t:number)=>void, override:number, setMeter:(meter:number)=>void
}
function tap(node:HTMLButtonElement,event?:React.PointerEvent){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const rect=node.getBoundingClientRect()
 const x=event?(event.clientX-rect.left)/rect.width:.5
 const y=event?(event.clientY-rect.top)/rect.height:.5
 node.style.setProperty('--tap-x',100*x+'%')
 node.style.setProperty('--tap-y',100*y+'%')
 node.classList.remove('tapped')
 void node.offsetWidth
 node.classList.add('tapped')
 const clear=()=>node.classList.remove('tapped')
 node.onanimationend=clear
 node.onanimationcancel=clear
}

export default function Rhythm({quiz,target,words,write,grid,time,jump,override,setMeter,rows,index,shift,simple,player,edit,degrees}:Props){
 const [selected,select]=React.useState<{a:number,b:number,c:string,start:number,end:number,count:number}>()
 const timer=useRef(0),pressed=useRef(false)
 function cancel(){clearTimeout(timer.current)}
 useEffect(()=>cancel,[])
 function choose(cell:typeof cells[number]){
  cancel()
  if(quiz||!grid?.beats.length)return
  pressed.current=true
  let left=cells.indexOf(cell),right=left
  while(left>0&&cells[left-1].c===cell.c)left--
  while(right+1<cells.length&&cells[right+1].c===cell.c)right++
  select({...cell,start:cells[left].a,end:cells[right].b,count:right-left+1})
 }
 const rail=useRef<HTMLDivElement>(null)
 const [width,resize]=React.useState(300)
 const meter=grid?.meter||1
 const columns=Math.max(meter,Math.min(16,Math.floor(width/60)))
 const signature=grid?.runs?.length?meterAt(grid.runs,time):grid
 const cells=useMemo(()=>{

  return (beatCells(rows,grid) as {a:number,b:number,c:string}[]).map(({a,b,c},i)=>{
   if(quiz&&i===0)a=0
   const span=questionSpan({a,b},quiz)
   if(span)c=rows[index][2]
   if(quiz&&c==='N')return {a,b,c,name:'𝄽',number:''}
   const masked=quiz&&(span?index:owner(rows,a,b,c))>quiz.until
   if(masked)return {a,b,c:'?',name:'?',number:degrees?'?':''}
   return {a,b,c,name:label(c,shift,simple),number:degrees?degree(target,rootIndex(c,shift)):''}
  })
 },[rows,grid,shift,simple,degrees,target,quiz?.start,quiz?.end,quiz?.until,quiz?index:null])
 const bars=useMemo(()=>measures(grid,cells.length),[grid,cells.length])
 const starts=useMemo(()=>new Map(bars.map(b=>[b[0],b.length])),[bars])
 const lines=useMemo(()=>scoreLines(bars,columns,grid),[bars,columns,grid])
 const active=grid?.beats.length?Math.max(quiz?0:-1,activeIndex(grid.beats,time)):index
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
  const tr=el.querySelectorAll('tr')
  el.style.paddingBottom=''
  if(tr.length>2&&el.scrollHeight>el.clientHeight)el.style.paddingBottom=Math.max(0,el.clientHeight-tr[0].offsetHeight*2)+'px'
  function draw(){
   cancelAnimationFrame(frame)
   const t=audio.currentTime,k=activeIndex(times,t)
   const button=quiz && (t>=quiz.end||t<quiz.start) ? el.querySelector<HTMLElement>('.asking') : buttons[k]
   if(button){
    const {a,b}=cells[k]||cells[0]
    if(!reduced.matches)button.style.setProperty('--fill',Math.max(0,Math.min(100,100*(t-a)/(b-a)))+'%')
    if(prev!==k&&performance.now()>hold){
     const row=button.closest('tr')!
     const before=row.previousElementSibling as HTMLElement|null
     const top=before&&before.offsetHeight+row.offsetHeight<=el.clientHeight?before.offsetTop:row.offsetTop
     if(prev<0||buttons[prev]?.closest('tr')!==row)
      el.scrollTo({top,behavior:reduced.matches?'auto':'smooth'})
     prev=k
    }
   }
   if(!audio.paused&&!audio.ended)frame=requestAnimationFrame(draw)
  }
  function suspend(){prev=-1;hold=performance.now()+1800}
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
 {grid&&!quiz&&<div className="rhythm">{grid.bpm?<nav aria-label="קצב ומשקל">
  <b dir="ltr">≈ {grid.bpm} BPM</b>
  <Choice inputProps={{'aria-label':'משקל'}} value={override} onChange={e=>setMeter(Number(e.target.value))}>
   <Option value="0">{override?'משקל אוטומטי':(signature.denominator?'משקל משוער ':'')+meterText(signature)}</Option>
   {[2,3,4,5,7].map(n=><Option key={n} value={n}>{n}/4</Option>)}
   {[6,9,12].map(n=><Option key={n} value={n}>{n}/8</Option>)}
  </Choice>
  {!!override&&<Button onClick={()=>setMeter(0)}>איפוס</Button>}
 {signature.denominator===8&&<small>{signature.meter} פעימות בתיבה · 3 שמיניות בפעימה</small>}
 </nav>:<span>אין מספיק פעימות לחישוב הקצב. אפשר להמשיך לנגן לפי האקורדים.</span>}</div>}
 {selected&&<Choices {...selected} shift={shift} lv={(rows as any).detail} finish={e=>{select(undefined);if(e)edit(e)}}/>}
 <div className="track score" ref={rail} dir="ltr">
 <table aria-label={grid?.beats.length?'טבלת פעימות':'אקורדים לפי סדר הנגינה'}><tbody>{lines.map((line,r)=>
  <React.Fragment key={r}>
 <tr>{line.map((k,j)=>{
   const cell=cells[k]
   if(!cell)return <td aria-hidden="true" className="gap" key={j}/>
   const span=questionSpan(cell,quiz)
   const repeat=!span&&cell.c!=="?"&&cell.c!=="N"&&!!grid?.beats.length&&j>0&&cells[k-1]?.name===cell.name
   return <td key={j} className={j&&starts.has(k)?'measure':''}>
   <button className={span?"chord asking":"chord"} aria-label={cell.name+' · '+(k+1)} aria-current={active===k&&time<cell.b&&(!quiz||time>=quiz.start&&time<quiz.end)} onPointerDown={e=>{
     if(quiz)return
     cancel();pressed.current=false
     if(e.button===0){
      tap(e.currentTarget,e)
      timer.current=window.setTimeout(()=>choose(cell),520)
     }
    }}
    onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
    onContextMenu={e=>{e.preventDefault();choose(cell)}}
    onKeyDown={e=>{if(e.key==='F2'){e.preventDefault();choose(cell)}}}
    onClick={e=>{
     if(!quiz&&(!pressed.current||e.detail===0)){
      if(e.detail===0)tap(e.currentTarget)
      jump(cell.a)
     }
     pressed.current=false
    }}>
   {span&&<i className="questionBand" aria-hidden style={{left:span.left+"%",width:span.width+"%"}}/>}
   {!repeat&&cell.number&&<small>{cell.number}</small>}
   <span style={{fontSize:repeat?20:Math.min(22,Math.max(9,width/line.length/Math.max(3,cell.name.replace(/[\u2067\u2069]/g,'').length)*1.23))}}>{repeat?'/':cell.name}</span>
   </button></td>
  })}</tr>
 {words&&grid?.bars.length>0&&<tr>{line.map((i,j)=>{
  if(i<0)return <td className="gap" key={"gap"+j}/>
  if(!starts.has(i))return null
  const k=String(Math.round(1000*(cells[Math.max(0,i)]?.a||0)))
  return <td className="word2" style={{flexGrow:starts.get(i)}} key={i} colSpan={starts.get(i)}>{i<cells.length&&<input dir="auto" aria-label="מילים לתיבה" placeholder="מילים…" value={words[k]||''} onChange={e=>write(k,e.target.value)}/>}</td>
 })}</tr>}</React.Fragment>)}</tbody></table></div></>
}
