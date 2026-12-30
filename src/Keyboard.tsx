import React from 'react'
import {pitches,voicing} from './voicing.js'
export function Keyboard({name}:{name:string}){
 const tones=voicing(name)
 if(!tones.length)return <p>{name} · אין תרשים להיפוך זה</p>
 const whites=[0,2,4,5,7,9,11,12,14,16,17,19,21,23]
 return <div className="guitar2"><strong dir="ltr">{name}</strong>
 <svg viewBox="0 0 420 144" aria-label={'היפוך '+name} role="img">
 {[...whites,...[1,3,6,8,10,13,15,18,20,22]].map(n=>{
  const white=whites.includes(n),x=whites.filter(k=>k<n).length*30-(white?0:10)
  return <g key={n}><rect x={x} width={white?29:20} height={white?140:85} rx="3" stroke="#505572" fill={n===tones[0]?'#0b7861':tones.includes(n)?'#644add':white?'#fff':'#212334'}/>
  {tones.includes(n)&&<text x={x+(white?14:10)} y={white?125:74} fill="white" fontSize="12">{pitches[n%12]}</text>}</g>
 })}</svg><small>בס בירוק · {pitches[tones[0]]}</small></div>
}
