import React from 'react'

export function Finish({score,children,variant='orbit'}:{
 score:number,children:React.ReactNode,variant?:'orbit'|'wave'|'spark'
}){
 const count=variant==='wave'?23:28
 return <div className={'finish '+variant}>
  <svg viewBox="-150 -100 300 200" aria-hidden="true">
   <defs><linearGradient id="award" x2="1" y2="1">
    <stop stopColor="#9477ff"/><stop offset="1" stopColor="#11b39a"/>
   </linearGradient></defs>
   {Array.from({length:count},(_,i)=>{
    const x=(i-11)*12,h=12+Math.abs(Math.sin(i*4.4))*55
    const color=['#9174fd','#16b899','#f5ac41','#ed7398'][i%4]
    return variant==='wave'?<rect key={i} x={x-4} y={-h} width="8" height={h*2} rx="4" fill={color} style={{animationDelay:i*.045+'s'}}/>:
     <g key={i} transform={'rotate('+360*i/count+')'}>
      {variant==='orbit'?<circle cx="0" cy="-89" r={i%7?2:4} style={{animationDelay:i*.035+'s'}} fill={color}/>:
      <path d="M0 -6 Q1 -1 6 0 Q1 1 0 6 Q-1 1 -6 0 Q-1 -1 0 -6" fill={color} style={{animationDelay:(i%5)*.09+'s',translate:'0 -'+(75+i%3*10)+'px'}}/>}
     </g>
   })}
   <circle r="66" fill="var(--surface)" stroke="var(--line)" strokeWidth="8"/>
   <circle className="arc" r="66" fill="none" stroke="url(#award)" strokeWidth="8" strokeLinecap="round" pathLength="100" strokeDasharray={score+' 100'} transform="rotate(-90)"/>
  </svg>
  <b dir="ltr">{children}</b>
 </div>
}
