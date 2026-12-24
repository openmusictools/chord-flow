import os
base=os.getenv('FLOW_URL','http://127.0.0.1:5173/')
import io,wave,time,numpy as np
from playwright.sync_api import sync_playwright, expect
x=np.arange(8*22050)/22050
y=sum(np.sin(2*np.pi*np.where(x<4,a,b)*x*h)/h for a,b in [(261.63,220),(329.63,261.63),(392,329.63)] for h in range(1,6))
data=io.BytesIO()
with wave.open(data,'wb') as w:
 w.setparams((1,2,22050,0,'NONE','NONE'))
 w.writeframes((y*.085*np.exp(-3*(x%1))*32767).astype('<i2').tobytes())
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium')
 t=b.new_page()
 workers=[]
 external=[]
 t.on("request",lambda r: external.append(r.url) if r.url.startswith("http") and not r.url.startswith(base) else None)
 t.on('worker',lambda w:workers.append(w.url))
 t.on('pageerror',lambda e:print(str(e)[:150]))
 if os.getenv('FLOW_OFFLINE'):
  t.goto(base)
  t.get_by_text('שמירה לשימוש ללא אינטרנט',exact=False).click()
  t.get_by_text('מוכן לעבודה ללא אינטרנט').wait_for(timeout=60000)
  t.wait_for_function('!!navigator.serviceWorker.controller')
  t.context.set_offline(True)
  t.reload()
 for name in ['שיר.wav','copy.wav']:
  t.goto(base)
  t.evaluate('document.fonts.ready')
  t.screenshot(path='/tmp/home.png')
  now=time.time()
  t.locator('input').first.set_input_files(dict(name=name,mimeType='audio/wav',buffer=data.getvalue()))
  t.wait_for_function("()=>document.querySelector('.track')||document.body.innerText.includes('נכשל')",timeout=60000)
  print(t.locator('body').inner_text()[:350],time.time()-now,workers,flush=True)
  assert t.locator('.track').count()
  t.wait_for_function("()=>!document.body.innerText.includes('ביטול ניתוח')",timeout=90000)
  assert "הקצב נכשל" not in t.locator("body").inner_text()
  print(t.locator('[role=status]').inner_text(),t.locator(".rhythm").inner_text(),flush=True)
  t.locator('.track .chord').last.click()
  t.frame_locator('iframe').locator('#chord-name').wait_for()
  expect(t.frame_locator('iframe').locator('#chord-name')).to_have_text('Am')
  print(t.frame_locator('iframe').locator('#chord-name').inner_text())
 for step in (1,-1):
  key=t.locator('.keyButtons>button').nth(2 if step==1 else 0)
  for i in range(7):key.click()
  expect(t.locator('.keyButtons>button').nth(1)).to_have_text(str(-5*step))
  t.locator('.keyButtons>button').nth(1).click()
  expect(t.locator('.keyGrid button')).to_have_count(12)
  t.locator('.keyGrid button').first.click()
 t.locator('.score .chord').first.click(button='right')
 dialog=t.locator('.choices[open]')
 dialog.locator('nav').nth(1).locator('button').last.click()
 dialog.locator('.candidate').first.click()
 t.get_by_text('חזור לברירת המחדל',exact=True).click()
 t.screenshot(path="/tmp/flow.png")
 t.get_by_text("הקודם",exact=True).click()
 t.get_by_text("A",exact=True).click()
 t.get_by_text("+5s",exact=True).click()
 t.get_by_text("B",exact=True).click()
 assert t.locator("audio").evaluate("p=>p.currentTime")<0.1
 t.get_by_text("ניקוי לולאה").click()
 t.locator('.songTitle button').click()
 t.get_by_text('פלט המודלים לפי זמן').click()
 t.get_by_text('ציונים גולמיים',exact=False).wait_for()
 t.get_by_label("פורמט ייצוא").select_option("lab")
 with t.expect_download() as d: t.get_by_text("ייצוא",exact=True).click()
 assert d.value.path().read_text().endswith("Am\n")
 t.keyboard.press('Escape')
 expect(t.locator('.rhythm b')).to_have_text('≈ 60 BPM')
 for count in (6,9,12):
  t.get_by_label('משקל',exact=True).select_option(str(count))
  expect(t.locator('.rhythm small')).to_contain_text(str(count//3)+' פעימות בתיבה')
  t.locator('.songTitle button').click()
  expect(t.locator('.metrics')).to_contain_text(str(count)+'/8')
  assert t.get_by_text('ניתוח מחדש לזיהוי חלוקת הפעימות',exact=True).count()==0
  t.get_by_label('פורמט ייצוא').select_option('json')
  with t.expect_download() as dl: t.get_by_text('ייצוא',exact=True).click()
  import json
  exported=json.loads(dl.value.path().read_text())['rhythm']
  assert exported['manual'] and exported['denominator']==8 and exported['numerator']==count
  assert exported['beatsPerBar']==count//3
  t.keyboard.press('Escape')
 t.get_by_label('משקל',exact=True).select_option('3')
 t.locator('.score .chord').nth(1).click()
 expect(t.locator('.score .chord').nth(1)).to_have_attribute('aria-current','true')
 t.locator('.songTitle button').click()
 t.get_by_label('פורמט ייצוא').select_option('json')
 with t.expect_download() as d: t.get_by_text('ייצוא',exact=True).click()
 import json
 rhythm=json.loads(d.value.path().read_text())['rhythm']
 assert rhythm['manual'] and rhythm['meter']==3 and rhythm['bars'][0]==rhythm['beats'][0]
 t.keyboard.press('Escape')
 t.get_by_text('איפוס',exact=True).click()
 assert len(workers)==2, workers
 t.get_by_text('מילון אקורדים',exact=True).first.click()
 t.locator('dialog iframe').content_frame.locator('main').wait_for()
 t.get_by_text('סגירה ×').click()
 t.locator('input').first.set_input_files(dict(name='cancel.wav',mimeType='audio/wav',buffer=data.getvalue()+b'00'))
 t.get_by_text('ביטול ניתוח').click()
 expect(t.get_by_role('status')).to_have_text('הניתוח בוטל')
 assert not external,external
 t.goto(base)
 t.set_viewport_size(dict(width=375,height=800))
 t.get_by_role('button',name='תפריט',exact=True).click()
 t.get_by_text('מצב כהה').click()
 t.keyboard.press('Escape')
 t.wait_for_timeout(250)
 assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
 t.screenshot(path='/tmp/mobile.png')
