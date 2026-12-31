import {notifyUI} from './Feedback'
import {Choice,Option} from './Choice'
import Checkbox from '@mui/material/Checkbox'
import Button from '@mui/material/Button'
import React,{useState} from 'react'
import {move} from './preference.js'
import {beatCells,linesOf,measures} from './rhythm.js'
import {meterText} from './meter.js'
import {label} from './music'
import {saveText,sendSheet} from './platform'
import {drawKeyboard,keyboardEngine} from './printPiano.js'
import {guitarShapes} from './voicing.js'
import shapes from './shapes.json'

// All streams are ASCII so PDF byte offsets survive the existing UTF-8 save bridges.
// Canvas shapes bidirectional text locally, without fetching fonts or screen captures.
function documentPDF(images:string[]){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>']
 images.forEach((image,i)=>{
  const n=3+i*3
  const cmd='q 595 0 0 842 0 0 cm /Sheet Do Q'
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents '+(n+1)+' 0 R /Resources << /XObject << /Sheet '+(n+2)+' 0 R >> >> >>',
   '<< /Length '+cmd.length+' >>\nstream\n'+cmd+'\nendstream',
   '<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length '+image.length+' >>\nstream\n'+image+'\nendstream')
 })
 let out='%PDF-1.4\n',table='0000000000 65535 f \n'
 objects.forEach((o,i)=>{
  table+=String(out.length).padStart(10,'0')+' 00000 n \n'
  out+=(i+1)+' 0 obj\n'+o+'\nendobj\n'
 })
 return out+'xref\n0 '+(objects.length+1)+'\n'+table+'trailer\n<< /Root 1 0 R /Size '+(objects.length+1)+' >>\nstartxref\n'+out.length+'\n%%EOF\n'
}
async function sheet({left,file,grid,rows,shift,annotations,source,simple,guitar,audioShift}:any,opts:any){
 const logo=new Image()
 logo.src='./flow.svg'
 await Promise.all([document.fonts.ready,logo.decode()])
 const canvas=document.createElement('canvas')
 canvas.width=1240;canvas.height=1754
 const ctx=canvas.getContext('2d')!
 const cells=beatCells(rows,grid)
 const bars=measures(grid,cells.length)
 const lines=linesOf(bars,12)
 const names=cells.map(c=>label(c.c,opts.original?0:shift,opts.original?false:simple))
 const h=90+Number(opts.gap)*60+(opts.words?44:0)
 const pages:string[]=[]
 const hex=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'))
 const positions=new Map(bars.map(b=>[b[0],b.length]))
 const diagrams=opts.diagrams?[...new Set(names.filter(n=>n!=='—'))]:[]
 const info=[opts.key&&(opts.original?source:move(source,shift)),opts.tempo&&grid.bpm&&grid.bpm+' BPM',opts.meter&&meterText(grid),opts.hint&&!opts.original&&!audioShift&&shift&&(guitar?'Capo '+(12-shift)%12:'Transpose '+(-shift))].filter(Boolean).join('    ·    ')
 const per=Math.floor(1460/h)
 const engine=!guitar&&diagrams.length?await keyboardEngine():null
 const columns=guitar?5:3,capacity=columns*6
 const total=Math.ceil(lines.length/per)+Math.ceil(diagrams.length/capacity)
 for(let page=0;page<total;page++){
  ctx.fillStyle='#fff';ctx.fillRect(0,0,1240,1754)
  ctx.drawImage(logo,60,48,70,70)
  ctx.fillStyle='#4939aa';ctx.font='bold 32px sans-serif';ctx.textAlign='left';ctx.direction='ltr'
  ctx.fillText('Chord Flow',150,94)
  ctx.textAlign='right';ctx.direction='rtl';ctx.fillStyle='#182440'
  if(opts.title)ctx.fillText(file.name,1180,94,760)
  ctx.direction='ltr';ctx.textAlign='left';ctx.font='26px sans-serif'
  ctx.fillText(info,60,161,1050);ctx.fillText((page+1)+' / '+total,60,1700)
  ctx.textAlign='center';ctx.lineWidth=2
  lines.slice(page*per,(page+1)*per).forEach((line,r)=>{
   const y=205+h*r,w=1120/12
   line.forEach((i,j)=>{
    const x=60+j*w,c=cells[i],size=positions.get(i)
    ctx.strokeStyle='#a9afc0';ctx.strokeRect(x,y,w,68)
    if(size){
     ctx.fillStyle='#5340be';ctx.fillRect(x,y,4,68)
     ctx.font='20px sans-serif'
     const meter=grid.runs?.find(p=>p.time===c.a)
     if(meter)ctx.fillText(meterText(meter),x+size*w/2,y-5,size*w-8)
     if(opts.words){
      ctx.direction='rtl';ctx.fillStyle='#15223b';ctx.font='26px sans-serif'
      ctx.fillText(annotations.words?.[Math.round(c.a*1000)]||'',x+size*w/2,y+103,size*w-8)
      ctx.direction='ltr'
     }
    }
    ctx.fillStyle='#14203d';ctx.font='bold 27px sans-serif'
    ctx.fillText(!size&&names[i]===names[i-1]&&names[i]!=='—'?'/':names[i],x+w/2,y+44,w-9)
   })
  })
  const index=page-Math.ceil(lines.length/per)
  if(index>=0&&!guitar){
   ctx.direction='rtl';ctx.font='21px sans-serif'
   ctx.fillText('◎ שורש האקורד     ● צליל נוסף     ▼ בס שונה מהשורש',620,1650)
   ctx.direction='ltr'
  }
  if(index>=0)diagrams.slice(index*capacity,(index+1)*capacity).forEach((name,i)=>{
   const x=guitar?166+i%5*225:250+i%3*370,y=230+Math.floor(i/columns)*240
   ctx.fillStyle='#19194b';ctx.font='bold 25px sans-serif';ctx.fillText(name,x,y)
   if(!guitar){
    const parsed=engine.parse(name)
    if(parsed.ok)drawKeyboard(ctx,parsed.chord,x,y+22)
    else ctx.fillText('אין אצבוע',x,y+70)
    return
   }
   const frets=guitarShapes(name,shapes)[0]?.[0]
   ctx.font='19px sans-serif'
   if(frets){
    const start=Math.max(...frets)<=5?1:Math.min(...frets.filter(n=>n>0))
    ctx.strokeStyle='#32364b'
    for(let j=0;j<5;j++)for(let k=0;k<5;k++)ctx.strokeRect(x-65+26*j,y+50+26*k,26,26)
    ctx.fillText(String(start),left?x+87:x-87,y+69)
    frets.forEach((v,j)=>ctx.fillText(v<0?'×':v===0?'○':'●',x-65+26*(left?5-j:j),y+(v<1?37:70+26*(v-start))))
   }else ctx.fillText('אין אצבוע',x,y+70)
  })
  const raw=atob(canvas.toDataURL('image/jpeg',.9).split(',')[1])
  let stream=''
  for(let j=0;j<raw.length;j++)stream+=hex[raw.charCodeAt(j)]
  pages.push(stream+'>')
  await new Promise(r=>setTimeout(r,0))
 }
 return documentPDF(pages)
}
export function Sheet(props:any){
 const [opts,set]=useState({title:true,key:true,tempo:true,meter:true,hint:true,words:true,original:false,diagrams:false,gap:1})
 const [busy,working]=useState(false)
 async function run(mode:string){
  working(true)
  try{
   const text=await sheet(props,opts)
   const name=props.file.name+'.pdf'
   if(mode==='save')await saveText(name,text)
   else await sendSheet(name,text,mode)
  }catch{notifyUI('הפעולה נכשלה. אפשר לנסות לשמור את קובץ ה־PDF ולפתוח אותו במכשיר.')}
  finally{working(false)}
 }
 return <details><summary>הדפסה ושמירת PDF</summary><div className="paperOptions">
 {Object.entries({title:'שם השיר',key:'סולם',tempo:'קצב',meter:'משקל',hint:'קאפו או טרנספוזיציה',words:'מילים שהוזנו',diagrams:props.guitar?'אצבועים לגיטרה':'אצבועים לפסנתר',original:'הדפסה בסולם המקורי עם אקורדים מלאים'}).map(([key,title])=><label key={key}><Checkbox checked={opts[key]} onChange={e=>set({...opts,[key]:e.target.checked})}/> {title}</label>)}
 <label>רווח בין השורות <Choice inputProps={{'aria-label':'רווח בין השורות'}} value={opts.gap} onChange={e=>set({...opts,gap:+e.target.value})}><Option value="0">צפוף</Option><Option value="1">שורה</Option><Option value="2">שתי שורות</Option></Choice></label>
 <nav><Button disabled={busy} onClick={()=>run('save')}>שמירת PDF</Button><Button disabled={busy} onClick={()=>run('print')}>הדפסה</Button>
 {(window as any).FlowFiles&&<Button disabled={busy} onClick={()=>run('share')}>שמירה ושיתוף</Button>}</nav>{busy&&<span>מכין מסמך…</span>}</div></details>
}
