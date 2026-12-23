import {Licenses} from './Licenses'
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
 battery:'חיסכון בסוללה עלול לעצור תור ארוך. בהגדרות הסוללה בחרו את Chord Flow והתירו פעילות ברקע. הפעולה עשויה להגביר צריכת חשמל.',
 notifications:'לאישור עדכונים על סיום שיר ועל סיום התור לחצו על ״אפשר״. ניתן להשתיק כל ערוץ בנפרד בהגדרות ההתראות.'
}
export function Menu({open,manage,sol,change,info,hidden,hide,theme,dict,light,degrees,setDegrees}:any){
 const [view,set]=useState('')
 const d=useRef<HTMLDialogElement>(null)
 const [,refreshInstall]=useState(0)
 const direct=useRef(false)
 function present(page:string,fromPlayer=false){
  direct.current=fromPlayer
  set(page)
  if(!d.current?.open)d.current?.showModal()
  d.current?.scrollTo(0,0)
 }
 function back(){
  if(view==='כשלים בתור')present('תור ניתוח')
  else if(view&&!direct.current)present('')
  else close()
 }
 useEffect(()=>{
  function details(){present('פרטי השיר',true)}
  function queue(){present('תור ניתוח')}
  function route(event:Event){
   const page=(event as CustomEvent<string>).detail
   if(page==='player')close()
   else present(page)
  }
  window.addEventListener('flow-menu',route)
  window.addEventListener('flow-enqueue',queue)
  window.addEventListener('flow-details',details)
  return ()=>{window.removeEventListener('flow-menu',route);window.removeEventListener('flow-details',details);window.removeEventListener('flow-enqueue',queue)}
 },[])
 useEffect(()=>{
  function previous(e:Event){
   if(e.defaultPrevented||!d.current?.open)return
   e.preventDefault()
   back()
  }
  window.addEventListener('flow-back',previous)
  return ()=>window.removeEventListener('flow-back',previous)
 },[view])
 const items=['ניתוחים שמורים',...(installed()?['תור ניתוח']:[]),...(info?['פרטי השיר']:[]),...(permissions.length?['הרשאות']:[]),'עזרה','רישיונות קוד פתוח']
 function close(){direct.current=false;d.current?.close();set('')}
 return <><button aria-label="תפריט" className="hamburger" onClick={()=>{refreshInstall(i=>i+1);present('')}}><span/></button>
 <dialog className="drawer" ref={d} onClose={()=>{if(!d.current?.open)set('')}}>
 <nav><button onClick={close} aria-label="סגירת תפריט">×</button>{view&&<button onClick={back}>חזרה</button>}<strong>{view||'Chord Flow'}</strong></nav>
 {!view&&<>{items.map(x=><button key={x} onClick={()=>present(x)}>{x}</button>)}
 <label><input type="checkbox" role="switch" checked={sol} onChange={()=>change(!sol)}/> שמות תווים · {sol?'דו רה מי':'ABC'}</label>
 <label><input type="checkbox" role="switch" checked={degrees} onChange={()=>setDegrees(!degrees)}/> הצגת דרגות</label>
 <label><input type="checkbox" role="switch" checked={hidden} onChange={e=>hide(e.target.checked)}/> הסתרת פרטי השיר בפקדי המערכת</label>
 <label><input type="checkbox" role="switch" checked={!light} onChange={theme}/> מצב כהה</label><button onClick={()=>{close();dict()}}>מילון אקורדים</button></>}
 {view==='ניתוחים שמורים'&&<Saved manage={manage} open={f=>{close();open(f)}}/>}
 {(view==='תור ניתוח'||view==='כשלים בתור')&&installed()&&<Queue failed={view==='כשלים בתור'} showFailed={v=>present(v?'כשלים בתור':'תור ניתוח')}/>}
 {view==='פרטי השיר'&&info}
 {view==='הרשאות'&&<Permissions/>}
 {view==='עזרה'&&<>
 <Guide/>
 <p>במנהל הקבצים לחצו על השיר ובחרו ״פתח באמצעות״ ואז Chord Flow. אפשר לשנות בחירה קבועה בהגדרות יישומי ברירת המחדל של המכשיר.</p>
 <p>פקדי המדיה מאפשרים להשהות, להמשיך ולדלג. בתפריט אפשר להסתיר את פרטי השיר מהמערכת. בשימוש באוזניות מומלץ לבדוק את עוצמת השמע לפני הנגינה.</p>
 <p>לשמירת שיר מנותח בחרו JSON. לשימוש בגיליון בחרו CSV. פורמט LAB כולל זמני התחלה וסיום, ו־TXT מתאים לקריאה. ייבוא ספרייה מקבל רק JSON שיוצא דרך ״ניתוחים שמורים״.</p>
 {installed()&&<p>לתור לילי בחרו קבצים ולחצו על הפעלה לפני כיבוי המסך. הימנעו מסגירת היישום. תור שהופעל אוטומטית יושהה בניתוק המטען. הפעלה ידנית עובדת גם בלי מטען. אם העיבוד נעצר פתחו את התור כדי להמשיך. באנדרואיד מומלץ לאפשר התראות ופעילות ברקע. ייתכנו מגבלות זמן של המערכת.</p>}
 <p>פתחו קובץ שמע מקומי. האקורדים יוצגו תחילה, ואחריהם הפעימות. קוראים משמאל לימין. כל משבצת מייצגת פעימה ובה האקורד שנמשך הכי הרבה זמן באותה פעימה. קו אלכסוני מסמן המשך. המרווחים מפרידים בין תיבות. בתפריט ניתן להציג את דרגת השורש בסולם המשוער. לחיצה על אקורד או פעימה מעבירה למקום המתאים.</p>
 <p>המשקל משוער לפי הדגשות וחלוקת הפעימות. אם החלוקה אינה ברורה מוצג רק מספר הפעימות בתיבה. בבחירת 6/8, 9/8 או 12/8 כל משבצת היא פעימה של שלוש שמיניות. אפשר לבחור משקל ידנית או לאפס לזיהוי אוטומטי.</p>
 <p>לחצו על A בתחילת קטע ועל B בסופו כדי לחזור עליו בלולאה. לביטול בחרו בניקוי לולאה. אפשר לשנות גם את גובה השמע דרך המתג המופיע לאחר שינוי הסולם. לחיצה ארוכה על פעימה מציעה אקורדים חלופיים.</p>
 <p>רווח לניגון ולהשהיה, חצים לדילוג של חמש שניות, M להשתקה. במקרה של כשל נסו שוב במקטעים. ייתכנו הבדלים בזמני המעברים.</p>
 <p>ניתוחים נשמרים מקומית. ייצוא מהספרייה כולל שמות ונתוני ניתוח בלבד. לייבוא בחרו את קובץ הספרייה ולאחר מכן פתחו את השמע המקורי.</p>
 <p>Chord Flow 0.4 · גרסת פיתוח</p></>}
 {view==='רישיונות קוד פתוח'&&<Licenses/>}
 </dialog></>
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
 return <><table className="data"><tbody>{permissions.map((p,i)=><tr key={p}><td>
  <strong>{['גישה למוזיקה','פעילות ברקע','התראות'][i]}</strong>
  {p==='battery'?<span className="grant" data-yes={state.battery&&!state.restricted}>
   {state.battery===undefined?'בודק…':state.restricted?'מוגבלת במערכת':state.battery?'ללא אופטימיזציית סוללה':'חיסכון בסוללה פעיל'}</span>:
  <span className="grant" data-yes={state[p]}>{state[p]===undefined?'בודק…':state[p]?'✓ מאושרת':'לא מאושרת'}</span>}
  {p==='battery'&&state.restricted&&<p role="alert">המערכת מגבילה פעילות ברקע. פתחו הגדרות ובחרו שימוש בסוללה ללא הגבלה.</p>}
  <p>{tips[p]}</p>
  {p==='notifications'&&state[p]&&<p>מתנגן כעת · {state.playing?'פעיל':'כבוי'} | קובץ · {state.item?'פעיל':'כבוי'} | תור · {state.queue?'פעיל':'כבוי'}</p>}
  {!state[p]&&<button onClick={()=>ask(p)}>{p==='battery'?'הגדרות חיסכון בסוללה':'בקשת הרשאה'}</button>}
  <button onClick={()=>ask(p==='notifications'&&state[p]?p:'settings')}>הגדרות</button>
 </td></tr>)}</tbody></table>{problem&&<p role="alert">{problem}</p>}</>
}
