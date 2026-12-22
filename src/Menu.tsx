import React,{useEffect,useRef,useState} from 'react'
import {Queue} from './Queue'
import {android,windows,saveText,installed,permissions,permission,readSource} from './platform'
import {library,importLibrary,exportLibrary} from './cache.js'

function Saved({open,manage}:{open:(f:File)=>void,manage:()=>Promise<void>}){
 const [list,set]=useState<any[]>([])
 const [error,warn]=useState('')
 const refresh=()=>library().then(set).catch(()=>warn('אין גישה לאחסון'))
 useEffect(()=>{void refresh()},[])
 async function download(){
  try{await saveText('Chord-Flow-Analyses.json',JSON.stringify(await exportLibrary()))}
  catch{warn('קריאת הניתוחים לייצוא נכשלה')}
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
export function Menu({open,manage,sol,change,info,hidden,hide,theme,dict}:any){
 const [view,set]=useState('')
 const d=useRef<HTMLDialogElement>(null)
 const [,refreshInstall]=useState(0)
 useEffect(()=>{
  function details(){set('פרטי השיר');d.current?.showModal()}
  function queue(){set('תור ניתוח');if(!d.current?.open)d.current?.showModal()}
  window.addEventListener('flow-enqueue',queue)
  window.addEventListener('flow-details',details)
  return ()=>{window.removeEventListener('flow-details',details);window.removeEventListener('flow-enqueue',queue)}
 },[])
 const items=['ניתוחים שמורים',...(installed()?['תור ניתוח']:[]),...(info?['פרטי השיר']:[]),...(permissions.length?['הרשאות']:[]),'עזרה','רישיונות קוד פתוח']
 function close(){d.current?.close();set('')}
 return <><button aria-label="תפריט" className="hamburger" onClick={()=>{refreshInstall(i=>i+1);d.current?.showModal()}}><span/></button>
 <dialog className="drawer" ref={d} onClose={()=>set('')}>
 <nav><button onClick={close} aria-label="סגירת תפריט">×</button>{view&&<button onClick={()=>set('')}>חזרה</button>}<strong>{view||'Chord Flow'}</strong></nav>
 {!view&&<>{items.map(x=><button key={x} onClick={()=>set(x)}>{x}</button>)}
 <button onClick={()=>change(!sol)}>שמות תווים · {sol?'דו רה מי':'ABC'}</button>
 <label><input type="checkbox" checked={hidden} onChange={e=>hide(e.target.checked)}/> הסתרת פרטי השיר בפקדי המערכת</label>
 <button onClick={theme}>החלפת מראה</button><button onClick={()=>{close();dict()}}>מילון אקורדים</button></>}
 {view==='ניתוחים שמורים'&&<Saved manage={manage} open={f=>{close();open(f)}}/>}
 {view==='תור ניתוח'&&installed()&&<Queue open={f=>{close();open(f)}}/>}
 {view==='פרטי השיר'&&info}
 {view==='הרשאות'&&<Permissions/>}
 {view==='עזרה'&&<>
 <Guide/>
 <p>במנהל הקבצים לחצו על השיר ובחרו ״פתח באמצעות״ ואז Chord Flow. אפשר לשנות בחירה קבועה בהגדרות יישומי ברירת המחדל של המכשיר.</p>
 <p>פקדי המדיה מאפשרים להשהות, להמשיך ולדלג. בתפריט אפשר להסתיר את פרטי השיר מהמערכת. בשימוש באוזניות מומלץ לבדוק את עוצמת השמע לפני הנגינה.</p>
 <p>לשמירת שיר מנותח בחרו JSON. לשימוש בגיליון בחרו CSV. פורמט LAB כולל זמני התחלה וסיום, ו־TXT מתאים לקריאה. ייבוא ספרייה מקבל רק JSON שיוצא דרך ״ניתוחים שמורים״.</p>
 {installed()&&<p>לתור לילי בחרו קבצים ולחצו על הפעלה לפני כיבוי המסך. הימנעו מסגירת היישום. תור שהופעל אוטומטית יושהה בניתוק המטען. הפעלה ידנית עובדת גם בלי מטען. אם העיבוד נעצר פתחו את התור כדי להמשיך. באנדרואיד מומלץ לאפשר התראות ופעילות ברקע. ייתכנו מגבלות זמן של המערכת.</p>}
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

function Guide(){
 const [missing,set]=useState(false)
 const phone=android||(!windows&&matchMedia('(max-width:600px)').matches)
 return missing?null:<video controls playsInline preload="metadata" aria-label="הדרכה קולית בעברית" style={{width:'100%',maxHeight:'42vh'}} src={'./guides/Chord-Flow-'+(phone?'phone':'desktop')+'.mp4'} onError={()=>set(true)}/>
}

function Permissions(){
 const [state,set]=useState<Record<string,boolean>>({})
 const [problem,warn]=useState('')
 useEffect(()=>{
  const check=()=>permission('statuses').then(set).catch(()=>warn('קריאת מצב ההרשאות נכשלה'))
  void check()
  window.addEventListener('flow-permissions',check)
  window.addEventListener('focus',check)
  return ()=>{window.removeEventListener('flow-permissions',check);window.removeEventListener('focus',check)}
 },[])
 function ask(p:string){
  permission(p).catch(()=>warn('יש לפתוח את הגדרות היישום ידנית'))
 }
 return <>{permissions.map((p,i)=><section key={p}>
  <strong>{['גישה למוזיקה','פעילות ברקע','התראות'][i]}</strong>
  <span className="grant" data-yes={state[p]}>{state[p]===undefined?'בודק…':state[p]?'✓ מאושרת':'לא מאושרת'}</span>
  <p>{tips[p]}</p>
  {p==='notifications'&&state[p]&&<p>מתנגן כעת · {state.playing?'פעיל':'כבוי'} | קובץ · {state.item?'פעיל':'כבוי'} | תור · {state.queue?'פעיל':'כבוי'}</p>}
  {!state[p]&&<button onClick={()=>ask(p)}>בקשת הרשאה</button>}
  <button onClick={()=>ask(p==='notifications'&&state[p]?p:'settings')}>הגדרות</button>
 </section>)}{problem&&<p role="alert">{problem}</p>}</>
}
