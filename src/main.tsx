import {Offline} from './Offline'
import React,{useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {lookup,cacheCount,clearCache} from './cache.js'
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
 const player=useRef<HTMLAudioElement>(null),worker=useRef<Worker|null>(null)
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
 useEffect(()=>{document.getElementById('current')?.scrollIntoView({block:'nearest',inline:'center'})},[index])
 async function load(f?:File){
 if(!f||busy)return
 if(!window.isSecureContext||!crypto.subtle){
   alert('כדי לנתח שמע יש לפתוח את האתר דרך HTTPS או localhost')
   return
 }
 const controller=job.current=new AbortController()
 const {signal}=controller
 loading(true);select(f);set([]);seek(0);lock('');transpose(0);msg('בודק ניתוחים שמורים…')
 const p=player.current!
 if(p.src)URL.revokeObjectURL(p.src)
 p.src=URL.createObjectURL(f)
 try{
 const bytes=await f.arrayBuffer()
 const result=await lookup(bytes,async()=>{
 msg('מכין שמע לניתוח…')
 const ctx=new OfflineAudioContext(1,1,22050)
 const audio=await ctx.decodeAudioData(bytes)
 signal.throwIfAborted()
 if(audio.duration>1800)throw Error('ניתן לנתח עד 30 דקות')
 const pcm=new Float32Array(audio.length)
 for(let i=0;i<audio.numberOfChannels;i++){
 const channel=audio.getChannelData(i)
 for(let j=0;j<pcm.length;j++)pcm[j]+=channel[j]/audio.numberOfChannels
 }
 msg('מזהה אקורדים…')
 return new Promise<Segment[]>((resolve,reject)=>{
 const w=worker.current=new Worker('./worker.js',{type:'module'})
 signal.addEventListener('abort',()=>{w.terminate();reject(signal.reason)},{once:true})
 w.onerror=e=>reject(Error(e.message))
 w.onmessage=({data})=>{
 if(data.error)reject(Error(data.error))
 else if(data.chords)resolve(data.chords.map(([a,b,c]:Segment)=>[a,Math.min(b,audio.duration),c]).filter(([a,b]:Segment)=>b>a))
 else if(Number.isFinite(data.fraction))msg('מנתח '+Math.round(100*data.fraction)+'%')
 }
 w.postMessage(pcm,[pcm.buffer])
 })
 },undefined,signal)
 signal.throwIfAborted()
 set(result.chords);msg(result.cached?'נטען ניתוח שמור':'הניתוח נשמר במחשב')
 }catch(e){msg(signal.aborted?'הניתוח בוטל':'הניתוח נכשל · '+String(e))}
 finally{job.current=null;worker.current?.terminate();worker.current=null;loading(false)}
 }
 const [format,choose]=useState('json')
 function save(){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([serialize(format,file!.name,rows,shift,simple)]))
 link.download=file?.name+'.'+format;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 }
 return <main onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();load(e.dataTransfer.files[0])}}>
 <header><div className="brand"><span aria-hidden="true">♫</span><div><strong dir="ltr">Chord Flow</strong><small>זיהוי אקורדים בשירים</small></div></div><button onClick={()=>show(true)}>מילון אקורדים</button>
 <button aria-label={light?'מצב כהה':'מצב בהיר'} onClick={()=>setLight(!light)}>{light?'☾':'☀'}</button>
 <button disabled={busy} onClick={manage}>מטמון</button>
 <button className="primary" disabled={busy} onClick={()=>picker.current?.click()}>פתיחת שיר</button><input ref={picker} disabled={busy} hidden type="file" accept="audio/*" onChange={e=>{load(e.target.files?.[0]);e.target.value=''}}/></header>
 {!file?<section className="home"><div className="intro"><small dir="ltr">OPEN MUSIC TOOLS</small>
 <h1>האקורדים של השיר שלך</h1>
 <p>בחרו שיר כדי לזהות את האקורדים ולנגן איתו</p></div>
 <div className="drop">
 <svg viewBox="0 0 180 56" width="180" aria-hidden="true">{[8,14,24,12,34,48,30,18,36,54,26,16,32,42,20,12,6].map((h,i)=><rect key={i} x={7+i*10} y={28-h/2} width="5" height={h} rx="2.5" fill={i%5===0||i===8?'#26b89c':'currentColor'}/>)}</svg>
 <button className="primary" onClick={()=>picker.current?.click()}>בחירת קובץ שמע</button>
 <p>או גררו שיר לכאן</p>
 <small dir="ltr">MP3 · WAV · FLAC · M4A · OGG · Opus</small></div>
 <p className="privacy">הניתוח מתבצע במכשיר שלך בלבד. השיר נשאר אצלך.</p><Offline/><footer><a href="https://github.com/openmusictools/chord-flow/releases/tag/v0.1.0-preview.1" target="_blank" rel="noopener noreferrer">הורדות ל־Windows ול־Android</a><a href="https://github.com/openmusictools/chord-flow" target="_blank" rel="noopener noreferrer">GitHub</a></footer></section>:
 <><h2>{file.name}</h2><p role="status">{status} {busy&&<button onClick={()=>job.current?.abort()}>ביטול ניתוח</button>}</p>
 {!!rows.length&&<div className="grid"><section>
 <nav>סולם משוער <b dir="ltr">{estimate(rows,shift)}</b>
 <button disabled={shift<=-12} onClick={()=>transpose(shift-1)}>−</button>
 <button onClick={()=>transpose(0)} dir="ltr">{shift}</button>
 <button disabled={shift>=12} onClick={()=>transpose(shift+1)}>+</button>
 <button onClick={()=>toggle(!simple)}>{simple?'פשוט':'מלא'}</button>
 <select aria-label="פורמט ייצוא" value={format} onChange={e=>choose(e.target.value)}>{['json','csv','txt','lab'].map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select>
 <button onClick={save}>ייצוא</button></nav>
 {shift!==0&&<p>הטרנספוזיציה משנה את התצוגה והייצוא בלבד</p>}
 <article dir="ltr">{display(index-1)}<strong>{current}</strong>{display(index+1)}</article>
 <div className="track" dir="ltr">{rows.map(([a,b],i)=><button key={a} id={index===i?'current':undefined} style={{minWidth:Math.max(76,(b-a)*32)}} onClick={()=>{player.current!.currentTime=a+0.0001;seek(a+0.0001)}}>{display(i)}<br/><small>{a.toFixed(2)}s</small></button>)}</div>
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
