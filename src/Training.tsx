import {beatCells,chordRuns} from './rhythm.js'
import {ask} from './Feedback'
import {Finish} from './Finish'
import {Choice,Option} from './Choice'
import LinearProgress from '@mui/material/LinearProgress'
import Switch from '@mui/material/Switch'
import Button from '@mui/material/Button'
import Rhythm from './RhythmPanel'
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
async function alternatives(rows,lv,signal,identity){
 const templates=await (await fetch('./lv/chords.json',{signal})).json()
 const id=new Map<string,number>(templates.map(t=>[t.name,t.array[0]]))
 const pool=[...new Set<string>(rows.map(r=>r[2]))]
 // A visible answer is safe only if every template displaying that name is safe.
 const groups=new Map<string,Set<number>>()
 for(const [name,n] of id){
  const key=identity(name)
  if(!groups.has(key))groups.set(key,new Set())
  groups.get(key)!.add(n)
 }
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
  const excluded=new Set([identity(c),previous&&identity(previous)])
  const candidates=(names:string[])=>{
   const unique=new Map<string,string>()
   for(const x of names){
    const key=identity(x)
    if(excluded.has(key)||unique.has(key)||!id.get(x))continue
    if([...groups.get(key)!].every(n=>n!==id.get(c)&&peaks[n]<Math.fround(.02)))unique.set(key,x)
   }
   return shuffle([...unique.values()])
  }
  const other=valid&&id.has(c)?candidates(pool).slice(0,3):[]
  if(valid&&id.has(c)&&!other.length)other.push(...candidates([...id.keys()]).slice(0,1))
  result.push(shuffle([c,...other]))
 }
 return result
}
import {high,record,result} from './quiz.js'
import {degree} from './rhythm.js'
import {rootIndex} from './music'
const percent=(n:number)=>Number(n.toFixed(2))+'%'
export function Training({finishVariant,digest,rows,player,grid,source,close,degrees,override}:any){
 const [list,setList]=useState<string[][]>(),[q,setQ]=useState(-1)
 const [offset,shift]=useState(0),[msg,say]=useState('')
 const [auto,toggle]=useState(false),[waiting,wait]=useState(false)
 const [wrong,hide]=useState<string[]>([]),[solved,solve]=useState(false)
 const [clock,tick]=useState(0),[error,warn]=useState('')
 const [best]=useState(()=>high(digest))
 const stats=React.useRef({hits:0,count:0,answered:false})
 const p=player.current
 const [simple,simplify]=useState(false)
 const identity=React.useCallback((c:string)=>label(c,0,simple),[simple])
 const beatMap=React.useMemo(()=>beatCells(rows,grid),[rows,grid])
 const runs=React.useMemo(()=>chordRuns(beatMap,identity),[beatMap,identity])
 const questions=React.useMemo(()=>runs.flatMap((r,i)=>r[2]==='N'?[]:[i]),[runs])
 const position=questions[q],row=runs[position],done=q===questions.length&&q>=0
 const choices=list?.[position]||[]
 const single=choices.length===1
 const score=result(stats.current.hits,stats.current.count)
 function play(){Promise.resolve(p.play()).catch(()=>say('לחצו על ״השמעה חוזרת״ כדי לנסות שוב'))}
 async function leave(e?:Event){
  if(stats.current.answered&&!done){
   e?.preventDefault()
   if(await ask('לצאת מהאימון? ציון חלקי לא יישמר.','יציאה')){close();(e as CustomEvent)?.detail?.()}
   return
  }
  close()
 }
 useEffect(()=>{
  const ctrl=new AbortController()
  p.pause()
  alternatives(runs,rows.detail,ctrl.signal,identity).then(options=>{if(!ctrl.signal.aborted)setList(options)}).catch(()=>{if(!ctrl.signal.aborted)setList(runs.map(r=>[r[2]]))})
  return ()=>{ctrl.abort();p.pause()}
 },[runs,identity])
 useEffect(()=>{
  function back(e){if(e.defaultPrevented||document.querySelector('dialog[open],[role=listbox]'))return;e.preventDefault();leave()}
  window.addEventListener('flow-back',back,true)
  window.addEventListener('quiz-exit',leave)
  return ()=>{window.removeEventListener('flow-back',back,true);window.removeEventListener('quiz-exit',leave)}
 },[done])
 function replay(){
  const pre=grid.bars.filter(t=>t<=row[0])
  p.currentTime=pre.length<2?0:Math.max(0,row[0]-(pre.at(-1)-pre.at(-2)))
  wait(false);play()
 }
 useEffect(()=>{
  if(!auto||!waiting||solved)return
  const id=setTimeout(replay,2500)
  return ()=>clearTimeout(id)
 },[auto,waiting,solved,q])
 useEffect(()=>{
  if(!row)return
  const id=setInterval(()=>{
   const t=p.currentTime
   tick(t)
   if(waiting)return
   if(!solved){
    if(t>=row[1]||p.ended&&t>=row[0]){
     p.pause();wait(true)
    }
    return
   }
   const next=runs[questions[q+1]]
   if(next&&t>=next[0]){
    hide([]);solve(false);say('');setQ(q+1)
   }else if(!next&&(p.ended||t>=p.duration&&p.duration>0)){
    clearInterval(id)
    const {hits,count}=stats.current
    if(count)try{record(digest,result(hits,count))}catch{warn('השיא לא נשמר במכשיר')}
    setQ(q+1)
   }
  },25)
  return ()=>clearInterval(id)
 },[q,waiting,solved])
 function answer(c:string){
  if(solved||wrong.includes(c))return
  stats.current.answered=true
  if(c!==row[2]){hide([...wrong,c]);say('נסו שוב');return}
  if(!single){
   stats.current.count++
   if(!wrong.length)stats.current.hits++
  }
  solve(true);say(single?label(c,offset,simple):'נכון')
  wait(false)
  if(p.paused&&!p.ended)play()
 }
 return <section className="setup2 practice2">
 <nav><strong>אימון שמיעה</strong><Button onClick={()=>leave()}>סיום</Button></nav>
 {error&&<p role="alert">{error}</p>}
 {done?<div className="quizResult" role="status">
 {score==null?'האימון הסתיים ללא שאלות לניקוד':<>
 <Finish score={score} variant={finishVariant}>{percent(score)}</Finish>
 <strong>{best==null?'שיא ראשון':score>best?'שיא חדש!':'האימון הסתיים'}</strong>
 <p>{stats.current.hits} מתוך {stats.current.count} נכונות בניסיון הראשון</p>
 {best!=null&&<p>{score>best?'שיא קודם':'שיא אישי'} · {percent(best)}</p>}</>}</div>
 :!row?<><p>האימון יעזור לכם לשפר את השמיעה המוזיקלית ולזכור אקורדים של שירים אהובים.</p><p>האזינו לקטע המסומן ובחרו את האקורד ששמעתם. רק תשובה נכונה בניסיון הראשון מזכה בנקודה. בחירת הסולם כאן משנה רק את שמות התשובות.</p><p>{best==null?'עדיין אין שיא לשיר הזה':'השיא לשיר הזה · '+percent(best)}</p>
 <label><Switch checked={simple} onChange={(_,on)=>{setList(undefined);simplify(on)}}/> פישוט אקורדים</label>
 <label>סולם להצגת התשובות <Choice inputProps={{'aria-label':'סולם להצגת התשובות'}} value={offset} onChange={e=>shift(+e.target.value)}>{Array.from({length:12},(_,i)=><Option key={i} value={i}>{move(source,i)}</Option>)}</Choice></label>
 <Button variant="contained" className="primary" disabled={!list||!questions.length} onClick={()=>{p.currentTime=0;setQ(0);play()}}>{!questions.length?'אין אקורדים לאימון':list?'התחלת אימון':'מכין אפשרויות…'}</Button></>:<>
 <label>שאלה {q+1} מתוך {questions.length} <LinearProgress aria-label="התקדמות באימון" variant="determinate" value={100*(q+Number(solved))/questions.length} sx={{height:7,borderRadius:6,mt:1}}/></label>
 <Rhythm {...{rows,grid,player,degrees,override}} target={move(source,offset)} time={clock} shift={offset} simple={simple} words={null} write={()=>{}} edit={()=>{}} setMeter={()=>{}} jump={()=>{}} index={position}
 quiz={{start:row[0],end:row[1],score:beatMap,until:solved?row[1]:row[0]}}/>
 <div className="answers2" dir="ltr">{choices.map(c=><Button variant="outlined" key={q+':'+c} disabled={solved||wrong.includes(c)||clock<row[0]&&!waiting} className={wrong.includes(c)?'miss':solved&&c===row[2]?'hit':''} onClick={()=>answer(c)}>
 {single&&!solved?'גילוי האקורד ללא ניקוד':<>{label(c,offset,simple)}{degrees&&<small> · {degree(move(source,offset),rootIndex(c,offset))}</small>}</>}</Button>)}</div>
 <nav><span key={q+':'+wrong.length+msg} role="status" className={'answerFeedback '+(solved?'yes':'no')}>{msg}</span><Button variant="outlined" onClick={replay}>השמעה חוזרת</Button></nav></>}
 {!done&&<label><Switch checked={auto} onChange={e=>toggle(e.target.checked)}/> חזרה אוטומטית</label>}
 </section>
}
