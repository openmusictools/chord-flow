// A pulse is a detected beat. Compound signatures use dotted-quarter pulses.
// The observed grouping suggests notation, but notation is not identifiable
// from audio alone. Never supply a denominator from bar length alone.
const lengths=[2,3,4,5,7]
const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)]

function accentPeriod(a,n,grouped=false){
 let best=null
 for(const size of lengths){
  for(let phase=0;phase<size;phase++){
   const contrasts=[]
   for(let i=phase;i+size<=n;i+=size){
    const first=a[6*i]
    if(i===0&&first===0)continue
    let rest=0
    for(let j=1;j<size;j++)rest+=a[6*(i+j)]
    contrasts.push((first-rest/(size-1))/Math.max(1,first,rest/(size-1)))
   }
   if(contrasts.length<3||contrasts.filter(v=>v>(grouped ? .04 : .09)).length<.75*contrasts.length)continue
   const score=median(contrasts)
   if(score>(grouped ? .08 : .11)&&(!best||score>best.score+.025))best={size,phase,score}
  }
 }
 return best
}

function subdivision(a,beats,size){
 let binary=0,ternary=0,eligible=0
 for(let i=0;i<beats.length-1;i++){
  // At fast tempi the binary and ternary windows become indistinguishable.
  if(beats[i+1]-beats[i]<.30)continue
  eligible++
  const [on,left,third,half,twoThirds,right]=a.slice(i*6,i*6+6)
  const strong=Math.max(on,third,half,twoThirds)
  if(strong<2||on<strong*.08)continue
  const noise=Math.max(left,right)
  if(half>.08*strong&&half>Math.max(noise,third,twoThirds)+.07*strong)binary++
  if(Math.min(third,twoThirds)>.08*strong&&Math.min(third,twoThirds)>Math.max(noise,half)+.07*strong)ternary++
 }
 if(eligible<Math.max(5,3*size-1)||eligible<(beats.length-1)*.75)return 0
 if(binary>=eligible*.68)return 2
 if(ternary>=eligible*.68&&size<=4)return 3
 return 0
}

export function inferMeter(beats,indices,accents,override=0){
 const gaps=indices.slice(1).map((v,i)=>v-indices[i])
 const voted=lengths.find(m=>gaps.length>=2&&gaps.filter(x=>x===m).length>=gaps.length*.7)
 const pattern=accents?accentPeriod(accents,beats.length):null
 const manualCompound=[6,9,12].includes(override)
 const size=override?(manualCompound?override/3:override):(pattern?.size||voted||0)
 if(!size)return {meter:0,phase:0,numerator:0,denominator:0}
 let phase=indices[0]??0
 if(pattern?.size===size)phase=pattern.phase
 else if(!override){
  const votes=Array(size).fill(0)
  for(const i of indices)votes[i%size]++
  phase=votes.indexOf(Math.max(...votes))
 }
 const split=override?(manualCompound?3:2):accents?subdivision(accents,beats,size):0
 const denominator=!override&&!pattern?0:split===3?8:split===2?4:0
 return {meter:size,phase,numerator:denominator?size*(split===3?3:1):0,denominator}
}

export function meterText(grid){
 if(!grid.meter)return 'משקל לא ידוע'
 return grid.denominator?grid.numerator+'/'+grid.denominator:grid.meter+' פעימות בתיבה'
}

// Test the offbeat and a 3-eighth pulse when the network locked on to
// alternate eighth notes. Every chosen pulse must dominate both neighbours
// consistently. Keep original times untouched for inspection and export.
export function regroup(beats,accents,override){
 if(!accents||beats.length<10)return null
 const slots=[]
 for(let i=0;i<beats.length-1;i++){
  slots.push(beats[i],(beats[i]+beats[i+1])/2)
 }
 slots.push(beats.at(-1))
 const levels=slots.map((_,i)=>accents[i*3])
 let best
 for(const stride of [2,3]){
  for(let phase=0;phase<stride;phase++){
   let hits=0,total=0
   const times=[],strengths=[]
   for(let i=phase;i<slots.length;i+=stride){
    times.push(slots[i])
    strengths.push(levels[i],0,0,0,0,0)
    if(i+stride>slots.length)continue
    const rest=levels.slice(i+1,i+stride)
    total++
    if(levels[i]>2&&Math.max(...rest)<levels[i]*.72&&Math.min(...rest)>levels[i]*.075)hits++
   }
   const ratio=hits/total
   if(total>=6&&ratio>=.8&&(!best||ratio>best.ratio))best={ratio,stride,times,strengths}
  }
 }
 if(!best)return null
 const {stride,times,strengths}=best
 const pattern=accentPeriod(strengths,times.length,true)
 const ternary=stride===3
 if(!pattern||ternary&&pattern.size>4)return null
 if(!ternary&&times[0]===beats[0])return null
 if(override&&[6,9,12].includes(override)!==ternary)return null
 const size=override?(ternary?override/3:override):pattern.size
 return {beats:times,meter:size,phase:pattern.phase,numerator:ternary?size*3:size,denominator:ternary?8:4}
}

// Only accept consecutive runs of three or more equally spaced downbeats.
export function meterRuns(beats,indices,accents){
 const runs=[]
 for(let j=0;j+1<indices.length;j++){
  const size=indices[j+1]-indices[j]
  if(runs.at(-1)?.size===size)runs.at(-1).count++
  else runs.push({start:indices[j],size,count:1})
 }
 // Repair an isolated missed downbeat only with matching evidence on both sides.
 for(let i=1;i+1<runs.length;i++){
  const a=runs[i-1],b=runs[i],c=runs[i+1]
  if(a.size===c.size&&a.count>=2&&c.count>=2&&b.count===1&&b.size===2*a.size){
   a.count+=2+c.count
   runs.splice(i,2);i--
  }
 }
 const stable=runs.filter(r=>lengths.includes(r.size)&&r.count>=3)
 if(new Set(stable.map(r=>r.size)).size<2)return []
 return stable.map(({start,size},i)=>{
  const stop=stable[i+1]?.start??beats.length
  const split=accents?subdivision(accents.slice(start*6,stop*6),beats.slice(start,stop),size):0
  return {start,time:beats[start],meter:size,numerator:split===3?3*size:split===2?size:0,denominator:split===3?8:split===2?4:0}
 })
}
