import React,{useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import Alert from '@mui/material/Alert'
import Snackbar from '@mui/material/Snackbar'
import Button from '@mui/material/Button'
import DialogActions from '@mui/material/DialogActions'
import DialogTitle from '@mui/material/DialogTitle'

type Notice={text:string,kind:'success'|'error'|'info'}
type Question={text:string,label:string,resolve:(ok:boolean)=>void}
export function notifyUI(text:string,kind:Notice['kind']='error'){
 window.dispatchEvent(new CustomEvent('flow-notice',{detail:{text,kind}}))
}
export function ask(text:string,label:string){
 return new Promise<boolean>(resolve=>window.dispatchEvent(new CustomEvent('flow-question',{detail:{text,label,resolve}})))
}
export function Feedback(){
 const [notice,tell]=useState<Notice>()
 const [q,set]=useState<Question>()
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  function show(e:CustomEvent<Notice>){tell(e.detail)}
  function question(e:CustomEvent<Question>){set(e.detail)}
  window.addEventListener('flow-notice',show as EventListener)
  window.addEventListener('flow-question',question as EventListener)
  return ()=>{
   window.removeEventListener('flow-notice',show as EventListener)
   window.removeEventListener('flow-question',question as EventListener)
  }
 },[])
 function answer(ok:boolean){dialog.current?.close();set(undefined);q?.resolve(ok)}
 useEffect(()=>{
  if(!q)return
  dialog.current!.showModal()
  function back(e:Event){e.preventDefault();e.stopImmediatePropagation();answer(false)}
  window.addEventListener('flow-back',back,true)
  return ()=>window.removeEventListener('flow-back',back,true)
 },[q])
 const clear=()=>tell(undefined)
 return <>
 <dialog ref={dialog} className="flowQuestion" aria-labelledby="question-title" onCancel={e=>{e.preventDefault();answer(false)}}>
 <DialogTitle id="question-title">{q?.text}</DialogTitle>
 <DialogActions><Button onClick={()=>answer(false)}>ביטול</Button><Button variant="contained" onClick={()=>answer(true)}>{q?.label}</Button></DialogActions>
 </dialog>
 {notice&&createPortal(<Snackbar open key={notice.text} autoHideDuration={notice.kind==='error'?null:3600}
  onClose={(_,reason)=>{if(reason!=='clickaway')clear()}}>
 <Alert closeText="סגירה" severity={notice.kind} role={notice.kind==='error'?'alert':'status'} onClose={clear}>{notice.text}</Alert>
 </Snackbar>,document.querySelector('dialog[open]')||document.body)}
 </>
}
