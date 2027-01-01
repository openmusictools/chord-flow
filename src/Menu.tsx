import Accordion from '@mui/material/Accordion'
import AccordionSummary from '@mui/material/AccordionSummary'
import AccordionDetails from '@mui/material/AccordionDetails'
import {notifyUI} from './Feedback'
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
 }).catch(()=>warn('לא הצלחנו לפתוח את הניתוחים השמורים במכשיר'))
 useEffect(()=>{void refresh()},[])
 async function download(){
  try{await saveText('Chord-Flow-Analyses.json',JSON.stringify(await exportLibrary(scores)))}
  catch{warn('לא הצלחנו להכין את הגיבוי. נסו שוב.')}
 }
 return <>
 <Tip id="saved">הגיבוי שומר את הניתוחים והתיקונים בלי קובצי השמע. כדי לנגן שיר שעבר לתיקייה אחרת, בחרו בו שוב דרך ״פתיחת שיר״.</Tip>
 <label><Checkbox checked={scores} onChange={e=>include(e.target.checked)}/> כולל שיאים באימון שמיעה</label>
 <nav><Button onClick={download}>גיבוי הניתוחים</Button>
 <Button component="label" variant="outlined">שחזור מגיבוי<input hidden type="file" accept=".json" onChange={async e=>{
  const file=e.target.files?.[0];e.target.value=''
  if(!file)return
  try{if(file.size>32e6)throw Error();await importLibrary(JSON.parse(await file.text()));warn('הניתוחים שוחזרו');await refresh()}
  catch{warn('בחרו קובץ גיבוי של Chord Flow בגודל עד 32 מ״ב.')}
 }}/></Button>
 <Button onClick={async()=>{await manage();await refresh()}}>מחיקת כל הניתוחים</Button></nav>
 <p>{error||(!list.length?'עדיין אין ניתוחים שמורים':'בחרו שיר לפתיחה. קובצי השמע אינם כלולים בייצוא.')}</p>
 {list.length>0&&<TextField fullWidth size="small" margin="normal" type="search" label="חיפוש לפי שם השיר" value={query} onChange={e=>search(e.target.value)}/>}
 {query&&!list.some(x=>x.name.toLowerCase().includes(query.trim().toLowerCase()))&&<p>לא נמצאו שירים בשם הזה</p>}
 {list.filter(x=>x.name.toLowerCase().includes(query.trim().toLowerCase())).map(({digest,name,paths})=><Button key={digest} onClick={async()=>{
  for(const path of paths){
   try{open(await readSource({path,name}));return}catch{}
  }
  notifyUI('קובץ השמע אינו זמין. יש לפתוח אותו ידנית דרך פתיחת שיר.')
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
 const [tipsReset,setTipsReset]=useState(false)
 useEffect(()=>{if(view!=='הגדרות')setTipsReset(false)},[view])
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
 const items=['ניתוחים שמורים',...(installed()?['תור ניתוח']:[]),...(info?['פרטי השיר']:[]),...(permissions.length?['הרשאות']:[]),'עזרה',...(android||windows?['עדכונים']:[]),'רישיונות קוד פתוח']
 function close(){direct.current=false;d.current?.close();set('')}
 return <><Button aria-label="תפריט" className="hamburger" onClick={()=>{refreshInstall(i=>i+1);present('')}}><span className="menuGlyph" aria-hidden="true"/></Button>
 <dialog className="drawer" ref={d} onCancel={e=>{e.preventDefault();back()}} onClose={()=>{if(!d.current?.open)set('')}}>
 <nav><IconButton onClick={close} aria-label="סגירת תפריט">×</IconButton>{view&&<Button onClick={back}>חזרה</Button>}<strong>{view||'Chord Flow'}</strong></nav>
 {!view&&<><ListItemButton component="button" onClick={()=>present('הגדרות')}>הגדרות</ListItemButton>
 {info&&!training&&<ListItemButton component="button" disabled={!start} onClick={()=>{close();start()}}>{start?'אימון שמיעה':'אימון שמיעה · זמין אחרי זיהוי התיבות'}</ListItemButton>}{items.map(x=><ListItemButton component="button" key={x} onClick={()=>present(x)}>{x}</ListItemButton>)}
 <ListItemButton component="button" onClick={()=>{close();dict()}}>מילון אקורדים</ListItemButton></>}
 {view==='הגדרות'&&<div className="preferences">
 <Setup prefs={prefs} update={update}
 playback={<label><Switch checked={audioShift} onChange={e=>sound(e.target.checked)}/> שינוי גובה השמע עם הסולם</label>}
 display={<>
 <label><Switch checked={!light} onChange={theme}/> מצב כהה</label> <label><Switch checked={sol} onChange={()=>change(!sol)}/> שמות תווים · {sol?'דו רה מי':'ABC'}</label>
 <label><Switch checked={degrees} onChange={()=>setDegrees(!degrees)}/> הצגת דרגת האקורד בסולם</label>
 <label><Switch checked={!collapsed} onChange={e=>collapse(!e.target.checked)}/> הצגת האקורד המתנגן והאצבוע</label>
 </>}
 analysis={installed()?<QueueSettings/>:null}/>
 <div className="setup2"><h3>מסך ופרטיות</h3>
 <label><Switch checked={hidden} onChange={e=>hide(e.target.checked)}/> הסתרת שם השיר בפקדי הנגינה של המכשיר</label>
 <label><Switch defaultChecked={localStorage.keepScreen!=='off'} onChange={e=>{
  localStorage.keepScreen=e.target.checked?'on':'off'
  window.dispatchEvent(new Event('screen-setting'))
 }}/> השארת המסך דולק בתצוגת האקורדים</label>
 {!!permissions.length&&<Button onClick={()=>present('הרשאות',false,true)}>הרשאות המכשיר</Button>}
 <h3>טיפים</h3>
 <Button style={tipsReset?{backgroundColor:"#00745f",color:"#fff"}:undefined} variant={tipsReset?'contained':'text'} color={tipsReset?'success':'primary'} onClick={()=>{
  Object.keys(localStorage).filter(k=>k.startsWith('tip-1-')).forEach(k=>localStorage.removeItem(k))
  window.dispatchEvent(new Event('tips-reset'));setTipsReset(true)
 }}><span aria-live="polite">{tipsReset?'הטיפים יוצגו מחדש':'הצגת הטיפים מחדש'}</span></Button>
 </div></div>}
 {view==='ניתוחים שמורים'&&<Saved manage={manage} open={f=>{close();open(f)}}/>}
 {(view==='תור ניתוח'||view==='כשלים בתור')&&installed()&&<Queue failed={view==='כשלים בתור'} showFailed={v=>present(v?'כשלים בתור':'תור ניתוח')}/>}
 {view==='פרטי השיר'&&info}
 {view==='הרשאות'&&<Permissions/>}
 {(android||windows)&&view==='עדכונים'&&<Updates/>}
 {view==='עזרה'&&<>
 <Guide/>
 <h3>נגינה עם השיר</h3>
 <p>בחרו ״פתיחת שיר״ ופתחו קובץ מהמכשיר. אפשר להתחיל לנגן ברגע שהאקורדים מופיעים. אחרי זיהוי הקצב, כל משבצת מייצגת פעימה.</p>
 <Accordion disableGutters elevation={0}><AccordionSummary expandIcon={<span aria-hidden>⌄</span>}>איך קוראים את הטבלה?</AccordionSummary><AccordionDetails>
 <p>קראו משמאל לימין. הקו בין התיבות מסמן התחלה של תיבה חדשה. לוכסן לבדו <bdi>/</bdi> אומר להמשיך את האקורד הקודם. מקף מציין שלא זוהה אקורד.</p>
 <p>לוכסן בתוך שם האקורד מציין בס. למשל, ב־<bdi>C/E</bdi> מנגנים את האקורד <bdi>C</bdi> כשהצליל הנמוך הוא <bdi>E</bdi>.</p>
 <p>לחצו על משבצת כדי לעבור אליה. כדי להשאיר את התרשים מולכם בזמן שהשיר ממשיך, בחרו ״נעיצת אקורד״. ״חזרה למעקב״ תחזיר את התצוגה לאקורד שמתנגן.</p></AccordionDetails></Accordion>
 <Accordion disableGutters elevation={0}><AccordionSummary expandIcon={<span aria-hidden>⌄</span>}>איך מתרגלים קטע שוב ושוב?</AccordionSummary><AccordionDetails>
 <p>לחצו על <bdi>A</bdi> בתחילת הקטע ועל <bdi>B</bdi> בסופו. הנגינה תחזור לנקודת ההתחלה בכל פעם שתגיע לסוף הקטע. לחצו על ״ביטול הלולאה״ כדי להמשיך בשיר.</p>
 {!android&&<p>במקלדת, מקש הרווח עוצר וממשיך את הנגינה. חץ ימינה מדלג חמש שניות קדימה וחץ שמאלה חוזר חמש שניות לאחור. המקש <bdi>M</bdi> משתיק ומחזיר את השמע.</p>}</AccordionDetails></Accordion>
 <Accordion disableGutters elevation={0}><AccordionSummary expandIcon={<span aria-hidden>⌄</span>}>איך מתקנים אקורד או משקל?</AccordionSummary><AccordionDetails>
 <p>אחרי הופעת הפעימות, לחצו לחיצה ארוכה על משבצת. בחרו אם לתקן רק אותה או את כל רצף הפעימות של אותו אקורד. בחירת אקורד מהרשימה מחילה את התיקון מיד.</p>
 <p>אם התיבות מתחילות במקום לא צפוי, נסו לבחור משקל אחר ליד הקצב. ״איפוס״ מחזיר את המשקל שזוהה בשיר.</p></AccordionDetails></Accordion>
 <Accordion disableGutters elevation={0}><AccordionSummary expandIcon={<span aria-hidden>⌄</span>}>איך עוברים לסולם נוח יותר?</AccordionSummary><AccordionDetails>
 <p>הכפתורים <bdi>−</bdi> ו־<bdi>+</bdi> מזיזים את האקורדים בחצי טון בכל לחיצה. לחצו על המספר ביניהם כדי לבחור סולם או לחזור ל״מקור״.</p>
 <p>רוצים לשמוע את השיר בסולם המוצג? הפעילו את ״שינוי גובה השמע עם הסולם״. כשהשמע נשאר בסולם המקורי, היעזרו בהנחיות לקאפו או לקלידים.</p>
 <p>אם הסולם שזוהה שגוי, פתחו את ״תיקון סולם המקור״. התיקון משנה את שם הסולם ואת הדרגות. ב״הגדרות״ אפשר לבחור כלי נגינה וסולמות מועדפים.</p></AccordionDetails></Accordion>
 <Accordion disableGutters elevation={0}><AccordionSummary expandIcon={<span aria-hidden>⌄</span>}>איך מתאמנים בזיהוי אקורדים?</AccordionSummary><AccordionDetails>
 <p>אחרי זיהוי התיבות, פתחו בתפריט את ״אימון שמיעה״. האזינו לקטע המסומן ובחרו את האקורד ששמעתם. אפשר להשמיע אותו שוב או להפעיל חזרה אוטומטית.</p>
 <p>הציון מבוסס על התשובות הנכונות בניסיון הראשון. אם מופיע רק כפתור לגילוי האקורד, השאלה לא נכללת בציון.</p></AccordionDetails></Accordion>
 <Accordion disableGutters elevation={0}><AccordionSummary expandIcon={<span aria-hidden>⌄</span>}>איך מדפיסים או שומרים קובץ?</AccordionSummary><AccordionDetails>
 <p>פתחו את ״פרטי השיר״. לאחר זיהוי התיבות, בחרו ״הדפסה ושמירת PDF״. אפשר להשאיר רווח לכתיבה ולהוסיף תרשימי אצבוע לכלי שבחרתם בהגדרות.</p>
 <p>לשמירת האקורדים עם זמני המעבר, בחרו סוג קובץ ולחצו על ״ייצוא״. לגיבוי כל הניתוחים פתחו ״ניתוחים שמורים״ ובחרו ״גיבוי הניתוחים״. שמרו את קובצי השמע בנפרד.</p></AccordionDetails></Accordion>
 {installed()&&<Accordion disableGutters elevation={0}><AccordionSummary expandIcon={<span aria-hidden>⌄</span>}>איך מכינים כמה שירים מראש?</AccordionSummary><AccordionDetails>
 <p>פתחו ״תור ניתוח״ ובחרו ״הוספת שירים״. לחצו על ״הפעלת התור״ כדי להתחיל מיד. להפעלה בזמן טעינה, פתחו ״הגדרות״ והפעילו את ״הפעלה אוטומטית בחיבור למטען״.</p>
 <p>ניתוק המטען משהה תור שהתחיל אוטומטית. תור שהפעלתם ידנית ממשיך גם בלי מטען. התוצאות יופיעו ב״ניתוחים שמורים״.</p>
 <p>{android?'אם הניתוח נעצר כשהמסך כבוי, פתחו בתפריט את ״הרשאות״ ובדקו אם המכשיר מגביל פעילות ברקע.':'סגירת החלון משאירה את התור פעיל. ליציאה מלאה השתמשו בסמל של Chord Flow ליד השעון.'}</p></AccordionDetails></Accordion>}
 <Accordion disableGutters elevation={0}><AccordionSummary expandIcon={<span aria-hidden>⌄</span>}>מה עושים אם הניתוח נעצר?</AccordionSummary><AccordionDetails>
 <p>אם האקורדים כבר זמינים, בחרו ״ניסיון נוסף לזיהוי הקצב״. אם השיר כולו לא נותח, נסו ״ניתוח במקטעים״. חלוקה למקטעים עשויה להשפיע על הדיוק.</p>
 <p>כדי לראות שוב את ההסברים הקצרים במסכי האפליקציה, פתחו ״הגדרות״ ובחרו ״הצגת הטיפים מחדש״.</p></AccordionDetails></Accordion>
 <p dir="ltr">Chord Flow 2.1.1-beta.1</p></>}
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
  const check=()=>permission('statuses').then(set).catch(()=>warn('לא הצלחנו לבדוק אילו הרשאות אושרו. בדקו בהגדרות המכשיר.'))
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
   {state.battery===undefined?'בודק…':state.restricted?'מוגבלת במערכת':state.battery?'ללא הגבלת סוללה':'חיסכון בסוללה פעיל'}</span>:
  <span className="grant" data-yes={state[p]}>{state[p]===undefined?'בודק…':state[p]?'✓ מאושרת':'לא מאושרת'}</span>}
  {p==='battery'&&state.restricted&&<p role="alert">המערכת מגבילה פעילות ברקע. פתחו הגדרות ובחרו שימוש בסוללה ללא הגבלה.</p>}
  <p>{tips[p]}</p>
  {p==='notifications'&&state[p]&&<p>מתנגן כעת · {state.playing?'פעיל':'כבוי'} | קובץ · {state.item?'פעיל':'כבוי'} | תור · {state.queue?'פעיל':'כבוי'}</p>}
  {!state[p]&&<Button onClick={()=>ask(p)}>{p==='battery'?'הגדרות חיסכון בסוללה':'בקשת הרשאה'}</Button>}
  <Button onClick={()=>ask(p==='notifications'&&state[p]?p:'settings')}>הגדרות</Button>
 </td></tr>)}</tbody></table>{problem&&<p role="alert">{problem}</p>}</>
}
