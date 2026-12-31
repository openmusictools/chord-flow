import Slider from '@mui/material/Slider'
import NativeSelect from '@mui/material/NativeSelect'
import React from 'react'
import Switch from '@mui/material/Switch'
import Button from '@mui/material/Button'
import {pairs,keys,notes,move} from './preference.js'
export const defaults={instrument:'',level:4,manual:false,chosen:[9,2,4],capo:5,lyrics:false}
export function Setup({prefs:p,update,first,display,playback,analysis}:{display?:React.ReactNode,playback?:React.ReactNode,analysis?:React.ReactNode,prefs:any,update:any,first?:boolean}){
 return <div className="setup2"><strong>באיזה כלי אתם מנגנים?</strong>
 <nav>{[['piano','קלידים'],['guitar','גיטרה']].map(([id,title])=><Button variant={p.instrument===id?'contained':'outlined'} key={id} className={p.instrument===id?'primary':''} onClick={()=>update({instrument:id})}>{title}</Button>)}</nav>
 {first?<small>אפשר לשנות את הבחירה בתפריט</small>:<>
 {p.instrument==='guitar'&&<label><Switch checked={!!p.left} onChange={()=>update({left:!p.left})}/> תרשימים לשמאליים</label>}
 {p.instrument==='guitar'&&<label>סריג קאפו מרבי · {p.capo}<Slider min={0} max={11} value={p.capo} onChange={(_,value)=>update({capo:Number(value)})}/></label>}
 <strong>סולמות מועדפים</strong>
 <label><Switch checked={p.manual} onChange={()=>update({manual:!p.manual})}/> בחירה ידנית</label>
 {p.manual?<nav dir="ltr">{pairs.map(i=><Button key={i} className={p.chosen.includes(i)?'primary':''} onClick={()=>update({chosen:p.chosen.includes(i)?p.chosen.filter(x=>x!==i):[...p.chosen,i]})}>{notes[i]}m / {notes[(i+3)%12]}</Button>)}</nav>:<>
 <Slider aria-label="סולמות מועדפים" min={1} max={4} value={p.level} onChange={(_,value)=>update({level:Number(value)})}/>
 <small>{['','Am / C','שלושה זוגות · מומלץ לרוב המתחילים','שישה זוגות','כל הסולמות'][p.level]}</small></>}
 {playback}
 <h3>תצוגה</h3>
 <label>גודל התצוגה · {p.scale??100}%<Slider min={75} max={140} step={5} value={p.scale??100} onChange={(_,value)=>update({scale:Number(value)})}/></label>
 <Button onClick={()=>update({scale:100})}>גודל מקורי</Button>
 {display}
 <label><Switch checked={p.lyrics} onChange={()=>update({lyrics:!p.lyrics})}/> כתיבת מילים לפי תיבות</label>
 <h3>ניתוח שירים</h3>
 <label><Switch checked={!!p.quick} onChange={()=>update({quick:!p.quick})}/> ניתוח מקדים מהיר · ניסיוני</label>
 {analysis}
 </>}</div>
}
export function Source({source,save,manual}:any){
 const i=keys.indexOf(source)
 return <details><summary>תיקון סולם המקור</summary><p>התיקון משנה את זיהוי הסולם והדרגות בלבד. להעברת האקורדים או השמע עברו ל<Button onClick={()=>document.querySelector<HTMLDialogElement>('.keyButtons dialog')?.showModal()}>טרנספוזיציה</Button></p>
 <NativeSelect disableUnderline inputProps={{'aria-label':'סולם מקור'}} value={source} onChange={e=>save(e.target.value)}>{keys.map(k=><option key={k}>{k}</option>)}</NativeSelect>
 {i>=0&&<Button onClick={()=>save(notes[(i+(i<12?9:3))%12]+(i<12?'m':''))}>סולם יחסי</Button>}
 {manual&&<Button onClick={()=>save('')}>חזרה לזיהוי אוטומטי</Button>}</details>
}
