"""Queue integration with simulated Android power/URI bridge and synthetic analysis."""
import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium')
 t=b.new_page(viewport={'width':320,'height':480},color_scheme='light')
 t.add_init_script("""
 window.power=false;window.reads=[];window.alerts=[];window.locks=[]
 window.FlowFiles={postMessage(payload){
  const q=JSON.parse(payload)
  let value=true
  if(q.op==='open')value=[]
  if(q.op==='charging')value=power
  if(q.op==='hot')value=false
  if(q.op==='pick')value=Array.from({length:20},(_,i)=>({path:'content://'+i,name:'שיר '+i+'.wav'}))
  if(q.op==='background')locks.push(q.active)
  if(q.op==='notify')alerts.push(q.kind)
  if(q.op==='read'){
   const n=Number(q.path.split('/').pop())
   reads.push(n)
   const data=new Int32Array([q.id,n===19?1:n])
   FlowFiles.onmessage({data:data.buffer})
  }
  queueMicrotask(()=>FlowFiles.onmessage({data:JSON.stringify({id:q.id,value})}))
 }}
 window.OfflineAudioContext=class {async decodeAudioData(bytes){
  if(!window.repaired&&new Int32Array(bytes)[0]===18)throw Error('corrupt')
  return {duration:2,numberOfChannels:1,getChannelData:()=>new Float32Array(44100)}
 }}
 """)
 def stub(route):
  body="onmessage=({data})=>setTimeout(()=>postMessage({chords:[[0,1,'C'],[1,2,'G']],pcm:data.pcm}),170)"
  if 'rhythm-worker' in route.request.url:
   body="onmessage=()=>postMessage({rhythm:{duration:2,beats:[0,.5,1,1.5],downbeats:[0]}})"
  route.fulfill(content_type='text/javascript',body=body)
 t.route('**/*worker.js',stub)
 t.goto(os.getenv('FLOW_URL','http://127.0.0.1:5173/'))
 t.get_by_role('button',name='תפריט',exact=True).click()
 t.get_by_text('תור ניתוח',exact=True).click()
 t.get_by_text('הוסף',exact=True).click()
 t.get_by_text('הפעלה אוטומטית בחיבור למטען').click()
 t.wait_for_timeout(250)
 assert t.evaluate('reads.length')==0
 action=t.locator('.queueAction')
 expect(action).to_have_text('הפעל ניתוח כעת')
 assert action.evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(89, 69, 205)'
 t.screenshot(path='/tmp/queue-light.png')
 action.click()
 t.wait_for_function('reads.length>0')
 expect(action).to_have_text('השהה')
 t.evaluate("document.body.classList.remove('light')")
 t.screenshot(path='/tmp/queue-dark.png')
 action.click()
 size=t.evaluate('reads.length')
 t.wait_for_timeout(300)
 assert t.evaluate('reads.length')==size
 t.evaluate("power=true;window.dispatchEvent(new Event('flow-power'))")
 t.wait_for_function("reads.length>"+str(size),timeout=3000)
 t.evaluate("power=false;window.dispatchEvent(new Event('flow-power'))")
 expect(action).to_have_text('הפעל ניתוח כעת')
 action.click()
 t.wait_for_function("alerts.includes('queue')",timeout=20000)
 assert t.evaluate("alerts.filter(a=>a==='item').length")==19
 assert t.evaluate('locks.at(-1)===false && document.querySelector("audio").paused')
 t.get_by_text('שירים שהניתוח שלהם נכשל (1)',exact=True).click()
 t.get_by_text('שיר 18.wav',exact=True).wait_for()
 t.locator('table.data input[type=checkbox]').check()
 t.get_by_role('button',name='נסה שוב בחירה').click()
 t.wait_for_function("alerts.filter(a=>a==='queue').length===2")
 t.get_by_text('שירים שהניתוח שלהם נכשל (1)',exact=True).click()
 t.evaluate('window.repaired=true')
 t.get_by_role('button',name='נסה שוב הכול').click()
 t.wait_for_function("alerts.filter(a=>a==='queue').length===3")
 t.get_by_text('שירים שהניתוח שלהם נכשל (0)',exact=True).wait_for()
 assert t.evaluate("JSON.parse(localStorage.getItem('flow-queue-1')).length===0")
 print('Passed: 20 items with duplicate and invalid input, power, foreground, notifications, no playback')
