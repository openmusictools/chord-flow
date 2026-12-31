import {rhythmGrid,validRhythm} from './rhythm.js'
import {meterText} from './meter.js'

// One tracker per direct open, shared by HTML audio and Android's LocalPlayer.
export function trackPlayback(player,signal){
 let started=!!player&&!player.paused
 function mark(){started=true}
 function stop(){
  player?.removeEventListener('play',mark)
  signal.removeEventListener('abort',stop)
 }
 player?.addEventListener('play',mark)
 signal.addEventListener('abort',stop)
 return {stop,retain:key=>!signal.aborted&&started&&key&&key!=='—'?key:''}
}

export function previewMeter(raw){
 if(!raw||!validRhythm(raw))return ''
 const grid=rhythmGrid(raw)
 if(!grid.meter||!grid.bars.length)return ''
 return grid.runs?.length>1?'משקל משתנה':meterText(grid)
}

export function mainChords(rows){
 const totals=new Map()
 for(const [start,end,name] of rows){
  if(name!=='N'&&end>start)totals.set(name,(totals.get(name)||0)+end-start)
 }
 return [...totals].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([name])=>name)
}
