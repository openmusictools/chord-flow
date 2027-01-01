// Load the same offline theory engine as the dictionary, only for keyboard PDFs.
let ready
function script(path){
 return new Promise((resolve,reject)=>{
  const el=document.createElement('script')
  el.src='./lab/js/'+path
  el.onload=()=>{el.remove();resolve()}
  el.onerror=()=>{el.remove();reject(new Error(path))}
  document.head.append(el)
 })
}
export function keyboardEngine(){
 return ready??=(async()=>{
  if(!window.Tonal)await script('vendor/tonal.min.js')
  if(!window.ChordEngine)await script('engine.js')
  return window.ChordEngine
 })().catch(e=>{ready=undefined;throw e})
}

const black=n=>[1,3,6,8,10].includes(n%12)
export function keyboardLayout(chord){
 const notes=new Map(chord.keys.map(key=>[key.midi,key]))
 const white=[],dark=[]
 const low=chord.keyLow,high=chord.keyHigh
 for(let n=low-Number(black(low-1));n<=high+Number(black(high+1));n++){
  const sharp=black(n)
  const key={midi:n,note:notes.get(n),center:white.length+(sharp?0:.5)}
  ;(sharp?dark:white).push(key)
 }
 return {white,dark}
}

export function drawKeyboard(ctx,chord,x,y){
 const {white,dark}=keyboardLayout(chord)
 const unit=Math.min(48,340/white.length)
 const start=x-white.length*unit/2
 ctx.save()
 ctx.lineWidth=1.6
 function draw(key,sharp){
  const mid=start+key.center*unit,w=unit*(sharp ? .64 : 1),height=sharp?85:144
  const note=key.note
  ctx.fillStyle=note?(note.isBass?'#00796b':sharp?'#6049d8':'#8be3c6'):sharp?'#202439':'#fff'
  ctx.strokeStyle='#202439'
  const left=Math.max(start,mid-w/2)
  const right=Math.min(start+white.length*unit,mid+w/2)
  ctx.fillRect(left,y,right-left,height)
  ctx.strokeRect(left,y,right-left,height)
  if(!note)return
  // The pitch label and symbols also work on monochrome printers.
  ctx.fillStyle=sharp||note.isBass?'#fff':'#14203d'
  ctx.font='bold 17px sans-serif'
  ctx.fillText(note.note,mid,y+height-9,w-2)
  ctx.font='bold 15px sans-serif'
  ctx.fillText(note.isBass?'▼':note.isRoot?'◎':'●',mid,y+height-32,w-2)
 }
 white.forEach(key=>draw(key,false))
 dark.forEach(key=>draw(key,true))
 ctx.restore()
}
