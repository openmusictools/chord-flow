// Six samples per pulse cover both binary and ternary subdivisions. Keep
// spectral flux peaks, not the spectrogram, for later regrouping. See NightAnalysis.kt.
export function accents(spect,beats,pcm){
 const frames=spect.length/128
 const flux=new Float32Array(frames)
 for(let i=128;i<spect.length;i++)flux[Math.floor(i/128)]+=Math.max(0,spect[i]-spect[i-128])
 const out=[]
 for(let i=0;i<beats.length;i++){
  const start=Math.round(beats[i]*50)
  const span=Math.round((beats[i+1]??beats[i]+(beats[i]-(beats[i-1]??beats[i])))*50)-start
  const radius=Math.min(2,Math.max(0,Math.floor((span-1)/12)))
  for(let j=0;j<6;j++){
   const at=start+Math.round(span*j/6)
   let peak=0
   for(let k=Math.max(1,at-radius);k<=Math.min(frames-1,at+radius);k++)peak=Math.max(peak,flux[k])
   // Weight compressed spectral changes by local amplitude. Sampling
   // at a stride keeps the extra pass cheap on older mobile CPUs.
   let energy=0
   const half=Math.min(1102,Math.floor(span*441/12))
   for(let k=Math.max(0,at*441-half);k<Math.min(pcm.length,at*441+half);k+=4)energy+=pcm[k]*pcm[k]
   out.push(Math.round(Math.sqrt(peak*energy)*100))
  }
 }
 return out
}
