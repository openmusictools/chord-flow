import {missing} from './check'
import {Offline} from './Offline'
import React,{useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import Rhythm from './RhythmPanel.tsx'
import {rhythmGrid} from './rhythm.js'
import {analyze,nativeAndroid} from './analysis'
import {cacheCount,clearCache} from './cache.js'
import {label,estimate,type Segment} from './music'
import './style.css'
import {Transport} from './Transport'
import {serialize} from './export'

function Lab({chord,full,light}:{chord:string,full:boolean,light:boolean}){
 const initial=useRef(chord)
 const frame=useRef<HTMLIFrameElement>(null)
 function sync(){
 const w=frame.current?.contentWindow
 if(!w||!w.document.querySelector('main'))return
 const doc=w.document
 doc.documentElement.classList.toggle('night',!light)
 doc.documentElement.classList.toggle('embedded',!full)
 if(!doc.getElementById('flow-theme')){
   const css=doc.createElement('link')
   css.id='flow-theme';css.rel='stylesheet';css.href='../lab-theme.css'
   doc.head.append(css)
 }
 if(full){
   doc.querySelector('.hdr-actions')?.childNodes.forEach(node=>{if(node.nodeType===3)node.textContent=''})
   return
 }
 w.document.querySelectorAll<HTMLElement>('header,footer,section[aria-labelledby=h-pick]').forEach(el=>el.hidden=true)
 w.document.querySelector('main')!.style.display='block'
 w.history.replaceState(null,'','?c='+encodeURIComponent(chord))
 w.dispatchEvent(new PopStateEvent('popstate'))
 }
 useEffect(sync,[chord,light])
 return <iframe ref={frame} title="מילון אקורדים" src={"./lab/index.html?c="+encodeURIComponent(initial.current)} onLoad={sync}/>
}
function App(){
 const [light,setLight]=useState(document.body.classList.contains('light'))
 useEffect(()=>{document.body.classList.toggle('light',light)},[light])
 const picker=useRef<HTMLInputElement>(null)
 const [rows,set]=useState<Segment[]>([]),[file,select]=useState<File>(),[time,seek]=useState(0)
 const [status,msg]=useState(''),[shift,transpose]=useState(0),[simple,toggle]=useState(false)
 const [full,show]=useState(false),[pin,lock]=useState(''),[busy,loading]=useState(false)
 const player=useRef<HTMLAudioElement>(null)
 const [raw,setRaw]=useState<{beats:number[],downbeats:number[],duration:number}|null>(null),[override,setMeter]=useState(0)
 const grid=React.useMemo(()=>raw?rhythmGrid(raw,override):null,[raw,override])
 const job=useRef<AbortController|null>(null)
 async function manage(){
   try{
     const count=await cacheCount()
     if(!count)return alert('המטמון ריק')
     if(confirm('מחיקת כל הניתוחים השמורים ('+count+')? בפתיחה הבאה השירים ינותחו מחדש.'))await clearCache()
   }catch{alert('לא ניתן לגשת למטמון')}
 }
 const index=rows.findIndex(([a,b])=>time>=a&&time<b)
 const display=(i:number)=>label(rows[i]?.[2]||'N',shift,simple)
 const current=display(index)
 const [failure,report]=useState(''),[storage,warn]=useState('')
 const chordKey=useRef('')
 const [limited,markLimited]=useState(false)
 async function load(f?:File,compact=false,retry=false){
  if(!f)return
  job.current?.abort()
  const controller=job.current=new AbortController()
  const {signal}=controller
  report('');loading(true)
  if(!retry){
   const p=player.current!
   p.pause()
   if(p.src)URL.revokeObjectURL(p.src)
   p.src=URL.createObjectURL(f)
   chordKey.current=''
   setRaw(null);setMeter(0);warn('');markLimited(false)
   select(f);set([]);seek(0);lock('');transpose(0)
  }
  let stage=''
  function update(text:string){
   if(job.current===controller){stage=text;msg(text)}
  }
  try{
   update('בודק תאימות…')
   const absent=missing()
   if(absent.length)throw Error('יש לעדכן את הדפדפן או Android System WebView · '+absent.join(', '))
   update('בודק ניתוחים שמורים…')
   const result=await analyze(f,signal,update,rows=>{
    if(!signal.aborted){set(rows);markLimited(compact)}
   },compact,retry?chordKey.current:'',key=>{if(!signal.aborted)chordKey.current=key},
   error=>{if(!signal.aborted)warn(error)})
   if(!signal.aborted){setRaw(result);if(compact)markLimited(true)}
  }catch(e){
   if(job.current!==controller)return
   const rhythm=!!chordKey.current
   if(signal.aborted)msg(rhythm?'ניתוח הקצב בוטל':'הניתוח בוטל')
   else{
    msg(rhythm?'ניתוח הקצב נכשל · האקורדים זמינים':'ניתוח האקורדים נכשל')
    report([nativeAndroid?'Chord Flow Native 0.3.0.1 · ORT Android 1.23.2':'Chord Flow 0.3.0 beta 1',navigator.userAgent,
     'RAM estimate (GB): '+((navigator as any).deviceMemory??'unknown'),
     'Duration (s): '+player.current?.duration+' / PCM 22050 Hz',
     'Compact: '+compact,stage,String(e)].join('\n'))
   }
  }finally{
   if(job.current===controller){job.current=null;loading(false)}
  }
 }
 const [format,choose]=useState('json')
 function save(){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([serialize(format,file!.name,rows,shift,simple,grid?{...grid,manual:!!override,original:raw}:undefined)]))
 link.download=file?.name+'.'+format;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 }
 return <main onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();load(e.dataTransfer.files[0])}}>
 <header><div className="brand"><img src="./flow.svg" width="46" height="46" alt=""/><div><strong dir="ltr">Chord Flow</strong><small>זיהוי אקורדים בשירים</small></div></div><button onClick={()=>show(true)}>מילון אקורדים</button>
 <button aria-label={light?'מצב כהה':'מצב בהיר'} onClick={()=>setLight(!light)}>{light?'☾':'☀'}</button>
 <button disabled={busy} onClick={manage}>מטמון</button>
 <button className="primary" onClick={()=>picker.current?.click()}>פתיחת שיר</button><input ref={picker} hidden type="file" accept="audio/*" onChange={e=>{load(e.target.files?.[0]);e.target.value=''}}/></header>
 {!file?<section className="home"><div className="intro"><small dir="ltr">OPEN MUSIC TOOLS</small>
 <h1>האקורדים של השיר שלך</h1>
 <p>בחרו שיר כדי לזהות את האקורדים ולנגן איתו</p></div>
 <div className="drop">
 <svg viewBox="0 0 180 56" width="180" aria-hidden="true">{[8,14,24,12,34,48,30,18,36,54,26,16,32,42,20,12,6].map((h,i)=><rect key={i} x={7+i*10} y={28-h/2} width="5" height={h} rx="2.5" fill={i%5===0||i===8?'#26b89c':'currentColor'}/>)}</svg>
 <button className="primary" onClick={()=>picker.current?.click()}>בחירת קובץ שמע</button>
 <p>או גררו שיר לכאן</p>
 <small dir="ltr">MP3 · WAV · FLAC · M4A · OGG · Opus</small></div>
 <p className="privacy">הניתוח מתבצע במכשיר שלך בלבד. השיר נשאר אצלך.</p><Offline/><footer><a href="https://github.com/openmusictools/chord-flow/releases" target="_blank" rel="noopener noreferrer">הורדות ל־Windows ול־Android</a><a href="https://github.com/openmusictools/chord-flow" target="_blank" rel="noopener noreferrer">GitHub</a></footer></section>:
 <><h2>{file.name}</h2><p role="status" aria-busy={busy}>{status} {busy&&<button onClick={()=>job.current?.abort()}>ביטול ניתוח</button>}</p>
 {failure&&<details><summary>פרטי התקלה</summary><pre dir="ltr">{failure}</pre>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(failure);alert('הדוח הועתק')}catch{prompt('העתקת דוח',failure)}}}>העתקת דוח אבחון</button></details>}
 {storage&&<details><summary>הניתוח זמין · בעיה במטמון המקומי</summary><pre>{storage}</pre></details>}
 {!busy&&!raw&&(failure||rows.length>0)&&<nav>
 <button onClick={()=>load(file,false,!!rows.length)}>{rows.length?'נסה שוב לנתח קצב בלבד':'נסה שוב'}</button>
 <button onClick={()=>load(file,true,!!rows.length)}>ניסיון במקטעים (עשוי להשפיע על הדיוק)</button></nav>}
 {limited&&<small>ניתוח במקטעים · ייתכנו שינויים בזיהוי</small>}
 {!!rows.length&&<div className="grid"><section>
 <nav>{shift!==0&&<>סולם יעד <b dir="ltr">{estimate(rows,shift)}</b></>}
 {shift?'סולם מקור (משוער)':'סולם משוער'} <b dir="ltr">{estimate(rows,0)}</b>
 <button disabled={shift<=-12} onClick={()=>transpose(shift-1)}>−</button>
 <button onClick={()=>transpose(0)} dir="ltr">{shift}</button>
 <button disabled={shift>=12} onClick={()=>transpose(shift+1)}>+</button>
 <button onClick={()=>toggle(!simple)}>{simple?'פשוט':'מלא'}</button>
 <select aria-label="פורמט ייצוא" value={format} onChange={e=>choose(e.target.value)}>{['json','csv','txt','lab'].map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select>
 <button onClick={save}>ייצוא</button></nav>
 {shift!==0&&<p>הטרנספוזיציה משנה את התצוגה והייצוא בלבד</p>}
 <Rhythm {...{grid,time,override,setMeter,rows,index,shift,simple}}
 jump={t=>{player.current!.currentTime=t+0.0001;seek(t+0.0001)}}/>
 <p>ייתכנו טעויות בזיהוי האקורדים ובזמני המעבר.</p></section>
 <aside><button onClick={()=>lock(pin?'':current)}>{pin?'חזרה למעקב':'נעיצת אקורד'}</button>
 {(pin||current)!=='—'&&<Lab light={light} chord={pin||current} full={false}/>}</aside></div>}</>}
 {!!rows.length&&<Transport {...{player,rows,index,seek}}/>}
 <audio controls hidden={!file} ref={player} onTimeUpdate={e=>seek(e.currentTarget.currentTime)}/>
 {full&&<dialog open><button onClick={()=>show(false)}>סגירה ×</button><Lab light={light} chord="" full/></dialog>}
 </main>
}

document.body.classList.toggle('light',matchMedia('(prefers-color-scheme: light)').matches)
createRoot(document.getElementById('root')!).render(<App/>)
