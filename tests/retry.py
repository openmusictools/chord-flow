"""Exercise cancellation, diagnostics and retry with deliberately failing workers."""
import os,io,wave
from playwright.sync_api import sync_playwright,expect
data=io.BytesIO()
with wave.open(data,'wb') as w:
    w.setparams((1,2,22050,0,'NONE','NONE'))
    w.writeframes(bytes(88200))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':360,'height':720})
    calls=[]
    def stub(route):
        calls.append(route.request.url.split('/')[-1])
        if calls[-1]=='worker.js':
            body="""onmessage=({data})=>{
              postMessage({stage:'inference',fraction:0})
              setTimeout(()=>postMessage({pcm:data.pcm,chords:[[0,1,'C'],[1,2,'G']]}),700)
            }"""
        elif calls.count('rhythm-worker.js')==1:
            body="onmessage=()=>{postMessage({stage:'initialize'});postMessage({error:'SIMULATED_ABORT'})}"
        else:
            body="onmessage=()=>postMessage({rhythm:{duration:2,beats:[0,.5,1,1.5],downbeats:[0]}})"
        route.fulfill(content_type='text/javascript',body=body)
    page.route('**/*worker.js',stub)
    page.goto(os.getenv('FLOW_URL','http://127.0.0.1:5173/'))
    picker=page.locator('input[type=file]')
    for name in ['original.wav','replacement.wav']:
        picker.set_input_files(dict(name=name,mimeType='audio/wav',buffer=data.getvalue()))
        expect(page.get_by_role('status')).to_contain_text('אקורדים · מנתח')
        assert '0%' not in page.get_by_role('status').inner_text()
    expect(page.locator('h2')).to_have_text('replacement.wav')
    expect(page.locator('.chord')).to_have_count(2)
    expect(page.locator('pre')).to_contain_text('SIMULATED_ABORT')
    page.get_by_text('נסה שוב לנתח קצב בלבד').click()
    expect(page.locator('.score .chord')).to_have_count(4)
    assert calls==['worker.js','worker.js','rhythm-worker.js','rhythm-worker.js'],calls
    page.get_by_text('+',exact=True).click()
    assert 'סולם מקור (משוער)' in page.locator('body').inner_text()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('passed replacement, retry, diagnostics, mobile, transposition')
