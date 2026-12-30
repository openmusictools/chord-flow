import React,{useState} from 'react'
import {atTime,linesOf,measures} from './sections.js'
import {beatCells} from './rhythm.js'
import {meterText} from './meter.js'
import {label} from './music'
import {saveText,sendSheet} from './platform'
import {voicing,pitches} from './voicing.js'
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
async function sheet({left,file,grid,rows,parts,annotations,source,simple,guitar,audioShift}:any,opts:any){
 const logo=new Image()
 logo.src='./flow.svg'
 await Promise.all([document.fonts.ready,logo.decode()])
 const canvas=document.createElement('canvas')
 canvas.width=1240;canvas.height=1754
 const ctx=canvas.getContext('2d')!
 const cells=beatCells(rows,grid)
 const bars=measures(grid,cells.length)
 const lines=linesOf(bars,12)
 const names=cells.map(c=>label(c.c,opts.original?0:atTime(parts,c.a).shift,opts.original?false:simple))
 const h=90+Number(opts.gap)*60+(opts.words?44:0)
 const pages:string[]=[]
 const hex=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'))
 const positions=new Map(bars.map(b=>[b[0],b.length]))
 const diagrams=opts.diagrams?[...new Set(names.filter(n=>n!=='—'))]:[]
 const info=[opts.key&&(opts.original?source:parts[0].target),opts.tempo&&grid.bpm&&grid.bpm+' BPM',opts.meter&&meterText(grid),opts.hint&&!opts.original&&!audioShift&&parts[0].shift&&(guitar?'Capo '+(12-parts[0].shift)%12:'Transpose '+(-parts[0].shift))].filter(Boolean).join('    ·    ')
 const per=Math.floor(1460/h)
 const total=Math.ceil(lines.length/per)+Math.ceil(diagrams.length/30)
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
     if(parts.some(p=>p.time===c.a&&p.time>0)||grid.runs?.some(p=>p.time===c.a)){
      const m=grid.runs?.find(p=>p.time===c.a)
      const part=atTime(parts,c.a)
      ctx.fillText([opts.original?part.key:part.target,m&&meterText(m)].filter(Boolean).join(' · '),x+size*w/2,y-5,size*w-8)
     }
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
  if(index>=0)diagrams.slice(index*30,index*30+30).forEach((name,i)=>{
   const x=166+i%5*225,y=230+Math.floor(i/5)*240
   ctx.fillStyle='#19194b';ctx.font='bold 25px sans-serif';ctx.fillText(name,x,y)
   const frets=shapes[name]?.[0]?.[0],tones=voicing(name)
   ctx.font='19px sans-serif'
   if(guitar&&frets){
    const start=Math.max(...frets)<=5?1:Math.min(...frets.filter(n=>n>0))
    ctx.strokeStyle='#32364b'
    for(let j=0;j<5;j++)for(let k=0;k<5;k++)ctx.strokeRect(x-65+26*j,y+50+26*k,26,26)
    ctx.fillText(String(start),left?x+87:x-87,y+69)
    frets.forEach((v,j)=>ctx.fillText(v<0?'×':v===0?'○':'●',x-65+26*(left?5-j:j),y+(v<1?37:70+26*(v-start))))
   }else if(!guitar&&tones.length){
    tones.forEach((v,j)=>ctx.fillText(pitches[v%12],x,y+35+28*j))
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
  }catch{alert('הפעולה נכשלה. אפשר לנסות לשמור את קובץ ה־PDF ולפתוח אותו במכשיר.')}
  finally{working(false)}
 }
 return <details><summary>הדפסה ושמירת PDF</summary><div className="paperOptions">
 {Object.entries({title:'שם השיר',key:'סולם',tempo:'קצב',meter:'משקל',hint:'קאפו או טרנספוזיציה',words:'מילים שהוזנו',diagrams:'אצבועים או תווי האקורד',original:'חזרה לאקורדים המקוריים ללא התאמות סולם ופישוט'}).map(([key,title])=><label key={key}><input type="checkbox" checked={opts[key]} onChange={e=>set({...opts,[key]:e.target.checked})}/> {title}</label>)}
 <label>רווח לכתיבה <select value={opts.gap} onChange={e=>set({...opts,gap:+e.target.value})}><option value="0">צפוף</option><option value="1">שורה</option><option value="2">שתי שורות</option></select></label>
 <nav><button disabled={busy} onClick={()=>run('save')}>שמירת PDF</button><button disabled={busy} onClick={()=>run('print')}>הדפסה</button>
 {(window as any).FlowFiles&&<button disabled={busy} onClick={()=>run('share')}>שמירה ושיתוף</button>}</nav>{busy&&<span>מכין מסמך…</span>}</div></details>
}
