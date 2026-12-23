import {LocalPlayer,type Player} from './Player'
let context:AudioContext|undefined
let worklet:Promise<AudioWorkletNode>|undefined
let last=0
export async function changePitch(player:Player,steps:number){
 if(player instanceof LocalPlayer)return player.pitch(steps)
 last=steps
 if(!worklet&&!steps)return
 const audio=player as HTMLAudioElement
 if(!context)context=new AudioContext()
 const ctx=context
 if(ctx.state==='suspended')void ctx.resume()
 if(!worklet){
  worklet=ctx.audioWorklet.addModule('./pitch.js').then(()=>{
   const node=new AudioWorkletNode(ctx,'practice-pitch',{outputChannelCount:[2]})
   node.connect(ctx.destination)
   const source=ctx.createMediaElementSource(audio)
   source.connect(node)
   node.onprocessorerror=()=>{source.disconnect();source.connect(ctx.destination)}
   audio.addEventListener('play',()=>void ctx.resume())
   return node
  })
 }
 const node=await worklet
 node.port.postMessage(2**(last/12))
}
