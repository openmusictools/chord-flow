import React,{useEffect,useRef,useState} from 'react'
import Select,{type SelectProps} from '@mui/material/Select'
export {default as Option} from '@mui/material/MenuItem'

// Keep the popover inside the top layer when the field is in a modal dialog.
export function Choice(props:SelectProps){
 const host=useRef<HTMLDivElement>(null)
 const [open,setOpen]=useState(false)
 useEffect(()=>{
  if(!open)return
  function back(e:Event){
   e.preventDefault()
   e.stopImmediatePropagation()
   setOpen(false)
  }
  function escape(e:KeyboardEvent){if(e.key==='Escape')back(e)}
  window.addEventListener('keydown',escape,true)
  window.addEventListener('flow-back',back,true)
  return ()=>{window.removeEventListener('keydown',escape,true);window.removeEventListener('flow-back',back,true)}
 },[open])
 return <Select {...props} size="small" ref={host} open={open}
  onOpen={()=>setOpen(true)} onClose={()=>setOpen(false)}
  sx={{maxWidth:'100%',borderRadius:3,fontSize:15}}
  MenuProps={{container:()=>host.current?.closest('dialog')||document.body,
   transitionDuration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:160,
   slotProps:{paper:{sx:{maxHeight:'min(55vh,380px)',borderRadius:'14px'}},
    list:{sx:{padding:0.75,'& .MuiMenuItem-root':{borderRadius:"9px",minHeight:42,justifyContent:'center'}}}}}}/>
}
