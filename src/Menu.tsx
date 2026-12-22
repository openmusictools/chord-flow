import React,{useEffect,useRef,useState} from 'react'
import {Queue} from './Queue'
import {installed,permissions,permission,readSource} from './platform'
import {library,importLibrary,exportLibrary} from './cache.js'

function Saved({open,manage}:{open:(f:File)=>void,manage:()=>Promise<void>}){
 const [list,set]=useState<any[]>([])
 const [error,warn]=useState('')
 const refresh=()=>library().then(set).catch(()=>warn('אין גישה לאחסון'))
 useEffect(()=>{void refresh()},[])
 async function download(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(await exportLibrary())],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='Chord-Flow-Analyses.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 return <>
 <nav><button onClick={download}>ייצוא ללא נתיבים</button>
 <label className="import">ייבוא<input type="file" accept=".json" onChange={async e=>{
  const file=e.target.files?.[0];e.target.value=''
  if(!file)return
  try{if(file.size>32e6)throw Error();await importLibrary(JSON.parse(await file.text()));warn('הייבוא הושלם');await refresh()}
  catch{warn('הייבוא נכשל. יש לבחור קובץ ניתוחים תקין עד 32MB')}
 }}/></label>
 <button onClick={async()=>{await manage();await refresh()}}>ניקוי מטמון</button></nav>
 <p>{error||(!list.length?'עדיין אין ניתוחים שמורים':'בחרו שיר לפתיחה. קובצי השמע אינם כלולים בייצוא.')}</p>
 {list.map(({digest,name,paths})=><button key={digest} onClick={async()=>{
  for(const path of paths){
   try{open(await readSource({path,name}));return}catch{}
  }
  alert('קובץ השמע אינו זמין. יש לפתוח אותו ידנית דרך פתיחת שיר.')
 }}>{name}</button>)}
 </>
}
const tips:Record<string,string>={
 media:'גישה לשמע מאפשרת קריאת קובצי מוזיקה. לבחירת קובץ בודד מספיק בורר הקבצים. אם תרצו גישה רחבה, בחרו ״אפשר״ בחלון המערכת.',
 battery:'חיסכון בסוללה עלול לעצור תור ארוך. בהגדרות הסוללה בחרו את Chord Flow Native והתירו פעילות ברקע. הפעולה עשויה להגביר צריכת חשמל.',
 notifications:'לאישור עדכונים על סיום שיר ועל סיום התור לחצו על ״אפשר״. ניתן להשתיק כל ערוץ בנפרד בהגדרות ההתראות.'
}
export function Menu({open,manage,sol,change,info,theme,dict}:any){
 const [view,set]=useState('')
 const d=useRef<HTMLDialogElement>(null)
 const [,refreshInstall]=useState(0)
 const items=['ניתוחים שמורים',...(installed()?['תור ניתוח']:[]),...(info?['מידע על השיר']:[]),...(permissions.length?['הרשאות']:[]),'עזרה','רישיונות קוד פתוח']
 function close(){d.current?.close();set('')}
 return <><button aria-label="תפריט" className="hamburger" onClick={()=>{refreshInstall(i=>i+1);d.current?.showModal()}}><span/></button>
 <dialog className="drawer" ref={d} onClose={()=>set('')}>
 <nav><button onClick={close} aria-label="סגירת תפריט">×</button>{view&&<button onClick={()=>set('')}>חזרה</button>}<strong>{view||'Chord Flow'}</strong></nav>
 {!view&&<>{items.map(x=><button key={x} onClick={()=>set(x)}>{x}</button>)}
 <button onClick={()=>change(!sol)}>שמות תווים · {sol?'דו רה מי':'ABC'}</button>
 <button onClick={theme}>החלפת מראה</button><button onClick={()=>{close();dict()}}>מילון אקורדים</button></>}
 {view==='ניתוחים שמורים'&&<Saved manage={manage} open={f=>{close();open(f)}}/>}
 {view==='תור ניתוח'&&installed()&&<Queue/>}
 {view==='מידע על השיר'&&info}
 {view==='הרשאות'&&permissions.map((p,i)=><section key={p}><p>{tips[p]}</p><button onClick={()=>permission(p).catch(()=>alert('יש לפתוח את הגדרות היישום ידנית'))}>{['גישה למוזיקה','פעילות ברקע','התראות'][i]}</button></section>)}
 {view==='עזרה'&&<>
 <p>פתחו קובץ שמע מקומי. האקורדים יוצגו תחילה, ואחריהם הפעימות. המספרים ליד הנקודות מציינים תיבות. לחיצה על אקורד או פעימה מעבירה למקום המתאים.</p>
 <p>לחצו על A בתחילת קטע ועל B בסופו כדי לחזור עליו בלולאה. לביטול בחרו בניקוי לולאה. שינוי הסולם משפיע על התצוגה והייצוא בלבד.</p>
 <p>רווח לניגון ולהשהיה, חצים לדילוג של חמש שניות, M להשתקה. במקרה של כשל נסו שוב במקטעים. ייתכנו הבדלים בזמני המעברים.</p>
 <p>ניתוחים נשמרים מקומית. ייצוא מהספרייה כולל שמות ונתוני ניתוח בלבד. לייבוא בחרו את קובץ הספרייה ולאחר מכן פתחו את השמע המקורי.</p>
 <p>Chord Flow 0.4 · גרסת פיתוח</p></>}
 {view==='רישיונות קוד פתוח'&&<><p>ההסברים בעברית הם תקצירים לא מחייבים. הנוסח המקורי הוא הקובע.</p>
 {Object.entries({'MIT':'מותר להשתמש, להעתיק ולשנות בכפוף לשמירת הודעת הזכויות והרישיון. התוכנה נמסרת ללא אחריות.','ISC':'השימוש, ההעתקה, השינוי וההפצה מותרים עם הודעת הזכויות וההרשאה. אין אחריות.','LGPL 2.1':'הפצת הספרייה ושינויים בה כפופה לתנאי הרישיון, לרבות גישה לקוד המקור ואפשרות להחלפה או קישור מחדש בהתאם לאופן ההפצה.'}).map(([k,v])=><p key={k}>{k} · {v}</p>)}
 {['lv/LICENSE','lv/THIRD_PARTY_NOTICES.md','lv/COPYING.LESSER','beat/LICENSE','beat/LICENSE.infer','lab/LICENSE'].map(path=><License key={path} path={path}/>)}</>}
 </dialog></>
}
function License({path}:{path:string}){
 const [text,set]=useState('')
 return <details onToggle={e=>{if(e.currentTarget.open&&!text)fetch('./'+path).then(r=>r.text()).then(set).catch(()=>set('לא זמין'))}}><summary dir="ltr">{path}</summary><pre dir="ltr">{text}</pre></details>
}
