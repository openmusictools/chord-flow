import TextField from '@mui/material/TextField'
import Checkbox from '@mui/material/Checkbox'
import ListItemButton from '@mui/material/ListItemButton'
import IconButton from '@mui/material/IconButton'
import Switch from '@mui/material/Switch'
import Button from '@mui/material/Button'
import {Updates} from './Updates'
import {Tip} from './Practice'
import {Licenses} from './Licenses'
import React,{useEffect,useRef,useState} from 'react'
import {Setup} from './Setup'
import {Queue,QueueSettings} from './Queue'
import {android,windows,saveText,installed,permissions,permission,readSource} from './platform'
import {library,importLibrary,exportLibrary} from './cache.js'

function Saved({open,manage}:{open:(f:File)=>void,manage:()=>Promise<void>}){
 const [scores,include]=useState(false)
 const [query,search]=useState('')
 const [list,set]=useState<any[]>([])
 const [error,warn]=useState('')
 const refresh=()=>library().then(songs=>{
  const recent:string[]=JSON.parse(localStorage.recentSongs||'[]')
  const rank=new Map(recent.map((key,i)=>[key,i]))
  set(songs.sort((a:{digest:string},b:{digest:string})=>(rank.get(a.digest)??Infinity)-(rank.get(b.digest)??Infinity)))
 }).catch(()=>warn('אין גישה לאחסון'))
 useEffect(()=>{void refresh()},[])
 async function download(){
  try{await saveText('Chord-Flow-Analyses.json',JSON.stringify(await exportLibrary(scores)))}
  catch{warn('קריאת הניתוחים לייצוא נכשלה')}
 }
 return <>
 <Tip id="saved">חפשו שיר שכבר פתחתם. אם קובץ השמע עבר למקום אחר, פתחו אותו שוב מהמכשיר.</Tip>
 <label><Checkbox checked={scores} onChange={e=>include(e.target.checked)}/> לכלול שיאי מבחן בייצוא</label>
 <nav><Button onClick={download}>ייצוא ללא נתיבים</Button>
 <Button component="label" variant="outlined">ייבוא<input hidden type="file" accept=".json" onChange={async e=>{
  const file=e.target.files?.[0];e.target.value=''
  if(!file)return
  try{if(file.size>32e6)throw Error();await importLibrary(JSON.parse(await file.text()));warn('הייבוא הושלם');await refresh()}
  catch{warn('הייבוא נכשל. יש לבחור קובץ ניתוחים תקין עד 32MB')}
 }}/></Button>
 <Button onClick={async()=>{await manage();await refresh()}}>ניקוי מטמון</Button></nav>
 <p>{error||(!list.length?'עדיין אין ניתוחים שמורים':'בחרו שיר לפתיחה. קובצי השמע אינם כלולים בייצוא.')}</p>
 {list.length>0&&<TextField fullWidth size="small" margin="normal" type="search" label="חיפוש לפי שם השיר" value={query} onChange={e=>search(e.target.value)}/>}
 {query&&!list.some(x=>x.name.toLowerCase().includes(query.trim().toLowerCase()))&&<p>לא נמצאו שירים בשם הזה</p>}
 {list.filter(x=>x.name.toLowerCase().includes(query.trim().toLowerCase())).map(({digest,name,paths})=><Button key={digest} onClick={async()=>{
  for(const path of paths){
   try{open(await readSource({path,name}));return}catch{}
  }
  alert('קובץ השמע אינו זמין. יש לפתוח אותו ידנית דרך פתיחת שיר.')
 }}>{name}</Button>)}
 </>
}
const tips:Record<string,string>={
 media:'גישה לשמע מאפשרת קריאת קובצי מוזיקה. לבחירת קובץ בודד מספיק בורר הקבצים. אם תרצו גישה רחבה, בחרו ״אפשר״ בחלון המערכת.',
 battery:'חיסכון בסוללה עלול לעצור תור ארוך. בהגדרות הסוללה בחרו את Chord Flow והתירו פעילות ברקע. הפעולה עשויה להגביר צריכת חשמל.',
 notifications:'לאישור עדכונים על סיום שיר ועל סיום התור לחצו על ״אפשר״. ניתן להשתיק כל ערוץ בנפרד בהגדרות ההתראות.'
}
export function Menu({prefs,update,audioShift,sound,collapsed,collapse,start,training,open,manage,sol,change,info,hidden,hide,theme,dict,light,degrees,setDegrees}:any){
 const [view,set]=useState('')
 const d=useRef<HTMLDialogElement>(null)
 const [,refreshInstall]=useState(0)
 const direct=useRef(false)
 const viaSettings=useRef(false)
 function present(page:string,fromPlayer=false,settingsLink=false){
  viaSettings.current=settingsLink
  if(page==='הגדרות נגינה')page='הגדרות'
  const drawer=d.current
  if(drawer?.open&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const x=page?14:-14
   drawer.animate([{opacity:.82,transform:'translateX('+x+'px)'},{opacity:1,transform:'none'}],{duration:165,easing:'ease-out'})
  }
  direct.current=fromPlayer
  set(page)
  if(!d.current?.open)d.current?.showModal()
  d.current?.scrollTo(0,0)
 }
 function back(){
  if(viaSettings.current)present('הגדרות')
  else if(view==='כשלים בתור')present('תור ניתוח')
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
 const items=['ניתוחים שמורים',...(installed()?['תור ניתוח']:[]),...(info?['פרטי השיר']:[]),...(permissions.length?['הרשאות']:[]),'עזרה','עדכונים','רישיונות קוד פתוח']
 function close(){direct.current=false;d.current?.close();set('')}
 return <><Button aria-label="תפריט" className="hamburger" onClick={()=>{refreshInstall(i=>i+1);present('')}}><span/></Button>
 <dialog className="drawer" ref={d} onClose={()=>{if(!d.current?.open)set('')}}>
 <nav><IconButton onClick={close} aria-label="סגירת תפריט">×</IconButton>{view&&<Button onClick={back}>חזרה</Button>}<strong>{view||'Chord Flow'}</strong></nav>
 {!view&&<><ListItemButton component="button" onClick={()=>present('הגדרות')}>הגדרות</ListItemButton>
 {info&&!training&&<ListItemButton component="button" disabled={!start} onClick={()=>{close();start()}}>{start?'אימון שמיעה':'אימון זמין לאחר זיהוי תיבות'}</ListItemButton>}{items.map(x=><ListItemButton component="button" key={x} onClick={()=>present(x)}>{x}</ListItemButton>)}
 <ListItemButton component="button" onClick={()=>{close();dict()}}>מילון אקורדים</ListItemButton></>}
 {view==='הגדרות'&&<div className="preferences">
 <Setup prefs={prefs} update={update}
 playback={<label><Switch checked={audioShift} onChange={e=>sound(e.target.checked)}/> שינוי גובה השמע עם הסולם</label>}
 display={<>
 <label><Switch checked={!light} onChange={theme}/> מצב כהה</label> <label><Switch checked={sol} onChange={()=>change(!sol)}/> שמות תווים · {sol?'דו רה מי':'ABC'}</label>
 <label><Switch checked={degrees} onChange={()=>setDegrees(!degrees)}/> הצגת דרגות</label>
 <label><Switch checked={!collapsed} onChange={e=>collapse(!e.target.checked)}/> הצגת האקורד המתנגן והאצבוע</label>
 </>}
 analysis={installed()?<QueueSettings/>:null}/>
 <div className="setup2"><h3>מסך ופרטיות</h3>
 <label><Switch checked={hidden} onChange={e=>hide(e.target.checked)}/> הסתרת פרטי השיר בפקדי המערכת</label>
 <label><Switch defaultChecked={localStorage.keepScreen!=='off'} onChange={e=>{
  localStorage.keepScreen=e.target.checked?'on':'off'
  window.dispatchEvent(new Event('screen-setting'))
 }}/> השארת המסך דולק בתצוגת האקורדים</label>
 {!!permissions.length&&<Button onClick={()=>present('הרשאות',false,true)}>הרשאות המכשיר</Button>}
 <h3>טיפים</h3>
 <Button onClick={()=>{
  Object.keys(localStorage).filter(k=>k.startsWith('tip-1-')).forEach(k=>localStorage.removeItem(k))
  window.dispatchEvent(new Event('tips-reset'));close()
 }}>הצגת הטיפים מחדש</Button>
 </div></div>}
 {view==='ניתוחים שמורים'&&<Saved manage={manage} open={f=>{close();open(f)}}/>}
 {(view==='תור ניתוח'||view==='כשלים בתור')&&installed()&&<Queue failed={view==='כשלים בתור'} showFailed={v=>present(v?'כשלים בתור':'תור ניתוח')}/>}
 {view==='פרטי השיר'&&info}
 {view==='הרשאות'&&<Permissions/>}
 {view==='עדכונים'&&<Updates/>}
 {view==='עזרה'&&<>
 <Guide/>
 <h3>איך מתחילים?</h3>
 <p>פתחו שיר מהמכשיר ולחצו על נגינה. האקורדים יופיעו תחילה ואחריהם הפעימות. קראו משמאל לימין. / ממשיך את האקורד הקודם, ומקף מציין שאין אקורד.</p>
 <h3>איך מתרגלים מעבר?</h3>
 <p>לחצו על פעימה כדי לדלג אליה. סמנו התחלה עם A וסיום עם B. הקטע יחזור עד שתלחצו על ניקוי לולאה. במחשב השתמשו ברווח לעצירה ובהמשך, בחצים לדילוג ובמקש M להשתקה.</p>
 <p>לשינוי סולם לחצו על המספר בין מינוס לפלוס. בחרו ״מקור״ לאיפוס. לחיצה ארוכה על משבצת מאפשרת לשנות פעימה אחת או רצף שלם, גם בין תיבות.</p>
 <p>החלוקה לא מתאימה לשיר? נסו משקל אחר ליד הקצב. לחצו על איפוס כדי לחזור לזיהוי המקורי.</p>
 <h3>איך שומרים?</h3>
 <p>הניתוחים נשמרים במכשיר. לייצוא שיר אחד פתחו את פרטיו. לגיבוי הספרייה בחרו ״ניתוחים שמורים״. שמרו את קובצי השמע בנפרד.</p>
 {installed()&&<p>לתרגול מחר הוסיפו שירים לתור והפעילו אותו עכשיו או בחיבור למטען. הניתוק משהה תור אוטומטי. {android?'אם העיבוד נעצר, בדקו את הרשאות הרקע והסוללה.':'סגירת החלון משאירה את התור פעיל. ליציאה השתמשו בסמל ליד השעון.'}</p>}
 <p dir="ltr">Chord Flow 2.0.0-beta.5</p></>}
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
  {!state[p]&&<Button onClick={()=>ask(p)}>{p==='battery'?'הגדרות חיסכון בסוללה':'בקשת הרשאה'}</Button>}
  <Button onClick={()=>ask(p==='notifications'&&state[p]?p:'settings')}>הגדרות</Button>
 </td></tr>)}</tbody></table>{problem&&<p role="alert">{problem}</p>}</>
}
