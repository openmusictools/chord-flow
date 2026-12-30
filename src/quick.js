// Sample independent 186 ms windows. Average groups of 4 samples before decimation.
export function chroma(pcm){
 const frames=[]
 const count=Math.min(64,Math.floor(pcm.length/4096))
 const w=Float64Array.from({length:1024},(_,i)=>.5-.5*Math.cos(i*2*Math.PI/1023))
 const cos=Float64Array.from({length:48},(_,i)=>2*Math.cos(2*Math.PI*110*2**(i/12)/5512.5))
 const x=new Float64Array(1024)
 for(let k=0;k<count;k++){
  let pos=Math.floor((pcm.length-4096)*(k+.5)/count)
  for(let i=0;i<1024;i++,pos+=4)x[i]=(pcm[pos]+pcm[pos+1]+pcm[pos+2]+pcm[pos+3])*w[i]
  const bin=Array(12).fill(0)
  for(let m=0;m<48;m++){
   let a=0,b=0
   const c=cos[m]
   for(let i=0;i<x.length;i++){const z=x[i]+c*a-b;b=a;a=z}
   bin[(9+m)%12]+=Math.sqrt(Math.max(0,a*a+b*b-c*a*b))
  }
  frames.push(bin)
 }
 return frames
}
export function predict(frames){
 const rows=[]
 for(const bin of frames){
  const sum=bin.reduce((a,b)=>a+b,0)
  if(sum<.05)continue
  let best=0,chord=''
  for(let i=0;i<12;i++)for(const third of [3,4]){
   const score=(bin[i]+bin[(i+third)%12]+bin[(i+7)%12])/sum
   if(score>best){best=score;chord='C C# D D# E F F# G G# A A# B'.split(' ')[i]+(third===3?':min':':maj')}
  }
  if(best>.36)rows.push([rows.length,rows.length+1,chord])
 }
 return rows
}
