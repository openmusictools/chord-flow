export type Segment=[number,number,string]
const notes='C C# D D# E F F# G G# A A# B'.split(' ')
const pitch=(root:string)=>notes.indexOf(({Db:'C#',Eb:'D#',Gb:'F#',Ab:'G#',Bb:'A#'} as Record<string,string>)[root]??root)
export function label(raw:string,offset=0,simple=false){
 if(raw==='N') return '—'
 const [base,bass]=raw.split('/')
 const [root,quality='']=base.split(':')
 const i=pitch(root)
 if(i<0)return raw
 const suffix=quality.replace(/^maj$/,'').replace(/^min/,'m').replace('hdim7','m7b5').replace('sus4(b7)','7sus4')
 const step=({'b7':10,'2':2,'3':4,'b3':3,'5':7} as Record<string,number>)[bass]
 const note=(n:number)=>notes[(i+offset+n+24)%12]
 return note(0)+(simple?suffix.match(/^(dim|aug|sus[24]|m(?!aj))/)?.[0]||'':suffix+(step?'/'+note(step):''))
}
export function estimate(rows:Segment[],offset:number){
 const bins=notes.map(()=>0)
 for(const [start,end,c] of rows){
 const [root,q]=c.split(':')
 const i=pitch(root)
 if(i<0)continue
 for(const n of [0,q?.startsWith('min')?3:4,7]) bins[(i+n)%12]+=end-start
 }
 if(!bins.some(Boolean))return '—'
 const profiles=[[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17]]
 return profiles.flatMap((p,m)=>{
 const avg=p.reduce((a,b)=>a+b)/12
 const norm=Math.sqrt(p.reduce((s,x)=>s+(x-avg)**2,0))
 return notes.map((_,i)=>({key:notes[(i+offset+12)%12]+(m?'m':''),score:p.reduce((s,x,j)=>s+(x-avg)*bins[(i+j)%12],0)/norm}))
 }).sort((a,b)=>b.score-a.score)[0].key
}

export function notation(value:string,sol:boolean){
 if(!sol)return value
 const names:Record<string,string>={C:'דו',D:'רה',E:'מי',F:'פה',G:'סול',A:'לה',B:'סי'}
 return value.replace(/(^|\/)([A-G])/g,(_,prefix,n)=>prefix+'\u2067'+names[n]+'\u2069')
}
export function rootIndex(raw:string,shift:number){
 const i=pitch(raw.split(/[:/]/)[0])
 return i<0?-1:(i+shift+24)%12
}
