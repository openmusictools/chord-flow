"""Import a dev8 library and verify automatic v2 rhythm analysis in the built app."""
import hashlib, io, json, os, wave
import numpy as np
from playwright.sync_api import sync_playwright, expect

rate=22050
t=np.arange(18*rate)/rate
accent=np.take([1,.25,.25,.85,.25,.25],np.floor(t/.25).astype(int)%6)
sample=(.18*np.sin(2*np.pi*440*t)+.07*np.random.default_rng(2).normal(size=t.size)
        +.4*np.sin(2*np.pi*(110+(accent>.7)*55)*t))*np.exp(-30*(t%.25))*accent
data=io.BytesIO()
with wave.open(data,'wb') as w:
    w.setparams((1,2,rate,0,'NONE','NONE'))
    w.writeframes((sample*32767).astype('<i2').tobytes())
song=data.getvalue()
digest=hashlib.sha256(song).hexdigest()
backup={'format':'flow-1','songs':[{'name':'dev8.wav','digest':digest,'units':[
    {'engine':'lv-91f77c5f-onnx-30ca3b29-pcm-v1','version':1,'data':[[0,18,'G:maj']]},
    {'engine':'beat-this-small0-74b5d843-dbn-v1','version':1,
     'data':{'duration':18,'beats':[0,1,2,3,4],'downbeats':[0,4]}}
]}]}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':280,'height':420})
    workers=[]
    page.on('worker',lambda w:workers.append(w.url.split('/')[-1]))
    page.goto(os.getenv('FLOW_URL','http://127.0.0.1:5173/'))
    def click(name):page.get_by_role('button',name=name,exact=True).click()
    click('תפריט')
    click('ניתוחים שמורים')
    page.locator('.import input').set_input_files(dict(name='dev8.json',mimeType='application/json',buffer=json.dumps(backup).encode()))
    page.get_by_text('הייבוא הושלם').wait_for()
    page.keyboard.press('Escape')
    for name,status in [('dev8.wav','ניתוח הקצב הושלם'),('reopened.wav','הקצב נטען מהמטמון')]:
        page.locator('input[type=file]').first.set_input_files(dict(name=name,mimeType='audio/wav',buffer=song))
        expect(page.get_by_role('status')).to_contain_text(status,timeout=90000)
        assert workers==['rhythm-worker.js'],workers
        expect(page.locator('.score .chord span').first).to_have_text('G')
        expect(page.locator('.rhythm option').first).to_contain_text('6/8')
        expect(page.locator('.rhythm b')).to_contain_text('80 BPM')
        print(name,page.locator('.rhythm option').first.inner_text(),page.locator('.rhythm b').inner_text(),workers,flush=True)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.reload()
    click('תפריט')
    click('ניתוחים שמורים')
    with page.expect_download() as job:click('ייצוא ללא נתיבים')
    units=json.loads(job.value.path().read_text())['songs'][0]['units']
    assert len(units)==2 and units[0]['data']==[[0,18,'G:maj']]
    assert units[1]['engine'].endswith('v2-accents')
    assert len(units[1]['data']['accents'])==6*len(units[1]['data']['beats'])
    print('Upgraded only the rhythm, reused it across reloads and verified the new library backup.')
