// Keep full inference by default. On retry only, trim context at internal
// boundaries and reassemble logits before the original global decoder runs.
export async function windows(ort, session, feeds, core=400, margin=80){
 const [name]=Object.keys(feeds)
 const input=feeds[name], rhythm=name==='spect'
 const n=input.dims[rhythm?1:0], width=input.data.length/n
 if(n<=core+margin*2)return session.run(feeds)
 const result={}
 for(let start=0;start<n;start+=core){
  const stop=Math.min(start+core,n)
  const a=Math.max(0,start-margin), b=Math.min(n,stop+margin)
  const dims=rhythm?[1,b-a,width]:[b-a,width]
  const tensor=new ort.Tensor('float32',input.data.subarray(a*width,b*width),dims)
  let outputs
  try{
   outputs=await session.run({[name]:tensor})
   for(const [key,out] of Object.entries(outputs)){
    const stride=out.data.length/(b-a)
    if(!Number.isInteger(stride)||out.dims[rhythm?1:0]!==b-a)throw Error('Invalid window: '+key)
    result[key]??=new ort.Tensor('float32',new Float32Array(n*stride),rhythm?[1,n]:[n,stride])
    result[key].data.set(out.data.subarray((start-a)*stride,(stop-a)*stride),start*stride)
   }
  }finally{
   tensor.dispose()
   for(const t of Object.values(outputs??{}))t.dispose()
  }
 }
 return result
}
export function runtime(ort,compact){
 return {Tensor:ort.Tensor,InferenceSession:{async create(model,options){
  postMessage({stage:'initialize'})
  const s=await ort.InferenceSession.create(model,{...options,enableCpuMemArena:false,enableMemPattern:false})
  return {inputNames:s.inputNames,outputNames:s.outputNames,release:()=>s.release(),
   run:feeds=>{
    postMessage({stage:'inference'})
    return compact?windows(ort,s,feeds):s.run(feeds)
   }}
 }}}
}
