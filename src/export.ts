import {atTime} from './sections.js'
import {move} from './preference.js'
import {estimate,label,type Segment} from './music.ts'
export function serialize(format:string,file:string,rows:Segment[],shift:number,simple:boolean,rhythm?:unknown,annotations?:unknown,bestScore?:number){
 const parts=(rhythm as any)?.parts
 const source=(annotations as any)?.source
 const displayed=rows.map(([a,b,c])=>[a,b,c==='N'?'N':label(c,parts?.length?atTime(parts,a).shift:shift,simple)])
 if(format==='json')return JSON.stringify({file,rows,shift,simple,key:parts?.[0]?.target??(source?move(source,shift):estimate(rows,shift)),displayed,rhythm,annotations,bestScore},null,2)
 if(format==='csv')return 'start,end,chord\r\n'+displayed.map(([a,b,c])=>[a,b,'"'+String(c).replaceAll('"','""')+'"'].join(',')).join('\r\n')
 return displayed.map(([a,b,c])=>format==='lab'?[a,b,c].join('\t'):Number(a).toFixed(3)+' – '+Number(b).toFixed(3)+'  '+c).join('\n')+'\n'
}
