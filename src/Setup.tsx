import React from 'react'
import Switch from '@mui/material/Switch'
import Button from '@mui/material/Button'
import {pairs,keys,notes,move} from './preference.js'
export const defaults={instrument:'',level:4,manual:false,chosen:[9,2,4],capo:5,lyrics:false}
export function Setup({prefs:p,update,first}:{prefs:any,update:any,first?:boolean}){
 return <div className="setup2"><strong>באיזה כלי אתם מנגנים?</strong>
 <nav>{[['piano','קלידים'],['guitar','גיטרה']].map(([id,title])=><Button variant={p.instrument===id?'contained':'outlined'} key={id} className={p.instrument===id?'primary':''} onClick={()=>update({instrument:id})}>{title}</Button>)}</nav>
 {first?<small>אפשר לשנות את הבחירה בתפריט</small>:<>
 {p.instrument==='guitar'&&<label><Switch checked={!!p.left} onChange={()=>update({left:!p.left})}/> תרשימים לשמאליים</label>}
 {p.instrument==='guitar'&&<label>סריג קאפו מרבי · {p.capo}<input type="range" min="0" max="11" value={p.capo} onChange={e=>update({capo:+e.target.value})}/></label>}
 <label>גודל התצוגה · {p.scale??100}%<input type="range" min="75" max="140" step="5" value={p.scale??100} onChange={e=>update({scale:+e.target.value})}/></label>
 <button onClick={()=>update({scale:100})}>גודל מקורי</button>
 <label><Switch checked={!!p.quick} onChange={()=>update({quick:!p.quick})}/> ניתוח מקדים מהיר · ניסיוני</label>
 <strong>סולמות מועדפים</strong>
 <label><Switch checked={p.manual} onChange={()=>update({manual:!p.manual})}/> בחירה ידנית</label>
 {p.manual?<nav dir="ltr">{pairs.map(i=><button key={i} className={p.chosen.includes(i)?'primary':''} onClick={()=>update({chosen:p.chosen.includes(i)?p.chosen.filter(x=>x!==i):[...p.chosen,i]})}>{notes[i]}m / {notes[(i+3)%12]}</button>)}</nav>:<>
 <input aria-label="סולמות מועדפים" type="range" min="1" max="4" value={p.level} onChange={e=>update({level:+e.target.value})}/>
 <small>{['','Am / C','שלושה זוגות · מומלץ לרוב המתחילים','שישה זוגות','כל הסולמות'][p.level]}</small></>}
 <label><Switch checked={p.lyrics} onChange={()=>update({lyrics:!p.lyrics})}/> כתיבת מילים לפי תיבות</label>
 </>}</div>
}
export function Source({source,save,manual}:any){
 const i=keys.indexOf(source)
 return <details><summary>תיקון סולם המקור</summary><p>התיקון משנה את זיהוי הסולם והדרגות בלבד. להעברת האקורדים או השמע עברו ל<button onClick={()=>document.querySelector<HTMLDialogElement>('.keyButtons dialog')?.showModal()}>טרנספוזיציה</button></p>
 <select aria-label="סולם מקור" value={source} onChange={e=>save(e.target.value)}>{keys.map(k=><option key={k}>{k}</option>)}</select>
 {i>=0&&<button onClick={()=>save(notes[(i+(i<12?9:3))%12]+(i<12?'m':''))}>סולם יחסי</button>}
 {manual&&<button onClick={()=>save('')}>חזרה לזיהוי אוטומטי</button>}</details>
}
