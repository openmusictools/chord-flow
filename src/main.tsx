import CircularProgress from '@mui/material/CircularProgress'
import Alert from '@mui/material/Alert'
import {notifyUI,ask,Feedback} from './Feedback'
import Switch from '@mui/material/Switch'
import LinearProgress from '@mui/material/LinearProgress'
import {trackPlayback,previewMeter,mainChords} from './preview.js'
import {assess} from './music'
import {Setup,Source,defaults} from './Setup'
import {preferred,move} from './preference.js'
import {Training} from './Training'
import {Keys,Tip,useDisplay} from './Practice'
import {changePitch} from './pitch'
import {assign,PlayBar,LocalPlayer,type Player} from './Player'
import {corrected} from './choices.js'
import {Menu} from './Menu'
import {foregroundAnalysis,initQueue,syncNight} from './Queue'
import {android,type Target,nativeQueue,night,notify,connect,nativeFiles,sources,readSource} from './platform'
import {notation} from './music'
import {missing} from './check'
import {Offline} from './Offline'
import React,{useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import Rhythm from './RhythmPanel.tsx'
import {rhythmGrid,activeIndex} from './rhythm.js'
import {analyze,nativeEngine} from './analysis'
import {songSettings,cacheCount,clearCache} from './cache.js'
import {label,estimate,type Segment} from './music'
import './style.css'
import Button from '@mui/material/Button'
import {ThemeProvider} from '@mui/material/styles'
import {themes} from './material'
import {Transport} from './Transport'
import {Details} from './Details'

function Lab({chord,full,light,sol,left,guitar}:{guitar?:boolean,left?:boolean,chord:string,full:boolean,light:boolean,sol:boolean}){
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
 w.history.replaceState(null,'','?c='+encodeURIComponent(chord)+'&sol='+(sol?1:0))
 const label=doc.getElementById('chord-name')
 if(label){
   label.dataset.instrument=guitar?'guitar':'keys'
   label.dataset.left=String(!!left)
   doc.dispatchEvent(new Event('flow-instrument'))
 }
 w.dispatchEvent(new PopStateEvent('popstate'))
 }
 useEffect(sync,[chord,light,sol,left,guitar])
 return <iframe ref={frame} title="מילון אקורדים" src={"./lab/index.html?c="+encodeURIComponent(initial.current)+'&sol='+(sol?1:0)+'&full='+(full?1:0)} onLoad={sync}/>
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
     if(busy)return notifyUI("יש להמתין לסיום הניתוח")
   const count=await cacheCount()
     if(!count)return notifyUI('אין ניתוחים שמורים למחיקה')
     if(await ask('מחיקת כל הניתוחים השמורים ('+count+')? בפתיחה הבאה השירים ינותחו מחדש.','מחיקה')){if(nativeQueue)await night('Clear');await clearCache()}
   }catch{notifyUI('לא הצלחנו לגשת לניתוחים השמורים')}
 }
 const [edits,revise]=useState<Segment[]>([])
 const editKey=(key:string)=>'beat-edits:'+key.split(':').pop()
 function saveEdits(next:Segment[]){
  try{
   if(next.length)localStorage.setItem(editKey(chordKey.current),JSON.stringify(next))
   else localStorage.removeItem(editKey(chordKey.current))
   revise(next);lock('')
  }catch{notifyUI('אין מקום לשמירת השינוי')}
 }
 const rows=React.useMemo(()=>corrected(original,edits) as Segment[],[original,edits])
 const starts=React.useMemo(()=>rows.map(r=>r[0]),[rows])
 const pos=activeIndex(starts,time)
 const index=pos>=0&&time<rows[pos][1]?pos:-1
 useDisplay(!!rows.length)
 const [held,hold]=useState('')
 const [draftMeter,setDraftMeter]=useState('')
 const [preview,draft]=useState<Segment[]>([])
 const topChords=React.useMemo(()=>mainChords(preview),[preview])
 const [practiceNote,note]=useState('')
 const [training,train]=useState(false)
 const [prefs,setPrefs]=useState(()=>({...defaults,...JSON.parse(localStorage.flowPreferences||'null')}))
 const [revision,refreshSong]=useState(0)
 useEffect(()=>{document.documentElement.style.zoom=String((prefs.scale??100)/100)},[prefs.scale])
 const dictionary=useRef<HTMLDialogElement>(null)
 useEffect(()=>{if(full)dictionary.current?.showModal()},[full])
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
 const song=React.useMemo(()=>songSettings(JSON.parse(localStorage.getItem(songId)||'{}')),[songId,revision])
 function save(fields:any){
  try{localStorage.setItem(songId,JSON.stringify({...song,...fields}));refreshSong(v=>v+1);lock('')}
  catch{notifyUI('לא ניתן לשמור את השינויים במכשיר')}
 }
 const analysis=React.useMemo(()=>assess(rows),[rows])
 const fullKey=analysis.key
 const source=song.source||held||fullKey
 const instrument=prefs.instrument
 const guitar=instrument==='guitar'
 const automatic=preferred(source,prefs,audioShift)
 const shift=training?0:song[instrument]??automatic
 const transpose=(n:number)=>save({[instrument]:n})
 const target=move(source,shift)
 const display=(i:number)=>label(rows[i]?.[2]||'N',shift,simple)
 const [degrees,setDegrees]=useState(localStorage.degrees==='yes')
 const [collapsed,collapse]=useState(localStorage.collapsed==='yes')
 const current=collapsed?'':display(index)
 useEffect(()=>{localStorage.degrees=degrees?'yes':'no';localStorage.collapsed=collapsed?'yes':'no'},[degrees,collapsed])
 const [failure,report]=useState(''),[storage,warn]=useState('')
 const [limited,markLimited]=useState(false)
 async function load(f?:File,compact=false,retry=false,refresh=false,confirmed=false){
  if(!f)return
  if(training&&!confirmed&&!window.dispatchEvent(new CustomEvent('quiz-exit',{cancelable:true,detail:()=>load(f,compact,retry,refresh,true)})))return
  draft([]);note('');setDraftMeter('')
  if(!retry&&!refresh)hold('')
  let earlyKey='',received=false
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
  const quick=prefs.quick&&!retry&&!refresh
  const playback=quick?trackPlayback(player.current,signal):null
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
    if(!signal.aborted){received=true
     if(playback)hold(playback.retain(earlyKey))
     draft([]);note('')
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
   },quick?(early,rhythm)=>{
    if(signal.aborted||received||!early.length)return
    earlyKey=estimate(early,0)
    draft(early)
    if(rhythm)setDraftMeter(previewMeter(rhythm))
   }:undefined)
   if(!signal.aborted){if(nativeFiles&&!nativeQueue&&!cached)void notify('item',(hidden?'Chord Flow':f.name)+' · הניתוח הושלם');msg('');setRaw(result);if(compact)markLimited(true)}
  }catch(e){
   if(job.current!==controller)return
   const rhythm=!!chordKey.current
   if(signal.aborted)msg(rhythm?'ניתוח הקצב בוטל':'הניתוח בוטל')
   else{
    msg(rhythm?'ניתוח הקצב נכשל · האקורדים זמינים':'ניתוח האקורדים נכשל')
    report([nativeEngine?'Chord Flow 2.1.1-beta.1 · App':'Chord Flow 2.1.1-beta.1 · Web',navigator.userAgent,
     'RAM estimate (GB): '+((navigator as any).deviceMemory??'unknown'),
     'Duration (s): '+player.current?.duration+' / PCM 22050 Hz',
     'Compact: '+compact,stage,String(e)].join('\n'))
   }
  }finally{
   playback?.stop()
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
   if(full){
    e.preventDefault()
    const doc=document.querySelector<HTMLIFrameElement>('iframe[title="מילון אקורדים"]')?.contentDocument
    const modal=doc?.querySelector<HTMLDialogElement>('dialog[open]')
    if(modal){if(modal.dispatchEvent(new Event('cancel',{cancelable:true})))modal.close();return}
    const bass=doc?.querySelector<HTMLElement>('#bass-toggle[aria-expanded="true"]')
    if(bass){bass.click();bass.focus();return}
    closeDictionary()
   }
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
  }catch{notifyUI('לא ניתן לקרוא את הקובץ')}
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
  if(!(p instanceof LocalPlayer)||audioShift||shift!==0||localStorage.pitchWarning)
    void changePitch(p,audioShift?shift:0).catch(fail)
  return ()=>{active=false;p.removeEventListener('pitchError',fail)}
 },[file,shift,audioShift])
 async function sound(on:boolean){
  if(on&&!localStorage.pitchWarning){
   if(!await ask('שינוי גובה הצליל מיועד לתרגול ושומר על מהירות השיר. ייתכנו עיוותים בצליל. להפעיל?','הפעלה'))return
   localStorage.pitchWarning='1'
  }
  localStorage.audioShift=on?'yes':'no';pitchWarning(false);enableAudio(on);return true
 }
 const info=rows.length?<Details left={prefs.left} digest={songId.slice(6)} source={source} guitar={guitar} audioShift={audioShift} annotations={song} {...{file,tags,rows,raw,grid,shift,simple,sol,override,player,busy}} refresh={()=>load(file,limited,false,true)}/>:null
 const sync=React.useCallback((t:number)=>seek(old=>{
   if(player.current?.paused||activeIndex(starts,t)!==activeIndex(starts,old))return t
   if(grid&&activeIndex(grid.beats,t)!==activeIndex(grid.beats,old))return t
   return old
 }),[starts,grid])
 return <ThemeProvider theme={themes[+light]}><main className={android?"android":undefined} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();load(e.dataTransfer.files[0])}}>
 {!instrument&&<dialog className="instrumentIntro" aria-label="בחירת כלי נגינה" ref={firstDialog} onCancel={e=>e.preventDefault()}><Setup first prefs={prefs} update={update}/></dialog>}
 <header><div className="brand"><img src="./flow.svg" width="46" height="46" alt=""/><div><strong dir="ltr">Chord Flow</strong><small>זיהוי אקורדים בשירים</small></div></div><Button variant="outlined" onClick={()=>show(true)}>מילון אקורדים</Button>
 <Switch checked={!light} slotProps={{input:{"aria-label":light?"מצב כהה":"מצב בהיר"}}} onChange={()=>setLight(!light)}/>

 <Button className="primary" variant="contained" onClick={pick}>פתיחת שיר</Button><input ref={picker} hidden type="file" accept="audio/*" onChange={e=>{load(e.target.files?.[0]);e.target.value=''}}/><Menu prefs={prefs} update={update} audioShift={audioShift} sound={sound} collapsed={collapsed} collapse={(v:boolean)=>{lock('');collapse(v)}} training={training} start={grid?.bars.length&&!training?()=>{player.current?.pause();train(true)}:null} {...{sol,change,manage,info,hidden,hide,light,degrees,setDegrees}} open={(f:File)=>{void load(f);returnTo.current='ניתוחים שמורים'}} theme={()=>setLight(!light)} dict={()=>{fromMenu.current=true;show(true)}}/></header>
 {!file?<section className="home"><div className="intro"><small dir="ltr">OPEN MUSIC TOOLS</small>
 <h1>האקורדים של השיר שלך</h1>
 <p>פתחו שיר, לחצו על נגינה ועקבו אחרי האקורדים המודגשים</p></div>
 <div className="drop">
 <svg viewBox="0 0 180 56" width="180" aria-hidden="true">{[8,14,24,12,34,48,30,18,36,54,26,16,32,42,20,12,6].map((h,i)=><rect key={i} x={7+i*10} y={28-h/2} width="5" height={h} rx="2.5" fill={i%5===0||i===8?'#26b89c':'currentColor'}/>)}</svg>
 <Button className="primary" variant="contained" onClick={pick}>בחירת קובץ שמע</Button>
 <p>או גררו שיר לכאן</p>
 <small dir="ltr">MP3 · WAV · FLAC · M4A · OGG · Opus</small></div>
 <p className="privacy">השיר נשאר במכשיר שלכם. הניתוח יישמר לפתיחה הבאה.</p><Offline/><footer><a href="https://github.com/openmusictools/chord-flow/releases" target="_blank" rel="noopener noreferrer">הורדות ל־Windows ול־Android</a><a href="https://github.com/openmusictools/chord-flow" target="_blank" rel="noopener noreferrer">GitHub</a></footer></section>:
 <><div className="songTitle"><h2>{file.name}</h2>{info&&<Button onClick={()=>window.dispatchEvent(new Event('flow-details'))}>פרטי השיר</Button>}</div>{!training&&<PlayBar {...{player,file,seek}}/>}{!!edits.length&&<nav>בוצעו שינויים באקורדים <Button onClick={()=>saveEdits([])}>ביטול כל תיקוני האקורדים</Button></nav>}{failure?<Alert severity="error">{status}</Alert>:<p role="status" aria-busy={busy}>{busy&&<CircularProgress size={18} aria-hidden sx={{verticalAlign:"middle",marginInlineEnd:1}}/>}{status}{busy&&<Button onClick={()=>job.current?.abort()}>ביטול ניתוח</Button>}</p>}{busy&&<LinearProgress aria-label="ניתוח השיר" sx={{borderRadius:3,mb:2}}/>}
 {!rows.length&&busy&&preview.length>0&&<section className="draft2">
 <strong>ניתוח ראשוני · סולם משוער <bdi>{estimate(preview,0)}</bdi></strong>
 {draftMeter&&<small>משקל מהניתוח השמור · <bdi>{draftMeter}</bdi></small>}
 {topChords.length>0&&<strong>אקורדים מרכזיים בשיר</strong>}
 <nav dir="ltr">{topChords.map(c=><Button key={c} onClick={()=>note(practiceNote===label(c)?'':label(c))}>{label(c)}</Button>)}</nav>
 {practiceNote&&(<Lab guitar={guitar} left={prefs.left} chord={practiceNote} full={false} light={light} sol={sol}/>)}</section>}
 {failure&&<details><summary>פרטים לצורך דיווח על התקלה</summary><pre dir="ltr">{failure}</pre>
 <Button onClick={async()=>{try{await navigator.clipboard.writeText(failure);notifyUI('הדוח הועתק','success')}catch{notifyUI('אפשר לסמן את הדוח ולהעתיק אותו ידנית','info')}}}>העתקת פרטי התקלה</Button></details>}
 {storage&&<details><summary>אפשר לנגן עכשיו, אך ייתכן שהניתוח לא נשמר</summary><pre>{storage}</pre></details>}
 {!busy&&!raw&&(failure||rows.length>0)&&<nav>
 <Button onClick={()=>load(file,false,!!rows.length)}>{rows.length?'ניסיון נוסף לזיהוי הקצב':'ניסיון נוסף'}</Button>
 <Button onClick={()=>load(file,true,!!rows.length)}>ניתוח במקטעים (הדיוק עשוי להשתנות)</Button></nav>}
 {limited&&<small>ניתוח במקטעים · ייתכנו שינויים בזיהוי</small>}
 {training&&grid?.bars.length?<Training digest={songId.slice(6)} {...{rows,player,grid,source,degrees,time,override}} close={()=>train(false)}/>:!!rows.length&&<div className={collapsed?"grid wide":"grid"}><section>
 <nav className="options">{shift!==0&&<>סולם יעד <b dir="ltr">{target}</b></>}
 {song.source?'סולם מקור מתוקן':shift?'סולם מקור (משוער)':'סולם משוער'} <b dir="ltr">{source}</b>
 {!song.source&&analysis.weak&&<small>רמת ביטחון נמוכה</small>}
 {!song.source&&held&&held!==fullKey&&fullKey!=='—'&&<Button onClick={()=>hold('')}>מעבר לסולם שזוהה בניתוח המלא · <bdi>{fullKey}</bdi></Button>}
 {guitar&&!audioShift&&song[instrument]==null&&!automatic&&preferred(source,prefs,true)!==0&&<small>אין סולם מועדף בטווח הקאפו שנבחר. סולם המקור נשמר.</small>}
 <Keys source={source} rows={rows} shift={shift} change={transpose}/>
 <Button onClick={()=>toggle(!simple)} aria-pressed={simple}>{simple?'הצגת אקורדים מלאים':'פישוט אקורדים'}</Button>
</nav>
 <Source source={source} manual={song.source} save={async(key:string)=>{
  hold('')
  const next=preferred(key||fullKey,prefs,audioShift)
  save({source:key,[instrument]:next!==shift&&await ask('להתאים מחדש את סולם היעד לפי ההעדפות?','התאמה')?next:shift})
 }}/>
 {song[instrument]!=null&&<Button onClick={()=>save({[instrument]:undefined})}>חזרה להתאמה אוטומטית</Button>}
 {shift!==0&&!audioShift&&<p>{guitar?'קאפו בסריג '+((12-shift)%12):<>כוונו את הטרנספוזיציה בקלידים ל־<bdi dir="ltr">{shift<0?'+':''}{-shift}</bdi></>}</p>}
 {(shift!==0||audioShift)&&<label className="soundShift"><Switch checked={audioShift} onChange={e=>sound(e.target.checked)}/> שינוי גובה השמע עם הסולם</label>}
 {pitchError&&<p role="alert">שינוי גובה השמע אינו זמין במכשיר זה.</p>}
 <Tip id="grid">לחצו על משבצת כדי לעבור אליה. אחרי זיהוי הקצב, לחיצה ארוכה מאפשרת לתקן אקורד. לוכסן לבדו מסמן שממשיכים לנגן את האקורד הקודם.</Tip>
 <Rhythm target={target} words={prefs.lyrics?song.words||{}:null} write={(k:string,v:string)=>save({words:{...song.words,[k]:v}})} key={chordKey.current} edit={e=>saveEdits([...edits,e])} {...{degrees,grid,time,override,setMeter,rows,index,shift,simple,player}}
 jump={t=>{player.current!.currentTime=t+0.0001;seek(t+0.0001)}}/>
 <p className="accuracy">ייתכנו טעויות בזיהוי האקורדים ובזמני המעבר.</p></section>
 <aside>{!collapsed&&<div className="nowTitle">{pin?'אקורד נעוץ':'האקורד המתנגן'}</div>}<nav>{!collapsed&&<Button onClick={()=>lock(pin?'':current)}>{pin?'חזרה למעקב':'נעיצת אקורד'}</Button>}
 <Button onClick={()=>{lock('');collapse(!collapsed)}}>{collapsed?'הצגת האקורד המתנגן':'הסתרת האקורד המתנגן'}</Button></nav>
 {!collapsed&&(pin||current)!=='—'&&(<Lab guitar={guitar} left={prefs.left} sol={sol} light={light} chord={pin||current} full={false}/>)}{!collapsed&&!pin&&index>=0&&index+1<rows.length&&<div className="nextChord">האקורד הבא <bdi>{display(index+1)}</bdi></div>}</aside></div>}</>}
 {!training&&!!rows.length&&<Transport {...{player,rows,index,seek:sync}}/>}
 <audio hidden ref={audio}/>
 {full&&<dialog ref={dictionary} aria-label="מילון אקורדים" onCancel={e=>{e.preventDefault();closeDictionary()}}><Button onClick={closeDictionary}>סגירה ×</Button><Lab left={prefs.left} sol={sol} light={light} chord="" full/></dialog>}
 <Feedback/></main></ThemeProvider>
}

document.body.classList.toggle('light',matchMedia('(prefers-color-scheme: light)').matches)
createRoot(document.getElementById('root')!).render(<App/>)
