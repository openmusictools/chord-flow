"""Run both inference paths against the same 30s synthetic recording."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page()
    page.goto(os.getenv('FLOW_URL','http://127.0.0.1:5173/'))
    for worker in ['rhythm-worker','worker']:
        results=page.evaluate("""async name=>{
          const pcm=new Float32Array(30*22050)
          for(let i=0;i<pcm.length;i++){
            const t=i/22050,phase=t%.5
            const notes=t%8<4?[261.63,329.63,392]:[220,261.63,329.63]
            pcm[i]=notes.reduce((x,f)=>x+.16*Math.sin(2*Math.PI*t*f),0)*Math.exp(-3*phase)
               +.35*Math.sin(phase*500)*Math.exp(-35*phase)
          }
          const run=compact=>new Promise((resolve,reject)=>{
            const w=new Worker('./'+name+'.js',{type:'module'})
            w.onerror=e=>reject(e.message)
            w.onmessage=({data})=>{
              if(data.stage)return
              w.terminate()
              if(data.error)reject(data.error)
              else resolve(data.chords??data.rhythm.beats)
            }
            w.postMessage({pcm,compact})
          })
          return [await run(false),await run(true)]
        }""",worker)
        normal,small=results
        assert normal and small
        print(worker,len(normal),len(small),normal==small,flush=True)
        if worker=='worker':
            print('chord labels match', [x[2] for x in normal]==[x[2] for x in small],flush=True)
        else:
            print('beats within 50ms',sum(min(abs(x-y) for y in small)<.05 for x in normal),flush=True)
