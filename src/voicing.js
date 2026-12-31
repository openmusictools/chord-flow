const offsets={'':[0,4,7],m:[0,3,7],dim:[0,3,6],aug:[0,4,8],sus2:[0,2,7],sus4:[0,5,7],'5':[0,7],'6':[0,4,7,9],m6:[0,3,7,9],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],m7b5:[0,3,6,10],dim7:[0,3,6,9],'7sus4':[0,5,7,10],m9:[0,3,7,10,14],maj9:[0,4,7,11,14],'9':[0,4,7,10,14],add9:[0,4,7,14],madd9:[0,3,7,14]}
export const pitches='C C# D D# E F F# G G# A A# B'.split(' ')
export function canonicalName(name){
 const pc=(_,prefix,letter,acc='')=>{
  const shift=acc.startsWith('b')?-acc.length:acc.length
  return prefix+pitches[(pitches.indexOf(letter)+shift+12)%12]
 }
 return name.replace(/♯/g,'#').replace(/♭/g,'b')
  .replace(/(^)([A-G])(##|bb|#|b)?/,pc).replace(/(\/)([A-G])(##|bb|#|b)?$/,pc)
}
export function voicing(name){
 name=canonicalName(name)
 const m=/^([A-G]#?)([^/]*)(?:\/([A-G]#?))?$/.exec(name)
 if(!m||!Object.prototype.hasOwnProperty.call(offsets,m[2]))return []
 const bass=pitches.indexOf(m[3]||m[1])
 const tones=offsets[m[2]].map(n=>(n+pitches.indexOf(m[1]))%12)
 return [...new Set([bass,...tones])].map(n=>n<bass?n+12:n).sort((a,b)=>a-b)
}
export function fingering(name,tones){
 const pcs=tones?.length ? [...new Set(tones)] : voicing(name).map(n=>n%12)
 if(!pcs.length)return null
 const tuning=[40,45,50,55,59,64]
 let best=null,cost=Infinity
 for(let start=1;start<=10;start++){
  function search(f,used,low,pressed){
   if(pressed>4||pcs.length-used.size>6-f.length)return
   if(f.length===6){
    if(used.size!==pcs.length||low%12!==pcs[0])return
    const score=start+pressed*2+f.filter(n=>n<0).length
    if(score<cost){
     cost=score
     const order=f.map((v,i)=>({v,i})).filter(x=>x.v>0).sort((a,b)=>a.v-b.v)
     best=[f,f.map((_,i)=>order.findIndex(x=>x.i===i)+1)]
    }
    return
   }
   if(!used.size||f.at(-1)===-1||used.size===pcs.length)search([...f,-1],used,low,pressed)
   for(const n of [0,start,start+1,start+2,start+3]){
    const note=tuning[f.length]+n
    if(pcs.includes(note%12))search([...f,n],new Set([...used,note%12]),Math.min(low,note),pressed+(n>0?1:0))
   }
  }
  search([],new Set(),Infinity,0)
 }
 return best
}

// Tonal and the guitar catalogue use different names for the same qualities.
export function guitarShapes(name, catalogue){
 const key=canonicalName(name).replace(/^([A-G]#?)(6add9|7#5|Madd9)(?=\/|$)/,
  (_,root,type)=>root+({'6add9':'69','7#5':'aug7','Madd9':'add9'})[type])
 const variants=/^[A-G]#?sus4?$/.test(key)?[key.replace(/sus4?$/, 'sus4'),key.replace(/sus4?$/, 'sus')]:[key]
 const entries=variants.flatMap(k=>catalogue[k]||[])
 // Equal frets with different fingers are valid alternatives.
 return [...new Map(entries.map(entry=>[JSON.stringify(entry),entry])).values()]
}
