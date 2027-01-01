import Button from '@mui/material/Button'
import React,{useState,useEffect} from 'react'

export function Offline(){
 const [status,set]=useState('idle')
 useEffect(()=>{
   if(navigator.serviceWorker?.controller?.scriptURL===new URL('./sw.js',location.href).href)set('ready')
 },[])
 if(!document.querySelector('link[rel=manifest]')||!navigator.serviceWorker)return null
 const bytes=Number(document.querySelector<HTMLMetaElement>('meta[name="offline-bytes"]')?.content)
 async function install(){
   set('loading')
   try{
     const registration=await navigator.serviceWorker.register('./sw.js')
     const worker=registration.installing||registration.waiting||registration.active
     if(!worker)throw Error()
     function update(){
       if(worker?.state==='activated')set('ready')
       if(worker?.state==='installed'&&registration.active)set('waiting')
       if(worker?.state==='redundant')set('error')
     }
     worker.addEventListener('statechange',update)
     update()
   }catch{set('error')}
 }
 return <div className="offline" role="status">
 {status==='ready'?'אפשר להשתמש באפליקציה ללא אינטרנט':status==='waiting'?'העדכון יופעל לאחר סגירת כל חלונות היישום':status==='loading'?'מכין את האפליקציה לשימוש ללא אינטרנט…':
 <Button onClick={install}>{status==='error'?'תקלה בהורדה, אפשר לנסות שוב':'שמירה לשימוש ללא אינטרנט'+(bytes?' ('+(bytes/1e6).toFixed(2)+' MB)':'')}</Button>}
 </div>
}
