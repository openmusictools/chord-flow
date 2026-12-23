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
 t=b.new_page(viewport=dict(width=240,height=320))
 t.goto(base)
 t.locator('input').first.set_input_files(dict(name='song.wav',mimeType='audio/wav',buffer=data.getvalue()))
 t.locator('.track').wait_for()
 t.wait_for_function("()=>!document.body.innerText.includes('ביטול ניתוח')",timeout=90000)
 for width,height in [(240,320),(280,360),(320,240),(360,640),(1280,720)]:
  t.set_viewport_size(dict(width=width,height=height))
  t.wait_for_timeout(180)
  print(width,t.evaluate('document.documentElement.scrollWidth'),flush=True)
  assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
  n=t.evaluate("""async()=>{const a=document.querySelector('audio'), el=document.querySelector('.track')
   a.currentTime=.1;await a.play();const values=new Set()
   for(let i=0;i<25;i++){await new Promise(requestAnimationFrame);values.add(el.querySelector('[aria-current=true]')?.style.getPropertyValue('--fill'))}
   a.pause();return values.size}""")
  print(n,flush=True)
  assert n>4
  t.get_by_role('button',name='תפריט',exact=True).click()
  assert not t.get_by_text('תור ניתוח',exact=True).count()
  t.get_by_text('ניתוחים שמורים',exact=True).click()
  t.get_by_text('song.wav',exact=False).first.wait_for()
  with t.expect_download() as dl:t.get_by_text('ייצוא ללא נתיבים').click()
  import json
  item=json.loads(dl.value.path().read_text())['songs'][0]
  assert 'paths' not in item and len(item['units'])==2
  t.keyboard.press('Escape')
