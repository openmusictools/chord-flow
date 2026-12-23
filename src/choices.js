const widths=[73,13,4,4,3,3]
const keys=['triad','bass','seventh','ninth','eleventh','thirteenth']
// Same six observation factors as the LV decoder, without the sequence
// transition penalty. Normalise before averaging across overlapping frames.
export async function choices(lv,a,b,templates,read){
 const step=lv.frameDurationSeconds
 const first=Math.max(0,Math.floor(a/step)), end=Math.min(lv.frames,Math.ceil(b/step))
 const valid=templates.filter(t=>t.array.every((x,h)=>x+(h===1?1:0)<widths[h]))
 const sums=new Float64Array(valid.length),scores=new Float64Array(valid.length)
 let total=0
 for(let k=first;k<end;k+=32){
  const count=Math.min(32,end-k)
  const heads=lv.native?(await read(k,count)).lv:keys.map((key,h)=>lv.probabilities[key].subarray(k*widths[h],(k+count)*widths[h]))
  if(!heads||widths.some((w,i)=>heads[i]?.length!==w*count))throw Error('frames')
  for(let frame=0;frame<count;frame++){
   const weight=Math.min(b,(k+frame+1)*step)-Math.max(a,(k+frame)*step)
   let norm=0
   for(let i=0;i<valid.length;i++){
    const indices=valid[i].array
    let p=1
    for(let h=0;h<6;h++){
     const j=indices[h]+(h===1?1:0)
     if(j>=0)p*=heads[h][frame*widths[h]+j]
    }
    scores[i]=p;norm+=p
   }
   if(norm>0&&weight>0){
    total+=weight
    for(let i=0;i<sums.length;i++)sums[i]+=weight*scores[i]/norm
   }
  }
 }
 return valid.map(({name},i)=>({name,percent:100*sums[i]/total}))
  .filter(x=>x.percent>2).sort((a,b)=>b.percent-a.percent).slice(0,15)
}

export function corrected(rows,edits){
 if(!edits.length)return rows
 let result=rows
 for(const [start,end,chord] of edits){
  result=result.flatMap(([a,b,c])=>{
   if(start>=b||end<=a)return [[a,b,c]]
   const parts=[]
   if(a<start)parts.push([a,start,c])
   parts.push([Math.max(start,a),Math.min(end,b),chord])
   if(b>end)parts.push([end,b,c])
   return parts
  })
 }
 const merged=[]
 for(const row of result){
  const last=merged.at(-1)
  if(last&&last[1]===row[0]&&last[2]===row[2])last[1]=row[1]
  else merged.push(row)
 }
 return Object.assign(merged,{detail:rows.detail})
}
