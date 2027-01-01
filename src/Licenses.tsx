import React,{useState} from 'react'

const groups={
 'Material UI · Emotion':['licenses/material.txt'],
 'ניתוח אקורדים · LV-Chordia':['lv/LICENSE','lv/THIRD_PARTY_NOTICES.md'],
 'ניתוח קצב · Beat This!':['beat/LICENSE','beat/LICENSE.infer','beat/THIRD_PARTY_NOTICES.md'],
 'עיבוד שמע · libsoxr':['lv/assets/DEPENDENCY.txt','lv/assets/LICENSE.wrapper','lv/LICENSE.soxr','lv/COPYING.LESSER','licenses/wasm-audio-resampler.txt'],
 'הרצת המודלים · ONNX Runtime':['licenses/onnxruntime.txt','licenses/onnxruntime-notices.txt','licenses/ort-rust-MIT.txt','licenses/ort-rust-Apache.txt'],
 'מילון אקורדים · Chord Lab, chords-db, Tonal':['chords-db-LICENSE.txt','lab/LICENSE','lab/js/vendor/TONAL-LICENSE.txt'],
 'ממשק · React ו־Tauri':['licenses/react.txt','licenses/react-dom.txt','licenses/scheduler.txt','licenses/tauri-api-MIT.txt','licenses/tauri-api-Apache.txt'],
 'גופנים · SIL OFL':['Heebo','Nunito','JetBrainsMono','Cormorant'].map(name=>'lab/assets/fonts/OFL-'+name+'.txt')
}

function Source({path}:{path:string}){
 const [text,set]=useState('')
 return <details onToggle={e=>{
  if(e.currentTarget.open&&!text)fetch('./'+path).then(r=>{if(!r.ok)throw Error();return r.text()}).then(set).catch(()=>set('לא זמין'))
 }}><summary dir="ltr">{path.split('/').pop()}</summary><pre dir="ltr">{text}</pre></details>
}
export function Licenses(){
 return <div className="songDetails">
 <h3>רכיבים ומסמכי מקור</h3>
 {Object.entries(groups).map(([label,paths])=><details key={label}><summary>{label}</summary>{paths.map(path=><Source path={path} key={path}/>)}</details>)}
 </div>
}
