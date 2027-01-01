// Two overlapping delay taps, sin² windows. Read speed changes pitch while
// the write clock remains locked to the media element.
class PracticePitch extends AudioWorkletProcessor{
 constructor(){
  super()
  this.ratio=1
  this.ring=[new Float32Array(16384),new Float32Array(16384)]
  this.write=0
  this.phase=0
  this.length=Math.min(15000,Math.round(sampleRate*.065))
  this.port.onmessage=({data})=>{this.ratio=data}
 }
 process([input],[output]){
  const size=this.length
  for(let i=0;i<output[0].length;i++){
   const a=this.phase,b=(a+.5)%1
   const weight=.5-.5*Math.cos(2*Math.PI*a)
   const x=this.write-2-a*size,y=this.write-2-b*size
   const ix=Math.floor(x),iy=Math.floor(y)
   for(let ch=0;ch<output.length;ch++){
    const buf=this.ring[ch],v=(input[ch]||input[0])?.[i]||0
    buf[this.write]=v
    const left=buf[ix&16383]*(1-x+ix)+buf[(ix+1)&16383]*(x-ix)
    const right=buf[iy&16383]*(1-y+iy)+buf[(iy+1)&16383]*(y-iy)
    output[ch][i]=this.ratio===1?v:left*weight+right*(1-weight)
   }
   this.phase=(1+a+(1-this.ratio)/size)%1
   this.write=(this.write+1)&16383
  }
  return true
 }
}
registerProcessor('practice-pitch',PracticePitch)
