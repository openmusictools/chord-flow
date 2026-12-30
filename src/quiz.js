export const validScore=n=>Number.isFinite(n)&&n>=0&&n<=100
export function high(digest){
 try{
  const score=JSON.parse(localStorage.getItem('quiz:'+digest))
  if(validScore(score))return score
 }catch{}
}
export function record(digest,score){
 if(!digest||!validScore(score)||score<=(high(digest)??-1))return
 localStorage.setItem('quiz:'+digest,JSON.stringify(score))
}
export const result=(hits,count)=>count?100*hits/count:null
// Use the winning chord's actual overlap, even when the beat straddles a boundary.
export function owner(rows,a,b,c){
 let lo=0,hi=rows.length
 while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid][1]<=a)lo=mid+1;else hi=mid}
 let best=-1,length=0
 for(let i=lo;i<rows.length&&rows[i][0]<b;i++){
  const [s,e,name]=rows[i],span=Math.min(b,e)-Math.max(s,a)
  if(name===c&&span>length){length=span;best=i}
 }
 return best
}
