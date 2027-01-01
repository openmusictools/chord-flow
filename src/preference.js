export const notes='C C# D D# E F F# G G# A A# B'.split(' ')
export const keys=[...notes,...notes.map(n=>n+'m')]
export const pairs=[9,2,4,11,7,6,0,1,3,5,8,10]
export function move(key,n){
 const i=keys.indexOf(key)
 return i<0?key:notes[(i+n+24)%12]+(i>=12?'m':'')
}
export function preferredPairs(p){
 return p.manual?p.chosen:pairs.slice(0,[0,1,3,6,12][p.level])
}
export function preferred(key,p,audio){
 const i=keys.indexOf(key)
 if(i<0)return 0
 const pool=preferredPairs(p)
 const root=(i+(i<12?9:0))%12
 const offsets=p.instrument==='guitar'&&!audio?Array.from({length:p.capo+1},(_,j)=>-j):[0,-1,1,-2,2,-3,3,-4,4,-5,5,-6]
 return offsets.find(x=>pool.includes((root+x+12)%12))??0
}
