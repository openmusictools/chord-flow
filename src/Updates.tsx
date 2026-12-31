import Alert from '@mui/material/Alert'
import React,{useState} from 'react'
import Button from '@mui/material/Button'
import {android,windows,installed} from './platform'
import {stableUpdate,releases} from './releases.js'
import config from '../src-tauri/tauri.conf.json'
const version=config.version.replace('+','.')
export function Updates(){
 const [busy,set]=useState(false),[result,show]=useState<any>(),[failed,error]=useState(false)
 async function check(){
  set(true);error(false);show(null)
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),12000)
  try{
   const response=await fetch('https://api.github.com/repos/openmusictools/chord-flow/releases/latest',{signal:abort.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})
   if(!response.ok)throw Error()
   show(stableUpdate(await response.json(),version,android?'android':windows?installed()?'windows':'portable':'web'))
  }catch{error(true)}finally{clearTimeout(timer);set(false)}
 }
 return <section><p>גרסה מותקנת · <bdi>{version}</bdi></p>
 <p>לחיצה על בדיקה תפנה ל־GitHub לקבלת הגרסה היציבה האחרונה. קבצים ונתוני ניתוח יישארו במכשיר.</p>
 <Button variant="contained" disabled={busy} onClick={check}>{busy?'בודק…':'בדיקת עדכונים'}</Button>
 <div role="status">{failed&&<Alert severity="warning">הבדיקה נכשלה. אפשר לנסות שוב או לפתוח את דף הגרסאות.</Alert>}
 {result&&<><h3>{result.newer?'גרסה חדשה זמינה':'אין גרסה יציבה חדשה יותר'}</h3>
 <strong>מה חדש בגרסה {result.version}</strong><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{result.notes||'אין פירוט לגרסה זו'}</p>
 {result.newer&&<a href={android||windows?result.url:'https://openmusictools.github.io/chord-flow/app/'} target="_blank" rel="noopener noreferrer">{android||windows?result.direct?'הורדת העדכון':'בחירת הורדה':'פתיחת גרסת הרשת'}</a>}</>}</div>
 <p><a target="_blank" rel="noopener noreferrer" href={releases}>כל הגרסאות ב־GitHub</a></p></section>
}
