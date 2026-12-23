// Synthetic diagnostic, assumes the subdivision positions are known.
// Compare accent hypotheses on 10 bars with fixed, known subdivision timing.
// This does not estimate beat locations or identify the written denominator.
import {logMelSpectrogram} from '../public/beat/mel.js'
const rate=22050
let seed=17
function noise(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32-.5}
for(const pattern of ['3x2','2x3','equal']){
 let outcomes={},cost=0
 for(const dt of [.17,.20,.235,.25,.287,.318])for(const amount of [0,.015,.05,.12]){
  const pcm=new Float32Array(Math.ceil(rate*dt*60))
  const weights=pattern==='3x2'?[1,.2,.78,.2,.78,.2]:pattern==='2x3'?[1,.2,.2,.85,.2,.2]:[.8,.8,.8,.8,.8,.8]
  const jitter=Array.from({length:60},()=>1+.16*noise())
  for(let i=0;i<pcm.length;i++){
   const t=i/rate,slot=Math.floor(t/dt)
   const a=weights[slot%6]*jitter[slot]
   pcm[i]=amount*noise()+a*Math.exp(-32*(t%dt))*(.23*Math.sin(2*Math.PI*220*t)+.32*noise())
  }
  const mel=logMelSpectrogram(pcm)
  const start=performance.now()
  const flux=new Float32Array(mel.length/128)
  for(let t=1;t<flux.length;t++)
   for(let i=t*128;i<(t+1)*128;i++)flux[t]+=Math.max(0,mel[i]-mel[i-128])
  const slots=new Float32Array(6)
  for(let n=6;n<60;n++){
   const k=Math.round(50*n*dt)
   slots[n%6]+=Math.max(...flux.subarray(k-2,k+3))
  }
  const scores=[2,3].map(step=>{
    let best=-Infinity
    for(let phase=0;phase<step;phase++){
     let positive=0,negative=0
     for(let i=0;i<6;i++)if(i%step===phase)positive+=slots[i];else negative+=slots[i]
     const ratio=negative/(step-1)/positive
     best=Math.max(best,1-ratio)
    }
    return best
  })
  const delta=scores[0]-scores[1]
  const guess=Math.abs(delta)<.08?'ambiguous':delta>0?'3x2':'2x3'
  cost+=performance.now()-start
  outcomes[guess]=(outcomes[guess]||0)+1
 }
 console.log(pattern,outcomes,'postprocess ms per example',cost/24)
}
