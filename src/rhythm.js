export const rhythmVersion='beat-this-small0-74b5d843-dbn-v1'
export function validRhythm(r){
 if(!r||!Number.isFinite(r.duration)||r.duration<=0)return false
 const ordered=a=>Array.isArray(a)&&a.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=r.duration && (!i||a[i-1]<v))
 if(!ordered(r.beats)||!ordered(r.downbeats))return false
 const grid=new Set(r.beats)
 return r.downbeats.every(t=>grid.has(t))
}
export function rhythmGrid(raw,override=0,first=null){
 // Discard terminal peaks without enough audio for even a partial beat.
 const beats=raw.beats.filter(t=>t<raw.duration-.06)
 const starts=new Set(raw.downbeats)
 const indices=beats.flatMap((t,i)=>starts.has(t)?[i]:[])
 const gap=indices[1]-indices[0]
 const meter=override||([3,4].includes(gap)?gap:0)
 const anchor=first??indices[0]??0
 const bars=meter?beats.filter((_,i)=>(i-anchor)%meter===0):[]
 // Median over four-beat spans reduces sensitivity to 20ms frame rounding.
 const span=Math.min(4,beats.length-1)
 const periods=span>=2?beats.slice(span).map((t,i)=>(t-beats[i])/span).sort((a,b)=>a-b):[]
 const bpm=periods.length?Math.round(60/periods[Math.floor(periods.length/2)]):null
 return {beats,bars,bpm,meter,duration:raw.duration}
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
