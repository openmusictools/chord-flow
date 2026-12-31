import {notifyUI} from './Feedback'
import Button from '@mui/material/Button'
import {LocalPlayer,type PlayerRef} from './Player'
import React,{useEffect,useState,type RefObject} from 'react'
import type {Segment} from './music'

export function Transport({player,rows,index,seek}:{player:PlayerRef,rows:Segment[],index:number,seek:(t:number)=>void}){
 const [a,start]=useState<number>(),[b,end]=useState<number>()
 function jump(t:number){
   const p=player.current!
   p.currentTime=Math.min(p.duration||0,Math.max(0,t))
   seek(p.currentTime)
 }
 useEffect(()=>{
   const p=player.current!
   if(p instanceof LocalPlayer)p.loop(a,b)
   function unloop(){start(undefined);end(undefined)}
   p.addEventListener("unloop",unloop)
   let frame=0
   function tick(){
     if(!(p instanceof LocalPlayer)&&a!=null&&b!=null&&p.currentTime>=b)jump(a)
     seek(p.currentTime)
     if(!p.paused)frame=requestAnimationFrame(tick)
   }
   function play(){cancelAnimationFrame(frame);tick()}
   function key(e:KeyboardEvent){
     if(e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')||
       (e.target as HTMLElement).closest('input,select,textarea,audio,button,summary'))return
     if(e.code==='Space')p.paused?void p.play():p.pause()
     else if(e.key==='ArrowRight')jump(p.currentTime+5)
     else if(e.key==='ArrowLeft')jump(p.currentTime-5)
     else if(e.code==='KeyM')p.muted=!p.muted
     else return
     e.preventDefault()
   }
   if(!p.paused)play()
   function systemSeek(){
     if(a!=null && (p.currentTime<a || (b!=null && p.currentTime>=b))){start(undefined);end(undefined)}
     seek(p.currentTime)
   }
   p.addEventListener('systemseek',systemSeek)
   p.addEventListener('play',play)
   document.addEventListener('keydown',key)
   return ()=>{p.removeEventListener("unloop",unloop);p.removeEventListener('systemseek',systemSeek);cancelAnimationFrame(frame);p.removeEventListener('play',play);document.removeEventListener('keydown',key)}
 },[a,b,seek])
 return <nav dir="ltr" aria-label="ניווט ולולאה">
 <Button disabled={index<=0} onClick={()=>jump(rows[index-1][0])}>הקודם</Button>
 <Button aria-label="חמש שניות אחורה" onClick={()=>jump(player.current!.currentTime-5)}>−5s</Button>
 <Button aria-label="חמש שניות קדימה" onClick={()=>jump(player.current!.currentTime+5)}>+5s</Button>
 <Button disabled={!rows[index+1]} onClick={()=>jump(rows[index+1][0])}>הבא</Button>
 <Button aria-label="A · סימון תחילת הקטע" onClick={()=>{start(player.current!.currentTime);end(undefined)}}>A {a?.toFixed(2)}</Button>
 <Button aria-label="B · סימון סוף הקטע" disabled={a==null} onClick={()=>{
   const t=player.current!.currentTime
   if(a!=null&&t>a+0.1){end(t);jump(a)}
   else notifyUI('המשיכו לנגן מעבר לנקודה A ואז לחצו שוב על B.')
 }}>B {b?.toFixed(2)}</Button>
 {a!=null&&<Button onClick={()=>{start(undefined);end(undefined)}}>ביטול הלולאה</Button>}
 </nav>
}
