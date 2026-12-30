import {assess} from './music'
import {centres,sections,atTime} from './sections.js'
import {Changes} from './Changes'
import {Keyboard} from './Keyboard'
import {Guitar} from './Guitar'
import {Setup,Source,defaults} from './Setup'
import {preferred,move} from './preference.js'
import {Training} from './Training'
import {Keys,Tip,useDisplay} from './Practice'
import {changePitch} from './pitch'
import {assign,PlayBar,LocalPlayer,type Player} from './Player'
import {corrected} from './choices.js'
import {Menu} from './Menu'
import {foregroundAnalysis,initQueue,syncNight} from './Queue'
import {type Target,nativeQueue,night,notify,connect,nativeFiles,sources,readSource} from './platform'
import {notation} from './music'
import {missing} from './check'
import {Offline} from './Offline'
import React,{useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import Rhythm from './RhythmPanel.tsx'
import {rhythmGrid,activeIndex} from './rhythm.js'
import {analyze,nativeEngine} from './analysis'
import {cacheCount,clearCache} from './cache.js'
import {label,estimate,type Segment} from './music'
import './style.css'
import Button from '@mui/material/Button'
import {createTheme,ThemeProvider} from '@mui/material/styles'
const themes=[false,true].map(light=>createTheme({direction:'rtl',palette:{mode:light?'light':'dark',primary:{main:light?'#6049d8':'#c2b6ff'}},typography:{fontFamily:'Heebo,Arial',button:{fontWeight:650,textTransform:'none',fontSize:15}},shape:{borderRadius:24},components:{MuiButton:{defaultProps:{disableElevation:true},styleOverrides:{root:{padding:'9px 17px'}}}}}))
import {Transport} from './Transport'
import {Details} from './Details'

function PianoLab({chord,full,light,sol,left}:{left?:boolean,chord:string,full:boolean,light:boolean,sol:boolean}){
 const initial=useRef(chord)
 const frame=useRef<HTMLIFrameElement>(null)
 function sync(){
 const w=frame.current?.contentWindow
 if(!w||!w.document.querySelector('main'))return
 const doc=w.document
 doc.documentElement.classList.toggle('night',!light)
 doc.documentElement.classList.toggle('leftHand',!!left)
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
 w.history.replaceState(null,'','?c='+encodeURIComponent(chord)+'&sol='+(sol?1:0))
 w.dispatchEvent(new PopStateEvent('popstate'))
 }
 useEffect(sync,[chord,light,sol,left])
 return <iframe ref={frame} title="מילון אקורדים" src={"./lab/index.html?c="+encodeURIComponent(initial.current)+'&sol='+(sol?1:0)} onLoad={sync}/>
}
function Lab(props:any){
 return !props.full&&props.chord.includes('/')?<Keyboard name={props.chord}/>:<PianoLab {...props}/>
}
function App(){
 const [sol,change]=useState(localStorage.getItem('notation')==='sol')
 useEffect(()=>{localStorage.setItem('notation',sol?'sol':'abc')},[sol])
 const [light,setLight]=useState(localStorage.theme?localStorage.theme==='light':document.body.classList.contains('light'))
 useEffect(()=>{document.body.classList.toggle('light',light);localStorage.theme=light?'light':'dark'},[light])
 const picker=useRef<HTMLInputElement>(null)
 const [original,set]=useState<Segment[]>([]),[file,select]=useState<File>(),[time,seek]=useState(0)
 const [status,msg]=useState(''),[simple,toggle]=useState(false)
 const [full,show]=useState(false),[pin,lock]=useState(''),[busy,loading]=useState(false)
 const audio=useRef<HTMLAudioElement>(null)
 const player=useRef<Player|null>(null)
 const [hidden,hide]=useState(localStorage.getItem('private')==='yes')
 const [tags,setTags]=useState<{title?:string,artist?:string,album?:string}>({})
 useEffect(()=>{
  const tags=(e:Event)=>{const {title,artist,album}=(e as CustomEvent).detail;setTags(prev=>prev.title===title&&prev.artist===artist&&prev.album===album?prev:{title,artist,album})}
  window.addEventListener('flow-tags',tags)
  return ()=>window.removeEventListener('flow-tags',tags)
 },[])
 const [raw,setRaw]=useState<{beats:number[],downbeats:number[],duration:number}|null>(null),[override,setMeter]=useState(0)
 const grid=React.useMemo(()=>raw?rhythmGrid(raw,override):null,[raw,override])
 const job=useRef<AbortController|null>(null)
 async function manage(){
   try{
     if(busy)return alert("יש להמתין לסיום הניתוח")
   const count=await cacheCount()
     if(!count)return alert('המטמון ריק')
     if(confirm('מחיקת כל הניתוחים השמורים ('+count+')? בפתיחה הבאה השירים ינותחו מחדש.')){if(nativeQueue)await night('Clear');await clearCache()}
   }catch{alert('לא ניתן לגשת למטמון')}
 }
 const [edits,revise]=useState<Segment[]>([])
 const editKey=(key:string)=>'beat-edits:'+key.split(':').pop()
 function saveEdits(next:Segment[]){
  try{
   if(next.length)localStorage.setItem(editKey(chordKey.current),JSON.stringify(next))
   else localStorage.removeItem(editKey(chordKey.current))
   revise(next);lock('')
  }catch{alert('אין מקום לשמירת השינוי')}
 }
 const rows=React.useMemo(()=>corrected(original,edits) as Segment[],[original,edits])
 const starts=React.useMemo(()=>rows.map(r=>r[0]),[rows])
 const pos=activeIndex(starts,time)
 const index=pos>=0&&time<rows[pos][1]?pos:-1
 useDisplay(!!rows.length)
 const [held,hold]=useState('')
 const earlyKey=useRef('')
 const [preview,draft]=useState<Segment[]>([])
 const [practiceNote,note]=useState('')
 const [training,train]=useState(false)
 const [prefs,setPrefs]=useState(()=>JSON.parse(localStorage.flowPreferences||'null')||defaults)
 const [revision,refreshSong]=useState(0)
 useEffect(()=>{document.documentElement.style.zoom=String((prefs.scale??100)/100)},[prefs.scale])
 const firstDialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  if(!prefs.instrument&&!firstDialog.current?.open)firstDialog.current?.showModal()
  const pause=()=>player.current?.pause()
  window.addEventListener('flow-hide',pause)
  return ()=>window.removeEventListener('flow-hide',pause)
 },[])
 function update(changes:any){
  const next={...prefs,...changes}
  localStorage.flowPreferences=JSON.stringify(next);setPrefs(next)
 }
 const [audioShift,enableAudio]=useState(localStorage.audioShift==='yes')
 const chordKey=useRef('')
 const songId='flow2:'+chordKey.current.split(':').pop()
 const song=React.useMemo(()=>JSON.parse(localStorage.getItem(songId)||'{}'),[songId,revision])
 function save(fields:any){
  try{localStorage.setItem(songId,JSON.stringify({...song,...fields}));refreshSong(v=>v+1);lock('')}
  catch{alert('לא ניתן לשמור את השינויים במכשיר')}
 }
 const analysis=React.useMemo(()=>assess(rows),[rows])
 const detected=React.useMemo(()=>centres(rows,grid,song.source),[rows,grid,song.source])
 const fullKey=detected[0]?.key||analysis.key
 const source=song.source||held||fullKey
 const changes=React.useMemo(()=>[{time:0,key:source},...(grid?.bars.length?(song.changes||detected).filter(c=>c.time>0&&grid.bars.includes(c.time)):[])],[song.changes,grid,detected,source])
 const instrument=prefs.instrument
 const guitar=instrument==='guitar'
 const automatic=preferred(source,prefs,audioShift)
 const shift=training?0:song[instrument]??automatic
 const transpose=(n:number)=>save({[instrument]:n})
 const align=!!song.align&&(!guitar||audioShift)&&!training
 const parts=React.useMemo(()=>sections(changes,source,shift,align),[changes,source,shift,align])
 const local=atTime(parts,time)
 const step=local.shift
 const target=local.target
 const nextPart=parts[parts.indexOf(local)+1]
 const display=(i:number)=>label(rows[i]?.[2]||'N',atTime(parts,rows[i]?.[0]??time).shift,simple)
 const [degrees,setDegrees]=useState(localStorage.degrees==='yes')
 const [collapsed,collapse]=useState(localStorage.collapsed==='yes')
 const current=collapsed?'':display(index)
 useEffect(()=>{localStorage.degrees=degrees?'yes':'no';localStorage.collapsed=collapsed?'yes':'no'},[degrees,collapsed])
 const [failure,report]=useState(''),[storage,warn]=useState('')
 const [limited,markLimited]=useState(false)
 async function load(f?:File,compact=false,retry=false,refresh=false){
  if(!f)return
  if(training&&!window.dispatchEvent(new Event('quiz-exit',{cancelable:true})))return
  draft([]);note('');hold('');earlyKey.current=''
  returnTo.current=''
  let started=false
  job.current?.abort()
  const controller=job.current=new AbortController()
  const {signal}=controller
  report('');loading(true)
  if(!retry&&!refresh){
   setTags({})
   assign(player,audio.current!,f)
   chordKey.current='';revise([])
   setRaw(null);setMeter(0);warn('');markLimited(false)
   select(f);set([]);seek(0);lock('');train(false)
  }
  let stage='',cached=false
  function update(text:string){
   if(job.current===controller){stage=text;msg(text)}
  }
  try{
   update('פותח את השיר…')
   const absent=missing()
   if(absent.length)throw Error('יש לעדכן את הדפדפן או Android System WebView · '+absent.join(', '))
   update('בודק ניתוחים שמורים…')
   const result=await analyze(f,signal,update,rows=>{
    if(!signal.aborted){if(earlyKey.current&&earlyKey.current!=='—'&&player.current&&!player.current.paused)hold(earlyKey.current)
     set(rows);markLimited(compact)}
   },compact,retry?chordKey.current:'',key=>{if(!signal.aborted){
     chordKey.current=key
     try{
      const digest=key.split(':').pop()
      const recent=JSON.parse(localStorage.recentSongs||'[]')
      localStorage.recentSongs=JSON.stringify([digest,...recent.filter((x:string)=>x!==digest)])
     }catch{}
     try{revise(JSON.parse(localStorage.getItem(editKey(key))||'[]'))}catch{revise([])}
   }},
   error=>{if(!signal.aborted)warn(error)},()=>cached=true,refresh,()=>{
    signal.throwIfAborted()
    if(!started){started=true;foregroundAnalysis(true)}
   },prefs.quick&&!retry&&!refresh?early=>{if(!signal.aborted){earlyKey.current=estimate(early,0);draft(early)}}:undefined)
   if(!signal.aborted){if(nativeFiles&&!nativeQueue&&!cached)void notify('item',(hidden?'Chord Flow':f.name)+' · הניתוח הושלם');msg('');setRaw(result);if(compact)markLimited(true)}
  }catch(e){
   if(job.current!==controller)return
   const rhythm=!!chordKey.current
   if(signal.aborted)msg(rhythm?'ניתוח הקצב בוטל':'הניתוח בוטל')
   else{
    msg(rhythm?'ניתוח הקצב נכשל · האקורדים זמינים':'ניתוח האקורדים נכשל')
    report([nativeEngine?'Chord Flow 2.0.0-beta.5 · App':'Chord Flow 2.0.0-beta.5 · Web',navigator.userAgent,
     'RAM estimate (GB): '+((navigator as any).deviceMemory??'unknown'),
     'Duration (s): '+player.current?.duration+' / PCM 22050 Hz',
     'Compact: '+compact,stage,String(e)].join('\n'))
   }
  }finally{
   if(job.current===controller){job.current=null;loading(false);foregroundAnalysis(false)}
  }
 }
 const loadRef=useRef(load)
 loadRef.current=load
 useEffect(()=>{
  const stop=()=>job.current?.abort()
  window.addEventListener('flow-stop',stop)
  return ()=>window.removeEventListener('flow-stop',stop)
 },[])
 const returnTo=useRef('')
 const fromMenu=useRef(false)
 const activeFile=useRef(file)
 activeFile.current=file
 function menu(page:string){window.dispatchEvent(new CustomEvent('flow-menu',{detail:page}))}
 function closeDictionary(){
  show(false)
  if(fromMenu.current)menu('')
  fromMenu.current=false
 }
 useEffect(()=>{
  function previous(e:Event){
   if(e.defaultPrevented||document.querySelector('dialog.drawer[open],dialog.choices[open]'))return
   if(full){e.preventDefault();closeDictionary()}
   else if(returnTo.current){e.preventDefault();menu(returnTo.current);returnTo.current=''}
  }
  window.addEventListener('flow-back',previous)
  return ()=>window.removeEventListener('flow-back',previous)
 },[full])
 useEffect(()=>{
  async function navigate(target:Target){
   show(false);fromMenu.current=false;returnTo.current=''
   if(target.route==='queue'||target.route==='failed'||target.route==='saved'){
    await syncNight()
    menu({queue:'תור ניתוח',failed:'כשלים בתור',saved:'ניתוחים שמורים'}[target.route])
    return
   }
   menu('player')
   const current=activeFile.current as (File&{source?:{path:string}})|undefined
   if(target.path&&current?.source?.path!==target.path){
    try{await loadRef.current(await readSource(target))}
    catch{menu('ניתוחים שמורים');return}
   }
   if(target.route==='song')returnTo.current='ניתוחים שמורים'
   window.scrollTo(0,0)
  }
  void connect(f=>loadRef.current(f),navigate).then(initQueue)
 },[])
 async function pick(){
  if(!nativeFiles)return picker.current?.click()
  try{
   const [source]=await sources('pick')
   if(source)await load(await readSource(source))
  }catch{alert('לא ניתן לקרוא את הקובץ')}
 }
 useEffect(()=>{
  const p=player.current!
  localStorage.setItem('private',hidden?'yes':'no')
  if(p instanceof LocalPlayer){p.privacy(hidden);return}
  if(!file||!navigator.mediaSession||!window.MediaMetadata)return
  const session=navigator.mediaSession
  const metadata=new MediaMetadata({title:hidden?"Chord Flow":file.name.replace(/\.[^.]+$/,''),artwork:[{src:new URL('./icons/512x512.png',location.href).href,sizes:'512x512',type:'image/png'}]})
  const present=()=>{session.metadata=metadata}
  present()
  p.addEventListener('play',present)
  const actions:MediaSessionAction[]=['play','pause','stop','seekto','seekbackward','seekforward']
  for(const action of actions)try{session.setActionHandler(action,d=>{
    if(action==='play')void p.play()
    else if(action==='pause')p.pause()
    else if(action==='stop'){p.pause();p.currentTime=0;session.metadata=null;session.playbackState='none';p.dispatchEvent(new Event('systemseek'))}
    else {p.currentTime=Math.max(0,Math.min(p.duration||0,d.seekTime??p.currentTime+(action==='seekbackward'?-1:1)*(d.seekOffset??5)));p.dispatchEvent(new Event('systemseek'))}
  })}catch{}
  return ()=>{p.removeEventListener('play',present);for(const action of actions)try{session.setActionHandler(action,null)}catch{};session.metadata=null}
 },[file,hidden])

 const [pitchError,pitchWarning]=useState(false)
 useEffect(()=>{
  const p=player.current
  if(!p||!file)return
  let active=true
  function fail(){if(active){enableAudio(false);pitchWarning(true)}}
  p.addEventListener('pitchError',fail)
  if(!(p instanceof LocalPlayer)||audioShift||step!==0||localStorage.pitchWarning)
    void changePitch(p,audioShift?step:0).catch(fail)
  return ()=>{active=false;p.removeEventListener('pitchError',fail)}
 },[file,step,audioShift])
 function sound(on:boolean){
  if(on&&!localStorage.pitchWarning){
   if(!confirm('שינוי גובה הצליל מיועד לתרגול ושומר על מהירות השיר. ייתכנו עיוותים בצליל. להפעיל?'))return
   localStorage.pitchWarning='1'
  }
  localStorage.audioShift=on?'yes':'no';pitchWarning(false);enableAudio(on);return true
 }
 const info=rows.length?<Details left={prefs.left} digest={songId.slice(6)} source={source} parts={parts} guitar={guitar} audioShift={audioShift} changesPanel={<Changes {...{changes,player,grid,save}} manual={!!song.changes}/>} annotations={song} {...{file,tags,rows,raw,grid,shift,simple,sol,override,player,busy}} refresh={()=>load(file,limited,false,true)}/>:null
 const sync=React.useCallback((t:number)=>seek(old=>{
   if(player.current?.paused||activeIndex(starts,t)!==activeIndex(starts,old))return t
   if(grid&&activeIndex(grid.beats,t)!==activeIndex(grid.beats,old))return t
   return old
 }),[starts,grid])
 return <ThemeProvider theme={themes[+light]}><main onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();load(e.dataTransfer.files[0])}}>
 {!instrument&&<dialog ref={firstDialog} onCancel={e=>e.preventDefault()}><Setup first prefs={prefs} update={update}/></dialog>}
 <header><div className="brand"><img src="./flow.svg" width="46" height="46" alt=""/><div><strong dir="ltr">Chord Flow</strong><small>זיהוי אקורדים בשירים</small></div></div><Button variant="outlined" onClick={()=>show(true)}>מילון אקורדים</Button>
 <button role="switch" aria-checked={!light} className="themeSwitch" aria-label={light?'מצב כהה':'מצב בהיר'} onClick={()=>setLight(!light)}>{light?'☾':'☀'}</button>

 <Button className="primary" variant="contained" onClick={pick}>פתיחת שיר</Button><input ref={picker} hidden type="file" accept="audio/*" onChange={e=>{load(e.target.files?.[0]);e.target.value=''}}/><Menu settings={<Setup prefs={prefs} update={update}/>} training={training} start={grid?.bars.length&&!training?()=>{player.current?.pause();train(true)}:null} {...{sol,change,manage,info,hidden,hide,light,degrees,setDegrees}} open={(f:File)=>{void load(f);returnTo.current='ניתוחים שמורים'}} theme={()=>setLight(!light)} dict={()=>{fromMenu.current=true;show(true)}}/></header>
 {!file?<section className="home"><div className="intro"><small dir="ltr">OPEN MUSIC TOOLS</small>
 <h1>האקורדים של השיר שלך</h1>
 <p>פתחו שיר, לחצו על נגינה ועקבו אחרי האקורדים המודגשים</p></div>
 <div className="drop">
 <svg viewBox="0 0 180 56" width="180" aria-hidden="true">{[8,14,24,12,34,48,30,18,36,54,26,16,32,42,20,12,6].map((h,i)=><rect key={i} x={7+i*10} y={28-h/2} width="5" height={h} rx="2.5" fill={i%5===0||i===8?'#26b89c':'currentColor'}/>)}</svg>
 <Button className="primary" variant="contained" onClick={pick}>בחירת קובץ שמע</Button>
 <p>או גררו שיר לכאן</p>
 <small dir="ltr">MP3 · WAV · FLAC · M4A · OGG · Opus</small></div>
 <p className="privacy">השיר נשאר במכשיר שלכם. הניתוח יישמר לפתיחה הבאה.</p><Offline/><footer><a href="https://github.com/openmusictools/chord-flow/releases" target="_blank" rel="noopener noreferrer">הורדות ל־Windows ול־Android</a><a href="https://github.com/openmusictools/chord-flow" target="_blank" rel="noopener noreferrer">GitHub</a></footer></section>:
 <><div className="songTitle"><h2>{file.name}</h2>{info&&<button onClick={()=>window.dispatchEvent(new Event('flow-details'))}>פרטי השיר</button>}</div>{!training&&<PlayBar raw={raw} {...{player,file,seek}}/>}{!!edits.length&&<nav>בוצעו שינויים באקורדים <button onClick={()=>saveEdits([])}>חזור לברירת המחדל</button></nav>}<p role="status" aria-busy={busy}>{status}{busy&&<button onClick={()=>job.current?.abort()}>ביטול ניתוח</button>}</p>
 {!rows.length&&busy&&preview.length>0&&<section className="draft2">
 <strong>ניתוח ראשוני · סולם משוער <bdi>{estimate(preview,0)}</bdi></strong>
 <nav dir="ltr">{Array.from(new Set(preview.map(r=>r[2]))).sort((a,b)=>preview.filter(r=>r[2]===b).length-preview.filter(r=>r[2]===a).length).slice(0,6).map(c=><button key={c} onClick={()=>note(practiceNote===label(c)?'':label(c))}>{label(c)}</button>)}</nav>
 {practiceNote&&(guitar?<Guitar left={prefs.left} key={practiceNote} name={practiceNote}/>:<Lab chord={practiceNote} full={false} light={light} sol={sol}/>)}</section>}
 {failure&&<details><summary>פרטי התקלה</summary><pre dir="ltr">{failure}</pre>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(failure);alert('הדוח הועתק')}catch{prompt('העתקת דוח',failure)}}}>העתקת דוח אבחון</button></details>}
 {storage&&<details><summary>הניתוח זמין · בעיה במטמון המקומי</summary><pre>{storage}</pre></details>}
 {!busy&&!raw&&(failure||rows.length>0)&&<nav>
 <button onClick={()=>load(file,false,!!rows.length)}>{rows.length?'נסה שוב לנתח קצב בלבד':'נסה שוב'}</button>
 <button onClick={()=>load(file,true,!!rows.length)}>ניסיון במקטעים (עשוי להשפיע על הדיוק)</button></nav>}
 {limited&&<small>ניתוח במקטעים · ייתכנו שינויים בזיהוי</small>}
 {training&&grid?.bars.length?<Training digest={songId.slice(6)} parts={parts} {...{rows,player,grid,source,degrees,time,override}} close={()=>train(false)}/>:!!rows.length&&<div className={collapsed?"grid wide":"grid"}><section>
 <nav className="options">{step!==0&&<>סולם יעד <b dir="ltr">{target}</b></>}
 {song.source?'סולם מקור מתוקן':shift?'סולם מקור (משוער)':'סולם משוער'} <b dir="ltr">{local.key}</b>
 {!song.source&&analysis.weak&&<small>רמת ביטחון נמוכה</small>}
 {!song.source&&held&&held!==fullKey&&fullKey!=='—'&&<button onClick={()=>hold('')}>עדכון לסולם מהניתוח המלא · <bdi>{fullKey}</bdi></button>}
 {guitar&&!audioShift&&song[instrument]==null&&!automatic&&preferred(source,prefs,true)!==0&&<small>אין סולם מועדף בטווח הקאפו שנבחר. סולם המקור נשמר.</small>}
 <Keys source={source} rows={rows} shift={shift} change={transpose}/>
 <button onClick={()=>toggle(!simple)}>{simple?'פשוט':'מלא'}</button>
</nav>
 {parts.length>1&&<label className="soundShift"><input type="checkbox" checked={align} onChange={e=>{
  if(e.target.checked&&guitar&&!audioShift&&!sound(true))return
  save({align:e.target.checked})
 }}/> נגינה בסולם אחיד {guitar?'· עם התאמת השמע':''}</label>}
 {align&&!audioShift&&nextPart&&<small>במעבר הבא ב־{nextPart.time.toFixed(1)} שנ׳ כוונן ל־<bdi>{nextPart.shift<0?'+':''}{-nextPart.shift}</bdi></small>}
 <Source source={source} manual={song.source} save={(key:string)=>{
  hold('')
  const next=preferred(key||fullKey,prefs,audioShift)
  save({source:key,[instrument]:next!==shift&&confirm('להתאים מחדש את סולם היעד לפי ההעדפות?')?next:shift})
 }}/>
 {song[instrument]!=null&&<button onClick={()=>save({[instrument]:undefined})}>חזרה להתאמה אוטומטית</button>}
 {step!==0&&!audioShift&&<p>{guitar?'קאפו בסריג '+((12-step)%12):<>כוונן טרנספוזיציה ל־<bdi dir="ltr">{step<0?'+':''}{-step}</bdi></>}</p>}
 {(shift!==0||parts.length>1||audioShift)&&<label className="soundShift"><input type="checkbox" role="switch" checked={audioShift} onChange={e=>sound(e.target.checked)}/> שינוי גובה השמע עם הסולם</label>}
 {pitchError&&<p role="alert">שינוי גובה השמע אינו זמין במכשיר זה.</p>}
 <Tip id="grid">לחצו על משבצת כדי לדלג אליה. לחיצה ארוכה מאפשרת לתקן אקורד. לשינוי סולם לחצו על המספר בין מינוס לפלוס.</Tip>
 <Rhythm parts={parts} target={move(source,shift)} words={prefs.lyrics?song.words||{}:null} write={(k:string,v:string)=>save({words:{...song.words,[k]:v}})} key={chordKey.current} edit={e=>saveEdits([...edits,e])} {...{degrees,grid,time,override,setMeter,rows,index,shift,simple,player}}
 jump={t=>{player.current!.currentTime=t+0.0001;seek(t+0.0001)}}/>
 <p className="accuracy">ייתכנו טעויות בזיהוי האקורדים ובזמני המעבר.</p></section>
 <aside>{!collapsed&&<div className="nowTitle">{pin?'אקורד נעוץ':'האקורד המתנגן'}</div>}<nav>{!collapsed&&<button onClick={()=>lock(pin?'':current)}>{pin?'חזרה למעקב':'נעיצת אקורד'}</button>}
 <button onClick={()=>{lock('');collapse(!collapsed)}}>{collapsed?'הצג אקורד מתנגן':'הסתר אקורד מתנגן'}</button></nav>
 {!collapsed&&(pin||current)!=='—'&&(guitar?<Guitar left={prefs.left} key={pin||current} name={pin||current}/>:<Lab sol={sol} light={light} chord={pin||current} full={false}/>)}{!collapsed&&!pin&&index>=0&&index+1<rows.length&&<div className="nextChord">האקורד הבא <bdi>{display(index+1)}</bdi></div>}</aside></div>}</>}
 {!training&&!!rows.length&&<Transport {...{player,rows,index,seek:sync}}/>}
 <audio hidden ref={audio}/>
 {full&&<dialog open><button onClick={closeDictionary}>סגירה ×</button><Lab left={prefs.left} sol={sol} light={light} chord="" full/></dialog>}
 </main></ThemeProvider>
}

document.body.classList.toggle('light',matchMedia('(prefers-color-scheme: light)').matches)
createRoot(document.getElementById('root')!).render(<App/>)
