import {inferMeter,regroup,meterRuns} from './meter.js'
export const legacyRhythmVersion='beat-this-small0-74b5d843-dbn-v1'
export const rhythmVersion='beat-this-small0-74b5d843-dbn-v2-accents'
export function validRhythm(r){
 if(!r||!Number.isFinite(r.duration)||r.duration<=0)return false
 const ordered=a=>Array.isArray(a)&&a.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=r.duration && (!i||a[i-1]<v))
 if(!ordered(r.beats)||!ordered(r.downbeats))return false
 if(r.accents!==undefined&&(!Array.isArray(r.accents)||r.accents.length!==6*r.beats.length||
   !r.accents.every(x=>Number.isInteger(x)&&x>=0&&x<=0xffffffff)))return false
 const grid=new Set(r.beats)
 return r.downbeats.every(t=>grid.has(t))
}
export function rhythmGrid(raw,override=0,first=null){
 // Discard terminal peaks without enough audio for even a partial beat.
 let beats=raw.beats.filter(t=>t<raw.duration-.06)
 const starts=new Set(raw.downbeats)
 const indices=beats.flatMap((t,i)=>starts.has(t)?[i]:[])
 const runs=override||first!=null?[]:meterRuns(beats,indices,raw.accents)
 const adjusted=!runs.length&&regroup(beats,raw.accents,override)
 if(adjusted)beats=adjusted.beats
 const {meter,phase,numerator,denominator}=runs[0]?{...runs[0],phase:runs[0].start}:adjusted||inferMeter(beats,indices,raw.accents,override)
 const anchor=first??phase
 const times=runs.map(r=>r.time)
 const bars=runs.length?beats.filter((t,i)=>{
  const part=runs[Math.max(0,activeIndex(times,t))]
  return (i-part.start)%part.meter===0
 }):meter?beats.filter((_,i)=>(i-anchor)%meter===0):[]
 // Median over four-beat spans reduces sensitivity to 20ms frame rounding.
 const span=Math.min(4,beats.length-1)
 const periods=span>=2?beats.slice(span).map((t,i)=>(t-beats[i])/span).sort((a,b)=>a-b):[]
 const bpm=periods.length?Math.round(60/periods[Math.floor(periods.length/2)]):null
 return {beats,bars,runs,bpm,meter,numerator,denominator,beatsPerBar:meter,duration:raw.duration}
}
export function activeIndex(times,t){
 let lo=0,hi=times.length
 while(lo<hi){
  const mid=(lo+hi)>>1
  if(times[mid]<=t)lo=mid+1
  else hi=mid
 }
 return lo-1
}

// Interpolate within the local beat interval, even when tempo changes.
export function beatSpan(beats,start,end){
 if(beats.length<2)return null
 function position(t){
  const i=Math.max(0,Math.min(beats.length-2,activeIndex(beats,t)))
  return i+(t-beats[i])/(beats[i+1]-beats[i])
 }
 if(end<=beats[0]||start>=beats.at(-1)+(beats.at(-1)-beats.at(-2)))return null
 return Math.round(position(end)-position(start))
}

// Add all occurrences of the same chord within a beat. Earlier onset wins ties.
export function beatCells(rows,grid){
 if(!grid?.beats.length)return rows.map(([a,b,c])=>({a,b,c}))
 let cursor=0
 return grid.beats.map((a,i)=>{
  const b=grid.beats[i+1]??grid.duration
  while(cursor<rows.length&&rows[cursor][1]<=a)cursor++
  const spans=new Map()
  for(let j=cursor;j<rows.length&&rows[j][0]<b;j++){
   const [s,e,c]=rows[j]
   spans.set(c,(spans.get(c)||0)+Math.min(b,e)-Math.max(a,s))
  }
  let c='N',longest=0
  for(const [name,d] of spans)if(d>longest+1e-8){longest=d;c=name}
  return {a,b,c}
 })
}

const scales=new Map()
for(const minor of [false,true]){
 const intervals=minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11]
 const numbers='I II III IV V VI VII'.split(' ')
 'C C# D D# E F F# G G# A A# B'.split(' ').forEach((note,tonic)=>{
  const flat=[1,3,5,8,10].includes((tonic+(minor?3:0))%12)
  scales.set(note+(minor?'m':''),Array.from({length:12},(_,root)=>{
   const delta=(root-tonic+12)%12
   const i=intervals.indexOf(delta)
   if(i>=0)return numbers[i]
   return numbers[intervals.indexOf((delta+(flat?1:11))%12)]+(flat?'♭':'#')
  }))
 })
}
export function degree(key,root){return scales.get(key)?.[root]??''}

export function meterAt(runs,t){
 let l=0,r=runs.length
 while(l+1<r){const m=(l+r)>>1;if(runs[m].time<=t)l=m;else r=m}
 return runs[l]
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

export function chordRuns(cells,identity=c=>c){
 const runs=[]
 for(const {a,b,c} of cells){
  const last=runs.at(-1)
  if(last&&identity(last[2])===identity(c)&&last[1]===a)last[1]=b
  else runs.push([a,b,c])
 }
 return runs
}

// Reserve a fixed number of slots even when only one beat remains.
export function scoreLines(bars,columns,grid){
 const meter=grid?.meter||1
 const first=bars[0]?.length||0
 const pickup=grid?.bars?.length&&grid.bars[0]>grid.beats[0]&&first<meter?meter-first:0
 const capacity=grid?.bars?.length?Math.max(meter,Math.floor(columns/meter)*meter):columns
 const lines=linesOf(pickup?[[...Array(pickup).fill(-1),...bars[0]],...bars.slice(1)]:bars,capacity)
 for(const line of lines)while(line.length<capacity)line.push(-1)
 return lines
}

export function questionSpan(cell,quiz){
 if(!quiz||cell.b<=cell.a)return null
 const start=Math.max(cell.a,quiz.start),end=Math.min(cell.b,quiz.end)
 if(end<=start)return null
 return {left:100*(start-cell.a)/(cell.b-cell.a),width:100*(end-start)/(cell.b-cell.a)}
}
