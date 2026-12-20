import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium')
 t=b.new_page()
 t.goto(os.getenv("FLOW_URL","http://127.0.0.1:5173/"))
 for meter in [4,3,0]:
  result=t.evaluate("""meter=>new Promise((ok,fail)=>{
 const w=new Worker('./rhythm-worker.js',{type:'module'})
 const sr=22050, pcm=new Float32Array(sr*16)
 if(meter)for(let k=0;k<32;k++){
 const first=k%meter===0
 for(let i=0;i<9000;i++){
 const x=i/sr, f=first?66:220
 pcm[k*11025+i]=(first?.85:.28)*Math.sin(2*Math.PI*(f+50*Math.exp(-x*40))*x)*Math.exp(-x*22)+.14*Math.sin(2*Math.PI*1200*x)*Math.exp(-x*95)
 }}
 w.onerror=e=>fail(e.message)
 w.onmessage=e=>{if(e.data.rhythm||e.data.error){w.terminate();ok(e.data)}}
 w.postMessage(pcm)
 })""",meter)

  r=result['rhythm']
  if meter:
   times=[t for t in r['beats'] if t<15.94]
   assert len(times)==32 and all(abs(t-i*.5)<.05 for i,t in enumerate(times))
   assert [t for t in r['downbeats'] if t<15.94]==times[::meter]
  else:
   assert r['beats']==[] and r['downbeats']==[]
  print('passed',meter)
