import {assess,label} from './music.ts'
import {keys,move} from './preference.js'

// Analyse sustained tonal centres over overlapping four-bar windows.
export function centres(rows,grid,manualSource){
 if(!grid?.bars.length||!rows.length)return []
 const bars=[0,...grid.bars.slice(1),grid.duration]
 const changes=[]
 let left=0,prior='',candidate='',first=0,streak=0
 for(let bar=0;bar+4<bars.length;bar++){
  const a=bars[bar],b=bars[bar+4]
  while(left<rows.length&&rows[left][1]<=a)left++
  const local=[]
  for(let j=left;j<rows.length&&rows[j][0]<b;j++){
   const [s,e,c]=rows[j]
   if(c!=='N')local.push([Math.max(a,s),Math.min(b,e),c])
  }
  const {key,margin}=assess(local)
  if(!bar){prior=key;changes.push({time:0,key:manualSource||prior});continue}
  if(key===prior||key==='—'||margin<.045){streak=0;continue}
  if(!streak||candidate!==key){candidate=key;first=bar;streak=0}
  if(++streak!==2)continue

  const start=Math.max(1,first-1)
  let j=left
  while(j>0&&rows[j-1][0]>=bars[start])j--
  let at=bars[first+1],confirmed=false
  for(;j<rows.length&&rows[j][0]<bars[first+4];j++){
   const [s,,c]=rows[j]
   if(s>=bars[start]&&label(c,0,true)===key){at=s;confirmed=true;break}
  }
  const time=bars.slice(start,first+4).reduce((x,y)=>Math.abs(y-at)<Math.abs(x-at)?y:x)
  if(time<=changes.at(-1).time)continue
  const previous=changes.at(-1)
  const suspect=!confirmed||margin<.1||time-previous.time<3||time<(bars[bars.indexOf(previous.time)+2]??Infinity)
  changes.push({time,key,suspect})
  prior=key;streak=0
 }
 return changes.filter(x=>keys.includes(x.key))
}
export const wrap=n=>((n+30)%12)-6
export function sections(changes,source,shift,align){
 let prev=source,amount=shift
 return [{time:0,key:source},...changes.filter(c=>c.time>0&&!c.suspect&&keys.includes(c.key))].map(({time,key})=>{
  if(align&&key.endsWith('m')===prev.endsWith('m'))amount=wrap(amount+keys.indexOf(prev)-keys.indexOf(key))
  prev=key
  return {time,key,shift:amount,target:move(key,amount)}
 })
}
export function atTime(parts,t){
 let l=0,r=parts.length
 while(l+1<r){const m=(l+r)>>1;if(parts[m].time<=t)l=m;else r=m}
 return parts[l]
}
export function measures(grid,count){
 if(!grid?.bars.length)return Array.from({length:count},(_,i)=>[i])
 const starts=new Set(grid.bars),out=[]
 for(let i=0;i<count;i++){
  if(!i||starts.has(grid.beats[i]))out.push([])
  out.at(-1).push(i)
 }
 return out
}
export function linesOf(bars,max){
 const lines=[]
 for(const bar of bars){
  const prev=lines.at(-1)
  if(!prev||prev.length+bar.length>max)lines.push([...bar])
  else prev.push(...bar)
 }
 return lines
}
