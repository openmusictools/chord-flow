"""Browser-side contract test of native service events. Serve dist, not web-dist."""
from playwright.sync_api import sync_playwright,expect
import os
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
 t=browser.new_page(viewport={'width':320,'height':480})
 t.set_default_timeout(6000)
 t.on('pageerror',lambda e:print('Error',e,flush=True))
 t.add_init_script("""
 window.workers=0;window.Worker=class{constructor(){workers++;throw Error('Unexpected browser inference')}}
 window.calls=[];window.single=false;window.statusData={jobs:[],singleJobs:[],current:'',progress:''}
 window.files=['alpha.wav','beta.wav','gamma.wav'].map((name,i)=>({name,path:'content://'+i,hash:String(i+1).repeat(64)}))
 window.result={chords:[[0,1,'C:maj'],[1,2,'A:min']],duration:2,frames:86,tuning:0}
 window.finish=()=>{
  Object.assign(result,{beats:[0,.5,1,1.5],downbeats:[0],beatFrames:101,rhythmVersion:2,accents:Array(24).fill(10)})
  statusData.singleActive=false;statusData.running=false
  for(const job of [...statusData.jobs,...statusData.singleJobs])job.state='הושלם'
 }
 window.FlowFiles={postMessage(raw){
  const q=JSON.parse(raw);calls.push(q.op)
  let value=true
  if(q.op==='screen')window.kept=q.active
  if(q.op==='open'){value=window.incoming||[];window.incoming=[]}
  if(q.op==='pick')value=q.multiple?files.slice(1):files.slice(0,1)
  if(q.op==='read'){if(!q.metadataOnly)throw Error('Audio copied');value=files.find(f=>f.path===q.path).hash}
  if(q.op==='nightAppend')statusData.jobs.push(...q.items)
  if(q.op==='nightPause'){window.interrupt=q.interrupt;statusData.running=false}
  if(q.op==='nightStatus')value=statusData
  if(q.op==='nightStart'){
   if(q.single)Object.assign(statusData,{singleActive:true,singleStage:'ניתוח קצב',singleJobs:q.items})
   else Object.assign(statusData,{running:true,jobs:q.items,current:q.items[0].path})
  }
  if(q.op==='nightResult')value=result
  if(q.op==='nightFrame')value={lv:[73,13,4,4,3,3].map(n=>Array(n).fill(.1)),bt:[[1],[2]]}
  if(q.op==='statuses')value={media:true,notifications:true,battery:false,item:true,queue:true,playing:true}
  if(q.op==='save'){window.saved=q.text;value='saved'}
  queueMicrotask(()=>FlowFiles.onmessage({data:JSON.stringify({id:q.id,value})}))
 }}
 """)
 t.goto(os.getenv('FLOW_URL','http://127.0.0.1:5173/'))
 def click(name):t.get_by_role('button',name=name,exact=True).click()
 click('פתיחת שיר')
 expect(t.locator('.track .chord')).to_have_count(2)
 expect(t.get_by_role('status')).to_contain_text('ניתוח קצב')
 t.evaluate("finish();document.dispatchEvent(new Event('visibilitychange'))")
 expect(t.locator('.rhythm b')).to_be_visible()
 expect(t.locator('.score .chord')).to_have_count(4)
 assert t.locator('.score .chord span').all_text_contents()==['C','/','Am','/']
 click('הסתר אקורד מתנגן')
 expect(t.locator('aside iframe')).to_have_count(0)
 t.locator('.score .chord').nth(2).click()
 expect(t.locator('.score .chord').nth(2)).to_have_attribute('aria-current','true')
 click('הצג אקורד מתנגן')
 expect(t.locator('aside iframe')).to_have_count(1)
 click('תפריט')
 t.wait_for_function('window.kept===true')
 screen=t.get_by_role('switch',name='השארת המסך דולק בתצוגת האקורדים')
 screen.uncheck()
 t.wait_for_function('window.kept===false')
 screen.check()
 t.wait_for_function('window.kept===true')
 t.get_by_role('switch',name='הצגת דרגות').check()
 t.keyboard.press('Escape')
 expect(t.locator('.score small')).to_have_count(2)
 click('פרטי השיר')
 t.get_by_text('פלט המודלים לפי זמן').click()
 t.get_by_text('ציונים גולמיים',exact=False).wait_for()
 click('ייצוא')
 assert t.evaluate('JSON.parse(saved).file')=='alpha.wav'
 t.keyboard.press('Escape')
 click('תפריט');click('הרשאות')
 expect(t.locator('.grant[data-yes=true]')).to_have_count(2)
 click('חזרה');click('תור ניתוח');click('הוסף');click('הפעל ניתוח כעת')
 t.wait_for_function('statusData.running')
 t.evaluate("files.push({name:'delta.wav',path:'content://3',hash:'4'.repeat(64)})")
 click('הוסף')
 t.wait_for_function("calls.includes('nightAppend')&&statusData.jobs.length===3")
 click('סגירת תפריט')
 click('פתיחת שיר')
 expect(t.locator(".rhythm b")).to_be_visible()
 t.wait_for_function("!window.interrupt&&statusData.running&&calls.filter(o=>o==='nightStart').length===2")
 assert t.evaluate("statusData.jobs.every(j=>j.state==='ממתין')")
 click('תפריט');click('תור ניתוח')
 t.evaluate("statusData.jobs[0].state='נכשל';window.dispatchEvent(new Event('flow-night'))")
 click('שירים שהניתוח שלהם נכשל (1)')
 click('נסה שוב הכול')
 t.wait_for_function("statusData.running&&statusData.jobs.length===4&&statusData.jobs[3].request!==statusData.jobs[0].request")
 t.evaluate("finish();document.dispatchEvent(new Event('visibilitychange'))")
 t.get_by_text('נותרו 0 שירים',exact=False).wait_for()
 click('חזרה');click('ניתוחים שמורים')
 names=t.locator('dialog[open] button').filter(has_text='.wav')
 expect(names.first).to_have_text('alpha.wav')
 t.locator('.search').fill('BET')
 expect(names).to_have_count(1)
 click('beta.wav')
 expect(t.locator('.rhythm b')).to_be_visible()
 assert t.evaluate('workers===0&&calls.filter(o=>o==="nightStart").length===2')
 print('Native contract: chord-first, visibility restore, model frames, permissions, export, queue and cache passed')

 def back():
  assert t.evaluate("!window.dispatchEvent(new Event('flow-back',{cancelable:true}))")
 def target(route,index=0):
  t.evaluate("([route,index])=>{window.incoming=[{...files[index],route}];window.dispatchEvent(new Event('flow-open'))}",[route,index])
 back()
 expect(t.locator('.drawer strong').first).to_have_text('ניתוחים שמורים')
 back()
 expect(t.locator('.drawer strong').first).to_have_text('Chord Flow')
 back()
 expect(t.locator('.drawer')).not_to_be_visible()
 target('failed')
 expect(t.locator('.drawer strong').first).to_have_text('כשלים בתור')
 back()
 expect(t.locator('.queueAction')).to_be_visible()
 back()
 expect(t.locator('.drawer strong').first).to_have_text('Chord Flow')
 reads=t.evaluate("calls.filter(x=>x==='read').length")
 target('player',1)
 expect(t.locator('.drawer')).not_to_be_visible()
 assert t.evaluate("calls.filter(x=>x==='read').length")==reads
 target('queue')
 expect(t.locator('.queueAction')).to_be_visible()
 target('saved')
 expect(t.locator('.drawer strong').first).to_have_text('ניתוחים שמורים')
 target('song',2)
 expect(t.locator('h2')).to_have_text('gamma.wav')
 expect(t.locator('.rhythm b')).to_be_visible()
 back()
 expect(t.locator('.drawer strong').first).to_have_text('ניתוחים שמורים')
 print('Notification routing and nested Back passed')
 back()
 click('מילון אקורדים')
 expect(t.locator('dialog[open] iframe')).to_be_visible()
 back()
 expect(t.locator('.drawer strong').first).to_have_text('Chord Flow')
 back()
 expect(t.locator('.drawer')).not_to_be_visible()
 click('פרטי השיר')
 back()
 expect(t.locator('.drawer')).not_to_be_visible()
 assert t.evaluate("window.dispatchEvent(new Event('flow-back',{cancelable:true}))")
 t.add_init_script("window.incoming=[{route:'failed',name:'',path:''}]")
 t.reload()
 expect(t.locator('.drawer strong').first).to_have_text('כשלים בתור')
 back()
 expect(t.locator('.queueAction')).to_be_visible()
 print('Cold notification, dictionary, details and root Back passed')
