import wave,sys,os,time,subprocess
import numpy as np
from playwright.sync_api import sync_playwright
device=sys.argv[1]
size=dict(width=360,height=640) if device=='phone' else dict(width=1280,height=720)
root='/tmp/voices/'
voice=root+device+'.wav'
with wave.open(voice) as f: duration=f.getnframes()/f.getframerate()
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
 c=b.new_context(viewport=size,record_video_dir=root,record_video_size=size)
 warm=c.new_page()
 warm.goto('http://127.0.0.1:5173/')
 warm.locator('input').first.set_input_files(dict(name='תרגול.wav',mimeType='audio/wav',buffer=open(sample,'rb').read()))
 warm.locator('.track').wait_for(timeout=90000)
 warm.wait_for_function("()=>!document.body.innerText.includes('ביטול ניתוח')",timeout=90000)
 warm.close()
 page=c.new_page()
 page.goto('http://127.0.0.1:5173/')
 page.wait_for_timeout(2300)
 page.locator('input').first.set_input_files(dict(name='תרגול.wav',mimeType='audio/wav',buffer=open(sample,'rb').read()))
 page.locator('.track').wait_for(timeout=90000)
 page.wait_for_function("()=>!document.body.innerText.includes('ביטול ניתוח')",timeout=90000)
 page.wait_for_timeout(1700)
 page.get_by_role('button',name='נגינה',exact=True).click()
 page.wait_for_timeout(3700)
 page.locator('.track .chord').nth(2).evaluate('button=>button.click()')
 page.wait_for_timeout(2300)
 page.locator('.songTitle button').click()
 page.wait_for_timeout(2400)
 page.get_by_text('משך האקורדים והיפוכים').click()
 page.wait_for_timeout(2200)
 page.get_by_label('פורמט ייצוא').select_option('csv')
 page.wait_for_timeout(850)
 with page.expect_download():page.get_by_role('button',name='ייצוא',exact=True).click()
 page.wait_for_timeout(1400)
 page.keyboard.press('Escape')
 page.get_by_role('button',name='תפריט',exact=True).click()
 page.wait_for_timeout(1500)
 page.get_by_text('שמות תווים',exact=False).click()
 page.wait_for_timeout(1600)
 page.get_by_text('ניתוחים שמורים',exact=True).click()
 page.wait_for_timeout(2300)
 c.close()
 video=str(page.video.path())
 b.close()
length=float(subprocess.check_output(['ffprobe','-v','quiet','-show_entries','format=duration','-of','csv=p=0',video]))
subprocess.run(['ffmpeg','-loglevel','error','-y','-i',video,'-i',voice,'-i',sample,'-filter_complex',f'[0:v]setpts={(duration+1)/length}*PTS,fps=25[v];[2:a]volume=0.10,afade=t=out:st={duration-1}:d=2[m];[1:a]adelay=300:all=1[voice];[voice][m]amix=inputs=2:normalize=0,alimiter=limit=0.95[a]','-map','[v]','-map','[a]','-t',str(duration+1),'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','Chord-Flow-'+device+'.mp4'],check=True)
