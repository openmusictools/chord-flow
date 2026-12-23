import wave,sys,os,time,subprocess
import numpy as np
from pathlib import Path
from playwright.sync_api import sync_playwright
device=sys.argv[1]
size=dict(width=360,height=640) if device=='phone' else dict(width=1280,height=720)
root='/tmp/voices/'
voice=root+device+'.wav'
dry=bool(os.getenv('DRY'))
tracks={}
if not dry:
 for line in Path('guides/sections.txt').read_text().splitlines():
  key=line.split('|')[0]
  with wave.open(root+key+'.wav') as f: tracks[key]=f.readframes(f.getnframes())
narration=bytearray()
rate=22050
t=np.arange(rate*36)/rate
song=np.zeros_like(t)
for i,chord in enumerate([[60,64,67],[57,60,64],[53,57,60],[55,59,62]]):
 for j,m in enumerate(chord):
  z=2*np.pi*440*2**((m-69)/12)*t
  song+=(np.sin(z)+.25*np.sin(2*z)+.12*np.sin(3*z))*np.exp(-4*(t%.5))*((t//2)%4==i)*(.5+.5*((t//.25)%3==j))
song+=.35*np.sin(2*np.pi*110*t)*np.exp(-19*(t%.5))
song+=np.random.default_rng(1).normal(0,.045,len(t))*np.exp(-45*(t%.25))
sample=root+device+'-demo.wav'
with wave.open(sample,'wb') as f:
 f.setparams((1,2,rate,0,'NONE','NONE'))
 f.writeframes((song*7600).astype('<i2').tobytes())
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME'))
 c=b.new_context(viewport=size,**({} if dry else dict(record_video_dir=root,record_video_size=size)))
 warm=c.new_page()
 warm.goto('http://127.0.0.1:5173/')
 warm.locator('input').first.set_input_files(dict(name='תרגול.wav',mimeType='audio/wav',buffer=open(sample,'rb').read()))
 warm.locator('.track').wait_for(timeout=90000)
 warm.wait_for_function("()=>!document.body.innerText.includes('ביטול ניתוח')",timeout=90000)
 warm.close()
 t0=time.monotonic()
 page=c.new_page()
 page.set_default_timeout(7000)
 page.on('dialog',lambda d:d.accept())
 page.goto('http://127.0.0.1:5173/')
 def begin(name):
  global start,secs
  print(device,name,flush=True)
  start=time.monotonic()
  if dry: secs=.4;return
  offset=round((start-t0)*24000)*2
  narration.extend(bytes(max(0,offset-len(narration))))
  narration.extend(tracks[name])
  secs=len(tracks[name])/48000+.6
 def at(frac=1):
  page.wait_for_timeout(max(40,1000*(start+frac*secs-time.monotonic())))
 def click(name):page.get_by_role('button',name=name,exact=True).click()
 def text(name):page.get_by_text(name,exact=True).first.click()
 def close():page.keyboard.press('Escape')
 def focus(q):page.locator(q).first.evaluate("el=>el.scrollIntoView({block:'center'})")
 begin('home');at(.45)
 page.locator('input').first.set_input_files(dict(name='תרגול.wav',mimeType='audio/wav',buffer=open(sample,'rb').read()))
 page.locator('.rhythm b').wait_for()
 at()
 begin('grid');focus('.score');at()
 begin('play');click('נגינה');focus('.score');at(.5)
 page.locator('.score .chord').nth(5).click()
 at(.62);click('השהיה');at(.70);click('השתקה');at(.79);click('הפעלת שמע');click('+5s');at(.9);click('הקודם');at()
 begin('loop');focus('.playbar');at(.15);click('A');at(.31);click('+5s');click('B');at(.47);click('נגינה');at(.72);click('השהיה');click('ניקוי לולאה');at()
 begin('meter');focus('.rhythm');at(.45)
 page.get_by_label('משקל',exact=True).select_option('6')
 at(.87);click('איפוס');at()
 begin('edit')
 page.locator('.score .chord').nth(2).click(button='right')
 page.locator('dialog.choices>button').first.wait_for()
 at(.68);page.locator('dialog.choices>button').first.click()
 focus('.songTitle');at(.91);click('חזור לברירת המחדל');at()
 begin('pitch');click('+');at(.19);click('+');at(.4)
 page.locator('.soundShift input').check()
 at(.7);page.locator('.soundShift input').uncheck();click('2')
 at(.83);click('מלא');at(.95);click('פשוט');at()
 begin('lab');focus('aside');at(.2);click('נעיצת אקורד');at(.35);click('חזרה למעקב');at(.46);click('הסתר אקורד מתנגן')
 at(.55);click('הצג אקורד מתנגן');at(.65);click('תפריט')
 page.locator('.drawer').get_by_text('מילון אקורדים',exact=True).click()
 at(.96);click('סגירה ×');at()
 begin('settings')
 page.get_by_role('switch',name='מצב כהה').click()
 at(.25);page.get_by_text('שמות תווים',exact=False).click()
 at(.45);page.get_by_text('הצגת דרגות',exact=True).click()
 at(.56);close();focus('.score');at(.78);click('תפריט');page.get_by_text('הסתרת פרטי השיר',exact=False).click()
 at(.98);close()
 begin('data');click('פרטי השיר');at(.24);text('משך האקורדים והיפוכים')
 at(.5);page.get_by_text('פעימות וראשי תיבות',exact=False).first.click()
 at(.72);text('פלט המודלים לפי זמן')
 page.locator('.songDetails input[type=range]').first.focus()
 page.keyboard.press('ArrowRight');at()
 begin('export');focus('.songDetails nav')
 for j,fmt in enumerate(['csv','txt','lab','json']):
  at(.12+j*.17);page.get_by_label('פורמט ייצוא').select_option(fmt)
  if j==0:
   with page.expect_download():click('ייצוא')
 at(.95);close()
 begin('saved');click('תפריט');click('ניתוחים שמורים')
 at(.39)
 with page.expect_download():click('ייצוא ללא נתיבים')
 at()
 # Show installed-only controls using the same UI and example queue, no real user files.
 page.add_init_script("""
 localStorage.setItem('flow-queue-1',JSON.stringify(['תרגול ראשון','תרגול שני','תרגול שלישי'].map((name,i)=>({path:'demo'+i,name:name+'.wav',state:i===2?'נכשל':'ממתין'}))))
 window.FlowFiles={postMessage(raw){const q=JSON.parse(raw)
 const value=q.op==='open'?[]:q.op==='statuses'?{media:true,battery:false,notifications:true,playing:true,queue:true,item:true}:false
 queueMicrotask(()=>FlowFiles.onmessage({data:JSON.stringify({id:q.id,value})}))
 }}
 """)
 page.reload();click('תפריט');click('תור ניתוח')
 begin('queue');at(.3);click('בחר הכול');at(.42);click('בטל בחירה')
 at(.55);page.get_by_text('הפעלה אוטומטית בחיבור למטען',exact=False).click();at()
 begin('retry');page.get_by_text('שירים שהניתוח שלהם נכשל',exact=False).click()
 at(.2);page.locator('.data input[type=checkbox]').first.check()
 at(.6);click('חזרה לתור');at(.91);click('חזרה');at()
 begin('permissions');click('הרשאות');at(.55);focus('.drawer tr:last-child');at(.98);close()
 begin('help');focus('.home');at(.39);click('תפריט');click('עזרה');at(.69);click('חזרה');click('רישיונות קוד פתוח');at()
 c.close()
 if dry: b.close();sys.exit(0)
 video=str(page.video.path())
 b.close()
with wave.open(voice,'wb') as f:
 f.setparams((1,2,24000,0,'NONE','NONE'));f.writeframes(narration)
duration=len(narration)/48000+1
subprocess.run(['ffmpeg','-loglevel','error','-y','-i',video,'-i',voice,'-stream_loop','-1','-i',sample,'-filter_complex',f'[0:v]tpad=stop_mode=clone:stop_duration=2,fps=24[v];[2:a]volume=0.055,afade=t=out:st={duration-2}:d=2[m];[1:a][m]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]','-map','[v]','-map','[a]','-t',str(duration),'-c:v','libx264','-crf','24','-pix_fmt','yuv420p','-movflags','+faststart','Chord-Flow-'+device+'.mp4'],check=True)
