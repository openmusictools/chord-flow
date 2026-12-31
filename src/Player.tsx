import IconButton from '@mui/material/IconButton'
import React,{useEffect,useState} from 'react'
import {android,mediaCommand} from './platform'

export type Player=Pick<HTMLAudioElement,'play'|'pause'|'duration'|'currentTime'|'paused'|'ended'|'muted'|'addEventListener'|'removeEventListener'|'dispatchEvent'>
export type PlayerRef=React.RefObject<Player|null>
function SymbolIcon({name}:{name:'play'|'pause'|'speaker'|'muted'}){
 return <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
  {name==='play'?<path d="M6 3.8a1 1 0 0 1 1.5-.86l13 8.2a1 1 0 0 1 0 1.72l-13 8.2A1 1 0 0 1 6 20.2z"/>:
   name==='pause'?<path d="M5 4h5v16H5zM14 4h5v16h-5z"/>:
   <><path d="M2 9h4l6-5v16l-6-5H2z"/>
   <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d={name==='muted'?'M16 9l6 6m0-6-6 6':'M16 9q3 3 0 6M19 6q6 6 0 12'}/></>}
 </svg>
}
let token=0
export class LocalPlayer extends EventTarget {
 duration=0
 paused=true
 ended=false
 private silent=false
 private pos=0
 private stamp=0
 private id=++token
 private command(cmd:string,params:object={}){
  return mediaCommand({token:this.id,cmd,...params}).catch(()=>{this.dispatchEvent(new Event('error'))})
 }
 constructor(file:File){
  super()
  window.addEventListener('flow-player',this.receive)
  document.addEventListener('visibilitychange',this.refresh)
  void this.command('load',{path:(file as any).source.path,name:file.name,hidden:localStorage.getItem('private')==='yes'})
 }
 dispose(){
  window.removeEventListener('flow-player',this.receive)
  document.removeEventListener('visibilitychange',this.refresh)
 }
 refresh=()=>{if(!document.hidden)void this.command('state')}
 receive=(e:Event)=>{
  const s=(e as CustomEvent).detail
  if(s.token!==this.id)return
  const before=this.paused
  this.paused=!s.playing;this.ended=s.ended;this.duration=s.duration/1000
  this.pos=s.position/1000;this.stamp=performance.now()
  if(before!==this.paused)this.dispatchEvent(new Event(this.paused?'pause':'play'))
  if(s.event!=='state')this.dispatchEvent(new Event(s.event))
  this.dispatchEvent(new Event('timeupdate'))
  window.dispatchEvent(new CustomEvent('flow-tags',{detail:s}))
 }
 get currentTime(){return Math.min(this.duration,this.pos+(this.paused?0:(performance.now()-this.stamp)/1000))}
 set currentTime(t:number){this.pos=t;this.stamp=performance.now();void this.command('seek',{ms:Math.round(1000*t)})}
 get muted(){return this.silent}
 set muted(value:boolean){this.silent=value;void this.command('mute',{value})}
 async play(){await this.command('play')}
 pause(){void this.command('pause')}
 loop(a?:number,b?:number){void this.command('loop',{a:a==null?-1:Math.round(a*1000),b:b==null?-1:Math.round(b*1000)})}
 pitch(steps:number){return mediaCommand({cmd:'pitch',token:this.id,steps})}
 privacy(value:boolean){void this.command('privacy',{value})}
}
export function assign(player:PlayerRef,audio:HTMLAudioElement,file:File){
 const prev=player.current
 prev?.pause()
 if(prev instanceof LocalPlayer)prev.dispose()
 if(audio.src){URL.revokeObjectURL(audio.src);audio.removeAttribute('src');audio.load()}
 if(android&&(file as any).source)player.current=new LocalPlayer(file)
 else{audio.src=URL.createObjectURL(file);player.current=audio}
}
const clock=(t:number)=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
export function PlayBar({player,file,seek,raw}:{raw?:any,player:PlayerRef,file:File,seek:(t:number)=>void}){
 const [,refresh]=useState(0)
 const [failed,error]=useState(false)
 useEffect(()=>{
  const p=player.current!
  error(false)
  function update(){error(false);seek(p.currentTime);refresh(n=>n+1)}
  function fail(){error(true)}
  const events=['play','pause','timeupdate','loadedmetadata','seeked']
  events.forEach(e=>p.addEventListener(e,update))
  p.addEventListener('error',fail)
  update()
  return ()=>{events.forEach(e=>p.removeEventListener(e,update));p.removeEventListener('error',fail)}
 },[file,player,seek])
 const p=player.current!
 const duration=Number.isFinite(p.duration)?p.duration:0
 const peaks=React.useMemo(()=>{
  if(!raw?.accents?.length)return null
  const bins=Array(128).fill(0)
  raw.beats.forEach((t:number,i:number)=>{
   const j=Math.min(127,Math.floor(128*t/raw.duration))
   for(let k=0;k<6;k++)bins[j]=Math.max(bins[j],raw.accents[6*i+k]||0)
  })
  const max=Math.max(1,...bins)
  return bins.map((n,i)=><rect key={i} x={i*4} width="2.6" rx="1.3" y={22-20*Math.sqrt(n/max)} height={3+40*Math.sqrt(n/max)}/>)
 },[raw])
 return <><nav className="playbar" dir="ltr">
  <IconButton color="inherit" aria-label={p.paused?'נגינה':'השהיה'} onClick={()=>p.paused?void p.play().catch(()=>error(true)):p.pause()}><SymbolIcon name={p.paused?'play':'pause'}/></IconButton>
  <span>{clock(p.currentTime||0)}</span>
  <div className={peaks?'timeline accents':'timeline'}>
  {peaks&&<svg aria-hidden="true" viewBox="0 0 512 47" preserveAspectRatio="none"><defs><linearGradient id="progress5"><stop offset={(p.currentTime||0)/(duration||1)} stopColor="var(--accent)"/><stop offset={(p.currentTime||0)/(duration||1)} stopColor="var(--wave)"/></linearGradient></defs><g fill="url(#progress5)">{peaks}</g></svg>}
  <input type="range" aria-label="מיקום בשיר" min="0" max={duration} step=".01" value={p.currentTime||0} onChange={e=>{p.currentTime=+e.target.value;p.dispatchEvent(new Event('systemseek'));refresh(n=>n+1)}}/>
  </div><span>{clock(duration)}</span>
  <IconButton color="inherit" aria-label={p.muted?'הפעלת שמע':'השתקה'} onClick={()=>{p.muted=!p.muted;refresh(n=>n+1)}}><SymbolIcon name={p.muted?'muted':'speaker'}/></IconButton>
 </nav>{failed&&<p role="alert">לא הצלחנו לנגן את הקובץ. נסו לפתוח קובץ שמע אחר.</p>}</>
}
