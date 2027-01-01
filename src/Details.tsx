import Slider from "@mui/material/Slider"
import {Choice,Option} from './Choice'
import Checkbox from '@mui/material/Checkbox'
import Button from '@mui/material/Button'
import {high} from './quiz.js'
import {Sheet} from './Sheet'
import {meterText} from './meter.js'
import React,{useState} from 'react'
import {estimate,label,notation,type Segment} from './music'
import {night,saveText} from './platform'
import {serialize} from './export'
import {activeIndex} from './rhythm.js'

const names=['משולש','בס','ספטימה','נונה','אונדצימה','טרצדצימה']
const heads=['triad','bass','seventh','ninth','eleventh','thirteenth']
const notes='C C# D Eb E F F# G Ab A Bb B'.split(' ')
function category(h:number,n:number){
 if(!n)return '—'
 if(h<2)return notes[(n-1)%12]+(h===0?['','m','sus4','sus2','dim','aug'][Math.floor((n-1)/12)]:'')
 return [['maj7','7','dim7'],['9'],['11'],['13']][h-2][n-1]??'#'+n
}
function Frames({lv,beat,rows,time}:{lv:any,beat:any,rows:Segment[],time:number}){
 const [at,set]=useState(time)
 const i=Math.max(0,Math.min(lv.frames-1,Math.floor(at/lv.frameDurationSeconds)))
 const j=beat?Math.max(0,Math.min((beat.frames??beat.beatLogits.length)-1,Math.round(at*beat.fps))):0
 const [scores,receive]=useState<any>()
 React.useEffect(()=>{
  if(!lv.native&&!beat?.native)return
  let live=true
  const timer=setTimeout(()=>night('Frame',{hash:lv.native||beat.native,lv:i,bt:j})
    .then(value=>{if(live)receive(value)}).catch(()=>{if(live)receive({})}),45)
  return ()=>{live=false;clearTimeout(timer)}
 },[lv,beat,i,j])
 const logit=beat?.native?scores?.bt?.[0]?.[0]:beat?.beatLogits?.[j]
 const down=beat?.native?scores?.bt?.[1]?.[0]:beat?.downbeatLogits?.[j]
 const ch=rows[Math.max(0,activeIndex(rows.map(r=>r[0]),at))][2]
 return <>
 <p>הזיזו את המחוון כדי לבדוק אילו צלילים זוהו בשיר המקורי. המספרים משמשים להשוואה בין האפשרויות ואינם אחוזי דיוק.</p>
 <label>מיקום · {at.toFixed(2)} שניות<Slider aria-label="מיקום הניתוח" min={0} step={.01} max={lv.durationSeconds} value={at} onChange={(_,v)=>set(Number(v))}/></label>
 <p>האקורד שזוהה <bdi dir="ltr">{label(ch,0)}</bdi></p>
 {heads.map((key,h)=>{
  if(lv.native&&!scores?.lv)return null
  const data:Float32Array=lv.native?Float32Array.from(scores.lv[h]):lv.probabilities[key]
  const width=lv.native?data.length:data.length/lv.frames
  const offset=lv.native?0:i*width
  const values=Array.from(data.subarray(offset,offset+width),(v,n)=>({v,n})).sort((a,b)=>b.v-a.v)
  return <details key={key}><summary>{names[h]} · <bdi dir="ltr">{category(h,values[0].n)}</bdi></summary>
   {values.map(({n,v})=><div className="distribution" key={n} dir="ltr"><span>{category(h,n)}</span><meter min={0} max={1} value={v}/><span>{v.toFixed(5)}</span></div>)}</details>
 })}
 <details><summary>פרטים טכניים</summary>
 <p>סימון האקורד המקורי <bdi>{ch}</bdi></p>
 {logit!=null&&down!=null&&<p>ציוני זיהוי גולמיים (logits) · פעימה {logit.toFixed(3)} · ראש תיבה {down.toFixed(3)}</p>}
 <p dir="ltr">LV-Chordia · {lv.dictionary} · {lv.sampleRate} Hz<br/>{lv.frames} frames × {(lv.frameDurationSeconds*1000).toFixed(3)} ms · {lv.analyzedDurationSeconds.toFixed(3)} s<br/>{beat&&'Beat This! · '+beat.fps+' fps · '+beat.durationSeconds.toFixed(3)+' s'}</p></details>
 </>
}
export function Details({left,digest,source,guitar,audioShift,annotations,file,tags,rows,raw,grid,shift,simple,sol,override,player,busy,refresh}:any){
 const [scores,include]=useState(false)
 const [format,choose]=useState('json')
 const [technical,expand]=useState(false)
 const durations=new Map<string,number>()
 for(const [a,b,c] of rows)if(c!=='N')durations.set(c,(durations.get(c)||0)+b-a)
 const lv=rows.detail
 const length=lv?.durationSeconds??raw?.duration??rows[rows.length-1][1]
 const metrics=[['משך',Math.floor(length/60)+':'+String(Math.floor(length%60)).padStart(2,'0')],[annotations?.source?'סולם מקור מתוקן':'סולם משוער',source],['אקורדים',durations.size]]
 if(grid)metrics.push(['קצב',grid.bpm?'≈ '+grid.bpm+' BPM':'—'],[override?'משקל ידני':'משקל משוער',meterText(grid)],['תיבות',grid.bars.length||'—'])
 function save(){
  const original=raw&&{beats:raw.beats,downbeats:raw.downbeats,duration:raw.duration}
  void saveText(file.name+'.'+format,serialize(format,file.name,rows,shift,simple,grid?{...grid,manual:!!override,original}:undefined,annotations,scores?high(digest):undefined))
 }
 return <div className="songDetails">
 <h3>{tags.title||file.name}</h3><p>{[tags.artist,tags.album].filter(Boolean).join(' · ')}</p>
 <div className="metrics">{metrics.map(([k,v])=><div key={k}><small>{k}</small><strong dir={k.includes('משקל')?'auto':'ltr'} className={k.includes('משקל')?'meterValue':undefined}>{v}</strong></div>)}</div>
 {!!grid?.runs?.length&&<details><summary>שינויי משקל</summary>
 {grid.runs.map(r=><Button key={r.time} onClick={()=>player.current.currentTime=r.time}>{r.time.toFixed(1)}s · {meterText(r)}</Button>)}</details>}
 {grid?.bars.length>0&&<Sheet left={left} {...{file,grid,rows,shift,annotations,source,simple,guitar,audioShift}}/>}
 {format==='json'&&high(digest)!=null&&<label><Checkbox checked={scores} onChange={e=>include(e.target.checked)}/> כולל שיאים באימון שמיעה</label>}
 <p>בחרו מה לשמור עבור השיר הזה. קובץ השמע נשאר במכשיר.</p>
 <nav><Choice inputProps={{'aria-label':'פורמט ייצוא'}} value={format} onChange={e=>choose(String(e.target.value))}>{['json','csv','txt','lab'].map(f=><Option key={f} value={f}>{{json:'נתוני השיר · JSON',csv:'טבלה · CSV',txt:'טקסט · TXT',lab:'זמני אקורדים · LAB'}[f]}</Option>)}</Choice>
 <Button className="primary" onClick={save}>ייצוא</Button></nav>
 {raw&&!raw.accents&&!busy&&<Button onClick={refresh}>ניתוח מחדש לזיהוי חלוקת הפעימות</Button>}
 <details><summary>כמה זמן מתנגן כל אקורד?</summary>
 {[...durations].sort((x,y)=>y[1]-x[1]).map(([ch,t])=><div className="distribution" key={ch} dir="ltr"><bdi>{label(ch,shift,false)}</bdi><meter min={0} max={length} value={t}/><span>{t.toFixed(1)}s · {Math.round(t/length*100)}%</span></div>)}
 <p>התו שאחרי הלוכסן הוא צליל הבס. האחוזים מציינים חלק ממשך השיר.</p></details>
 {raw&&<details><summary>פעימות ותחילת התיבות · {raw.beats.length} פעימות</summary>
 <p>זמנים בשניות לפי הזיהוי המקורי, לפני שינוי ידני של המשקל.</p>
 <p>תחילת התיבות</p><div dir="ltr">{raw.downbeats.map((t:number)=>t.toFixed(2)).join(' · ')}</div>
 <p>כל הפעימות</p><div dir="ltr">{raw.beats.map((t:number)=>t.toFixed(2)).join(' · ')}</div></details>}
 {lv&&<p>סטיית כיוון משוערת <bdi dir="ltr">{Math.round(lv.tuning*100)} ¢</bdi></p>}
 <details onToggle={e=>expand(e.currentTarget.open)}><summary>מה זוהה בכל רגע בשיר?</summary>
 {!busy&&(!lv||!raw?.detail)&&<Button onClick={refresh}>ניתוח מחדש להשלמת נתונים חסרים</Button>}
 {busy&&<p>הניתוח מתבצע…</p>}
 {technical&&(lv?<Frames lv={lv} beat={raw?.detail} rows={rows} time={player.current.currentTime}/>:<p>הניתוח השמור אינו כולל פירוט לפי זמן.</p>)}</details>
 </div>
}
