import React,{useEffect,useState} from 'react'
import {night} from './platform'
import {keys,move} from './preference.js'
import {label} from './music'

function shuffle(items:string[]){
 for(let i=items.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[items[i],items[j]]=[items[j],items[i]]
 }
 return items
}
async function alternatives(rows,lv,signal){
 const templates=await (await fetch('./lv/chords.json',{signal})).json()
 const id=new Map<string,number>(templates.map(t=>[t.name,t.array[0]]))
 const pool=[...new Set<string>(rows.map(r=>r[2]))]
 const step=lv.frameDurationSeconds
 let data,first=-1,last=-1
 const result:string[][]=[]
 for(const [a,b,c] of rows){
  const peaks=new Float32Array(73)
  let valid=false
  for(let f=Math.floor(a/step);f<Math.min(lv.frames,Math.ceil(b/step));f++){
   if(f>=last||f<first){
    if(signal.aborted)throw Error()
    first=f;last=Math.min(f+32,lv.frames)
    data=lv.native?(await night('Frame',{hash:lv.native,lv:f,count:last-f,bt:0})).lv[0]:lv.probabilities.triad.subarray(f*73,last*73)
    if(data.length!==(last-f)*73)throw Error()
   }
   valid=true
   for(let n=1;n<73;n++)peaks[n]=Math.max(peaks[n],data[(f-first)*73+n])
  }
  const previous=rows[result.length-1]?.[2]
  const ok=(x:string)=>valid&&id.has(c)&&x!==previous&&id.get(x)!==id.get(c)&&!!id.get(x)&&peaks[id.get(x)!]<Math.fround(.02)
  const other=shuffle(pool.filter(ok)).slice(0,3)
  if(!other.length)other.push(...shuffle([...id.keys()].filter(x=>ok(x)&&!pool.includes(x))).slice(0,1))
  result.push(shuffle([c,...other]))
 }
 return result
}
export function Training({rows,player,grid,source,close}:any){
 const [list,setList]=useState<string[][]>(),[position,setPos]=useState(-1),[round,repeat]=useState(0)
 const [start,from]=useState(0),[end,to]=useState(grid.bars.length)
 const [offset,shift]=useState(0),[msg,say]=useState(''),[wrong,hide]=useState<string[]>([])
 const row=rows[position], p=player.current
 const questions=rows.filter(r=>r[2]!=='N'&&r[0]>=(start?grid.bars[start]:0)&&r[0]<(grid.bars[end]??Infinity))
 const [reveal,show]=useState(false)
 useEffect(()=>{
  const ctrl=new AbortController()
  p.pause()
  alternatives(rows,(rows as any).detail,ctrl.signal).then(setList).catch(()=>{if(!ctrl.signal.aborted)setList(rows.map(r=>[r[2]]))})
  function back(e){e.preventDefault();close()}
  window.addEventListener('flow-back',back)
  return ()=>{ctrl.abort();p.pause();window.removeEventListener('flow-back',back)}
 },[])
 useEffect(()=>{
  if(!row)return
  let timer
  const pre=grid.bars.filter(t=>t<=row[0])
  const length=grid.bars.length>1?grid.bars[1]-grid.bars[0]:grid.duration
  if(round||questions[0]===row)p.currentTime=Math.max(0,row[0]-(pre.length>1?pre.at(-1)-pre.at(-2):length))
  else if(p.currentTime<row[0]-.1||p.currentTime>=row[1])p.currentTime=row[0]
  Promise.resolve(p.play()).catch(()=>say('לחצו להשמעה חוזרת'))
  const interval=setInterval(()=>{
   if(p.currentTime>=row[1]-.015||p.ended){
    clearInterval(interval);p.pause()
    timer=setTimeout(()=>repeat(n=>n+1),2500)
   }
  },35)
  return ()=>{clearInterval(interval);clearTimeout(timer)}
 },[position,round])
 function next(){
  const n=questions[questions.indexOf(row)+1]
  if(!n){p.pause();setPos(-2);return}
  hide([]);show(false);repeat(0);setPos(rows.indexOf(n))
 }
 return <section className="setup2"><nav><strong>אימון שמיעה</strong><button onClick={close}>סיום</button></nav>
 {position===-2?'האימון הושלם':!row?<><label>סולם לתשובות בלבד <select value={offset} onChange={e=>shift(+e.target.value)}>{Array.from({length:12},(_,i)=><option key={i} value={i}>{move(source,i)}</option>)}</select></label>
 <label>מתיבה <input type="number" min={1} max={end} value={start+1} onChange={e=>from(Math.max(0,+e.target.value-1))}/></label>
 <label>עד תיבה <input type="number" min={start+1} max={grid.bars.length} value={end} onChange={e=>to(+e.target.value)}/></label>
 <button className="primary" disabled={!list||!questions.length||end<=start} onClick={next}>{list?'התחלת אימון':'מכין אפשרויות…'}</button></>:<>
 <strong dir="ltr">{position>0?label(rows[position-1][2],offset):''}　 ?　 …</strong>
 <div style={{display:'flex',gap:4,direction:'ltr'}}>{list![position].length===1?<button onClick={()=>reveal?next():show(true)}>{reveal?label(row[2],offset)+' · המשך':'חשיפת האקורד'}</button>:list![position].map(c=><button key={c} style={{flex:1,minWidth:0,padding:3,overflowWrap:'anywhere',visibility:wrong.includes(c)?'hidden':'visible'}} onClick={()=>{
  if(c===row[2]){say('נכון');next()}else{say('לא נכון');hide([...wrong,c])}
 }}>{label(c,offset)}</button>)}</div><div role="status">{msg}</div><button onClick={()=>repeat(n=>n+1)}>השמעה חוזרת</button></>}
 </section>
}
